import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Send, CheckCircle2 } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

export function ForgotPasswordPage() {
  const { resetPasswordForEmail, isConfigured } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const { error: resetError } = await resetPasswordForEmail(email);
      if (resetError) {
        setError(resetError.message || "Could not send password reset email.");
      } else {
        setSent(true);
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
            <h1>Reset your password</h1>
            <p className="subtitle">We&apos;ll send a secure recovery link to your email</p>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}
        {sent ? (
          <div className="success-banner">
            <CheckCircle2 size={16} />
            <span>
              If an account exists for <strong>{email}</strong>, a password reset link has been sent.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="field">
              <label htmlFor="forgot-email">Email</label>
              <div className="input-with-icon">
                <Mail size={16} />
                <input
                  id="forgot-email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <button className="btn btn-primary auth-submit" type="submit" disabled={submitting || !isConfigured}>
              <Send size={15} />
              {submitting ? "Sending link..." : "Send reset link"}
            </button>
          </form>
        )}

        <p className="auth-footer">
          Remembered your password?{" "}
          <Link to="/login" className="auth-link">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
