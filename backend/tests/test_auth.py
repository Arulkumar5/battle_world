"""Tests for Supabase Auth JWT verification, protected routes, and IDOR protection."""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
import jwt
import pytest

from app.auth import verify_supabase_token
from app.config import Settings

TEST_SUPABASE_URL = "https://example-project.supabase.co"
TEST_ISSUER = f"{TEST_SUPABASE_URL}/auth/v1"


@pytest.fixture(scope="module")
def ec_keypair():
    private_key = ec.generate_private_key(ec.SECP256R1())
    return private_key, private_key.public_key()


@pytest.fixture()
def auth_settings():
    return Settings(
        supabase_url=TEST_SUPABASE_URL,
        supabase_jwt_audience="authenticated",
        supabase_allow_anonymous=False,
    )


def _mint_es256_token(private_key, overrides=None):
    now = datetime.now(timezone.utc)
    claims = {
        "sub": "11111111-2222-3333-4444-555555555555",
        "email": "learner@anatomy360.test",
        "role": "authenticated",
        "aud": "authenticated",
        "iss": TEST_ISSUER,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
        "session_id": "sess-123",
        "aal": "aal1",
        "is_anonymous": False,
        "app_metadata": {"provider": "email"},
    }
    if overrides:
        claims.update(overrides)
    return jwt.encode(claims, private_key, algorithm="ES256", headers={"kid": "test-kid-1"})


def _mock_jwk_client(public_key):
    mock_key = MagicMock()
    mock_key.key = public_key
    mock_client = MagicMock()
    mock_client.get_signing_key_from_jwt.return_value = mock_key
    return mock_client


def test_public_endpoints_accessible_without_auth(unauthenticated_client):
    assert unauthenticated_client.get("/api/health").status_code == 200
    assert unauthenticated_client.get("/api/structures").status_code == 200
    assert unauthenticated_client.get("/api/structures/muscle_biceps_brachii").status_code == 200


@pytest.mark.parametrize(
    "method,path,json_body",
    [
        ("POST", "/api/ai/chat", {"message": "What is the biceps brachii?"}),
        ("POST", "/api/ai/explain", {"structure_or_query": "muscle_biceps_brachii"}),
        ("POST", "/api/ai/search", {"query": "biceps"}),
        ("POST", "/api/ai/generate-quiz", {"body_system": "Muscular System", "num_questions": 2}),
        ("POST", "/api/ai/evaluate-quiz", {"quiz_session_id": "abc", "answers": [{"question_id": "q1", "user_answer": "True"}]}),
        ("GET", "/api/learning/progress", None),
        ("GET", "/api/learning/recommendations", None),
        (
            "POST",
            "/api/learning/save-result",
            {
                "body_system": "Muscular System",
                "topic": "Upper Limb",
                "total_questions": 5,
                "correct_answers": 4,
            },
        ),
    ],
)
def test_protected_endpoints_reject_missing_token_with_401(unauthenticated_client, method, path, json_body):
    if method == "GET":
        resp = unauthenticated_client.get(path)
    else:
        resp = unauthenticated_client.post(path, json=json_body)
    assert resp.status_code == 401
    assert resp.headers.get("www-authenticate") == "Bearer"


def test_verify_valid_es256_token_succeeds(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    token = _mint_es256_token(private_key)
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        user = verify_supabase_token(token, settings=auth_settings)
    assert user.user_id == "11111111-2222-3333-4444-555555555555"
    assert user.email == "learner@anatomy360.test"
    assert user.role == "authenticated"
    assert user.is_anonymous is False


def test_verify_expired_token_returns_401(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    past = datetime.now(timezone.utc) - timedelta(minutes=10)
    token = _mint_es256_token(private_key, overrides={"exp": int(past.timestamp())})
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        with pytest.raises(HTTPException) as exc:
            verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 401


def test_verify_wrong_issuer_returns_401(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    token = _mint_es256_token(private_key, overrides={"iss": "https://evil.supabase.co/auth/v1"})
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        with pytest.raises(HTTPException) as exc:
            verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 401


def test_verify_wrong_audience_returns_401(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    token = _mint_es256_token(private_key, overrides={"aud": "other-service"})
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        with pytest.raises(HTTPException) as exc:
            verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 401


def test_verify_rejects_anonymous_user_with_403(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    token = _mint_es256_token(private_key, overrides={"is_anonymous": True})
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        with pytest.raises(HTTPException) as exc:
            verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 403


def test_verify_rejects_anon_role_with_403(ec_keypair, auth_settings):
    private_key, public_key = ec_keypair
    token = _mint_es256_token(private_key, overrides={"role": "anon"})
    with patch("app.auth._get_jwk_client", return_value=_mock_jwk_client(public_key)):
        with pytest.raises(HTTPException) as exc:
            verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 403


def test_verify_rejects_unconfigured_hs256_token_with_401(auth_settings):
    token = jwt.encode(
        {"sub": "u1", "aud": "authenticated", "iss": TEST_ISSUER, "exp": 9999999999},
        "some-secret-at-least-32-bytes-long",
        algorithm="HS256",
    )
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token, settings=auth_settings)
    assert exc.value.status_code == 401


def test_idor_blocked_when_requesting_another_users_data(client):
    prog = client.get("/api/learning/progress", params={"student_id": "someone_else"})
    assert prog.status_code == 403

    recs = client.get("/api/learning/recommendations", params={"student_id": "someone_else"})
    assert recs.status_code == 403

    save = client.post(
        "/api/learning/save-result",
        json={
            "student_id": "someone_else",
            "body_system": "Muscular System",
            "topic": "Upper Limb",
            "total_questions": 5,
            "correct_answers": 5,
        },
    )
    assert save.status_code == 403
