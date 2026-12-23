import React, { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { MessageSquare, Search, ClipboardCheck, BarChart3, User, LogOut } from "lucide-react";
import { anatomyApi } from "./api/anatomyApi.js";
import { useAuth } from "./auth/AuthContext.jsx";
import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { SignupPage } from "./pages/SignupPage.jsx";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage.jsx";
import { ResetPasswordPage } from "./pages/ResetPasswordPage.jsx";
import {
  AnatomyChatbot,
  AnatomySearch,
  QuizGenerator,
  LearningDashboard,
  StructureBridgePanel,
} from "./components/index.js";

const TABS = [
  { to: "/chat", label: "AI Assistant", icon: MessageSquare },
  { to: "/search", label: "Smart Search", icon: Search },
  { to: "/quiz", label: "Quiz Generator", icon: ClipboardCheck },
  { to: "/progress", label: "Learning Dashboard", icon: BarChart3 },
];

function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [viewerAction, setViewerAction] = useState(null);
  const [health, setHealth] = useState(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const studentId = user?.id || "";
  const displayName = user?.fullName || user?.email || "Student";

  useEffect(() => {
    anatomyApi
      .health()
      .then(setHealth)
      .catch(() => setHealth({ status: "offline" }));
  }, []);

  const handleSelectStructure = (action) => {
    if (action && action.action !== "none" && action.structure_id) {
      setViewerAction(action);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">A360</div>
          <div>
            <h1>Anatomy360 — AI &amp; Learning Module</h1>
            <span>Member 4 Independent Module · RAG + Gemini + 3D Viewer Bridge</span>
          </div>
        </div>
        <div className="status-row">
          <div className="user-pill" title={user?.email || studentId}>
            <User size={14} />
            <span>{displayName}</span>
          </div>
          {health?.status === "ok" ? (
            <>
              <span className="badge badge-green">
                API Online · {health.registry_structures_count} Structures
              </span>
              <span className={`badge ${health.gemini_configured ? "badge-blue" : "badge-teal"}`}>
                {health.gemini_configured ? "Gemini Live" : "Verified RAG Mode"}
              </span>
            </>
          ) : (
            <span className="badge badge-red">Backend Offline</span>
          )}
          <button
            type="button"
            className="btn btn-outline btn-signout"
            onClick={handleSignOut}
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </header>

      <nav className="nav-tabs" aria-label="Module Navigation">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `tab-btn ${isActive ? "active" : ""}`}
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="workspace">
        <div>
          <Routes>
            <Route
              path="/chat"
              element={
                <AnatomyChatbot
                  studentId={studentId}
                  activeStructureId={viewerAction?.structure_id || null}
                  onSelectStructure={handleSelectStructure}
                />
              }
            />
            <Route
              path="/search"
              element={<AnatomySearch onSelectStructure={handleSelectStructure} />}
            />
            <Route
              path="/quiz"
              element={
                <QuizGenerator
                  studentId={studentId}
                  onSelectStructure={handleSelectStructure}
                  onQuizCompleted={() => setRefreshToken((n) => n + 1)}
                />
              }
            />
            <Route
              path="/progress"
              element={
                <LearningDashboard
                  studentId={studentId}
                  displayName={displayName}
                  refreshToken={refreshToken}
                  onSelectStructure={handleSelectStructure}
                />
              }
            />
            <Route path="*" element={<Navigate to="/chat" replace />} />
          </Routes>
        </div>

        <StructureBridgePanel viewerAction={viewerAction} />
      </main>

      <footer className="disclaimer-bar">
        Educational information only — Anatomy360 AI does not replace professional medical advice, diagnosis, or
        treatment. Sources: OpenStax Anatomy &amp; Physiology 2e (CC BY 4.0), NIH MedlinePlus, Gray&apos;s Anatomy (20th ed.).
      </footer>
    </div>
  );
}

export default function App() {
  const { isPasswordRecovery } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isPasswordRecovery) {
      navigate("/reset-password", { replace: true });
    }
  }, [isPasswordRecovery, navigate]);

  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Protected Application Routes */}
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Navigate to="/chat" replace />} />
        <Route path="/*" element={<AppLayout />} />
      </Route>
    </Routes>
  );
}
