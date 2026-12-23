import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isConfigured, loading } = useAuth();
  const location = useLocation();

  if (!isConfigured) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand" style={{ marginBottom: "1rem" }}>
            <div className="brand-mark">A360</div>
            <div>
              <h1 style={{ fontSize: "1.1rem", margin: 0 }}>Configuration Required</h1>
              <span>Supabase Auth environment variables are missing</span>
            </div>
          </div>
          <div className="error-banner" style={{ marginBottom: 0 }}>
            Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
            <code>frontend/.env.local</code> and restart Vite.
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <div className="auth-spinner" aria-hidden="true" />
          <p className="subtitle" style={{ marginTop: "0.75rem" }}>
            Verifying your session...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children || <Outlet />;
}
