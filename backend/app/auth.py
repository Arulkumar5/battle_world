"""Supabase Auth JWT verification dependency for FastAPI routes.

Supports asymmetric signing keys (ES256 / RS256) via Supabase's JWKS endpoint
with an optional legacy HS256 fallback only when SUPABASE_JWT_SECRET is explicitly set.
Never trusts user_metadata for authorization decisions.
"""

from functools import lru_cache
import logging
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError, PyJWTError
from pydantic import BaseModel, Field

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

_bearer_scheme = HTTPBearer(auto_error=False)
_ASYMMETRIC_ALGS = {"ES256", "RS256"}


class AuthenticatedUser(BaseModel):
    """Verified Supabase user identity extracted from a validated access token."""

    user_id: str
    email: str | None = None
    role: str = "authenticated"
    session_id: str | None = None
    aal: str | None = None
    is_anonymous: bool = False
    app_metadata: dict[str, Any] = Field(default_factory=dict)
    claims: dict[str, Any] = Field(default_factory=dict, repr=False)


@lru_cache(maxsize=4)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    """Cache JWKS client instances per URL (PyJWKClient caches keys internally)."""
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=300, timeout=10)


def _unauthorized(detail: str = "Invalid or expired authentication token.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def verify_supabase_token(token: str, settings: Settings | None = None) -> AuthenticatedUser:
    """Validate a Supabase access token JWT and return the verified user identity."""
    cfg = settings or get_settings()

    if not cfg.supabase_auth_configured and not cfg.supabase_jwt_secret.strip():
        logger.error("Supabase Auth verification attempted but SUPABASE_URL is not configured.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is not configured.",
        )

    try:
        header = jwt.get_unverified_header(token)
    except PyJWTError as exc:
        raise _unauthorized("Malformed authentication token.") from exc

    alg = header.get("alg")
    expected_issuer = cfg.resolved_supabase_issuer or None
    expected_audience = cfg.supabase_jwt_audience

    decode_options = {
        "require": ["exp", "sub", "aud"] + (["iss"] if expected_issuer else []),
    }

    try:
        if alg in _ASYMMETRIC_ALGS:
            jwks_url = cfg.resolved_supabase_jwks_url
            if not jwks_url:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="JWKS URL is not configured.",
                )
            signing_key = _get_jwk_client(jwks_url).get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience=expected_audience,
                issuer=expected_issuer,
                options=decode_options,
            )
        elif alg == "HS256" and cfg.supabase_jwt_secret.strip():
            claims = jwt.decode(
                token,
                cfg.supabase_jwt_secret,
                algorithms=["HS256"],
                audience=expected_audience,
                issuer=expected_issuer,
                options=decode_options,
            )
        else:
            raise _unauthorized("Unsupported token signing algorithm.")
    except PyJWKClientConnectionError as exc:
        logger.warning("Failed to fetch Supabase JWKS keys: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to verify authentication token at this time.",
        ) from exc
    except PyJWKClientError as exc:
        raise _unauthorized("Unknown token signing key.") from exc
    except PyJWTError as exc:
        raise _unauthorized("Invalid or expired authentication token.") from exc

    user_id = claims.get("sub")
    if not isinstance(user_id, str) or not user_id.strip():
        raise _unauthorized("Authentication token missing subject claim.")

    role = claims.get("role")
    if role != "authenticated":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authenticated user role required.",
        )

    is_anonymous = bool(claims.get("is_anonymous", False))
    if is_anonymous and not cfg.supabase_allow_anonymous:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anonymous sessions are not permitted on this route.",
        )

    app_metadata = claims.get("app_metadata")
    return AuthenticatedUser(
        user_id=user_id,
        email=claims.get("email") if isinstance(claims.get("email"), str) else None,
        role=role,
        session_id=claims.get("session_id") if isinstance(claims.get("session_id"), str) else None,
        aal=claims.get("aal") if isinstance(claims.get("aal"), str) else None,
        is_anonymous=is_anonymous,
        app_metadata=app_metadata if isinstance(app_metadata, dict) else {},
        claims=claims,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency enforcing a valid Supabase Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Authentication required.")
    return verify_supabase_token(credentials.credentials)


def resolve_student_id(current_user: AuthenticatedUser, requested_student_id: str | None) -> str:
    """Bind student-scoped operations strictly to the verified JWT subject (prevents IDOR)."""
    if requested_student_id is None or not requested_student_id.strip():
        return current_user.user_id
    cleaned = requested_student_id.strip()
    if cleaned != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access another user's learning data.",
        )
    return current_user.user_id
