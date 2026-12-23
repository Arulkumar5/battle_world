import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, CheckCircle2, KeyRound } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

export function ResetPasswordPage() {
  const { updatePassword, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await updatePassword(password);
      if (updateError) {
        setError(updateError.message || "Could not update password. Your reset link may have expired.");
      } else {
        setDone(true);
        setTimeout(() => navigate("/chat", { replace: true }), 1200);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">A360</div>
          <div>
            <h1>Set a new password</h1>
            <p className="subtitle">Choose a strong password for your Anatomy360 account</p>
          </div>
        </div>

        {loading && (
          <div style={{ textAlign: "center", padding: "1rem 0" }}>
            <div className="auth-spinner" aria-hidden="true" />
            <p className="subtitle" style={{ marginTop: "0.75rem" }}>
              Validating recovery link...
            </p>
          </div>
        )}

        {!loading && !isAuthenticated && !done && (
          <div className="error-banner">
            This password reset link is missing, invalid, or has expired.{" "}
            <Link to="/forgot-password" className="auth-link">
              Request a new one
            </Link>
            .
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}
        {done && (
          <div className="success-banner">
            <CheckCircle2 size={16} />
            <span>Password updated! Redirecting you to Anatomy360...</span>
          </div>
        )}

        {!loading && isAuthenticated && !done && (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="field">
              <label htmlFor="reset-password">New Password</label>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  id="reset-password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="reset-confirm">Confirm New Password</label>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  id="reset-confirm"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>

            <button className="btn btn-primary auth-submit" type="submit" disabled={submitting}>
              <KeyRound size={15} />
              {submitting ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}

        <p className="auth-footer">
          <Link to="/login" className="auth-link">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
