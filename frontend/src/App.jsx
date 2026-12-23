import React, { useEffect, useState } from "react";
import { MessageSquare, Search, ClipboardCheck, BarChart3, User } from "lucide-react";
import { anatomyApi } from "./api/anatomyApi.js";
import {
  AnatomyChatbot,
  AnatomySearch,
  QuizGenerator,
  LearningDashboard,
  StructureBridgePanel,
} from "./components/index.js";

const TABS = [
  { id: "chat", label: "AI Assistant", icon: MessageSquare },
  { id: "search", label: "Smart Search", icon: Search },
  { id: "quiz", label: "Quiz Generator", icon: ClipboardCheck },
  { id: "progress", label: "Learning Dashboard", icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("chat");
  const [studentId, setStudentId] = useState("demo_student");
  const [viewerAction, setViewerAction] = useState(null);
  const [health, setHealth] = useState(null);
  const [refreshToken, setRefreshToken] = useState(0);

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

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">A360</div>
          <div>
            <h1>Anatomy360 — AI & Learning Module</h1>
            <span>Member 4 Independent Module · RAG + Gemini + 3D Viewer Bridge</span>
          </div>
        </div>
        <div className="status-row">
          <div className="student-input">
            <User size={14} />
            <input
              id="student-id-input"
              name="student_id"
              aria-label="Student ID"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value || "demo_student")}
              placeholder="student_id"
            />
          </div>
          {health?.status === "ok" ? (
            <>
              <span className="badge badge-green">API Online · {health.registry_structures_count} Structures</span>
              <span className={`badge ${health.gemini_configured ? "badge-blue" : "badge-teal"}`}>
                {health.gemini_configured ? "Gemini Live" : "Verified RAG Mode"}
              </span>
            </>
          ) : (
            <span className="badge badge-red">Backend Offline</span>
          )}
        </div>
      </header>

      <nav className="nav-tabs" aria-label="Module Navigation">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`tab-btn ${activeTab === id ? "active" : ""}`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </nav>

      <main className="workspace">
        <div>
          {activeTab === "chat" && (
            <AnatomyChatbot
              studentId={studentId}
              activeStructureId={viewerAction?.structure_id || null}
              onSelectStructure={handleSelectStructure}
            />
          )}
          {activeTab === "search" && <AnatomySearch onSelectStructure={handleSelectStructure} />}
          {activeTab === "quiz" && (
            <QuizGenerator
              studentId={studentId}
              onSelectStructure={handleSelectStructure}
              onQuizCompleted={() => setRefreshToken((n) => n + 1)}
            />
          )}
          {activeTab === "progress" && (
            <LearningDashboard
              studentId={studentId}
              refreshToken={refreshToken}
              onSelectStructure={handleSelectStructure}
            />
          )}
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
