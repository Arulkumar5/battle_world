import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Lock, Mail, User, UserPlus, CheckCircle2 } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

export function SignupPage() {
  const { signUp, isAuthenticated, isConfigured, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  if (!authLoading && isAuthenticated) {
    return <Navigate to="/chat" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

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
      const { data, error: signUpError } = await signUp(email, password, fullName);
      if (signUpError) {
        setError(signUpError.message || "Could not create account.");
      } else if (data?.session) {
        navigate("/chat", { replace: true });
      } else {
        setSuccessMsg(
          "Account created! Check your email inbox for a confirmation link before signing in."
        );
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
            <h1>Create your account</h1>
            <p className="subtitle">Save quiz results, track weak areas &amp; sync learning progress</p>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}
        {successMsg && (
          <div className="success-banner">
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field">
            <label htmlFor="signup-name">Full Name (Optional)</label>
            <div className="input-with-icon">
              <User size={16} />
              <input
                id="signup-name"
                type="text"
                className="input"
                autoComplete="name"
                placeholder="Dr. Alex Rivera"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="signup-email">Email</label>
            <div className="input-with-icon">
              <Mail size={16} />
              <input
                id="signup-email"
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

          <div className="field">
            <label htmlFor="signup-password">Password</label>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                id="signup-password"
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
            <label htmlFor="signup-confirm">Confirm Password</label>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                id="signup-confirm"
                type="password"
                className="input"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <button className="btn btn-primary auth-submit" type="submit" disabled={submitting || !isConfigured}>
            <UserPlus size={16} />
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account?{" "}
          <Link to="/login" className="auth-link">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
