import React, { useEffect, useState } from "react";
import { BarChart3, Target, RefreshCw, Box, AlertTriangle } from "lucide-react";
import { anatomyApi } from "../api/anatomyApi.js";

function scoreColor(score) {
  if (score >= 85) return "#15803d";
  if (score >= 70) return "#0f766e";
  if (score >= 55) return "#d97706";
  return "#b91c1c";
}

export function LearningDashboard({ studentId = "demo_student", displayName = "", refreshToken = 0, onSelectStructure }) {
  const [progress, setProgress] = useState(null);
  const [recs, setRecs] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadData = async () => {
    setError("");
    setLoading(true);
    try {
      const [p, r] = await Promise.all([
        anatomyApi.getProgress(studentId),
        anatomyApi.getRecommendations(studentId, true),
      ]);
      setProgress(p);
      setRecs(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, refreshToken]);

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <BarChart3 size={18} color="#0f766e" />
            Personalized Learning Dashboard
          </h2>
          <p className="subtitle">Student: {displayName || studentId} · Progress, weak areas & rule-based revision plan</p>
        </div>
        <button className="btn btn-outline" type="button" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {progress && (
        <>
          <div className="stats-grid">
            <div className="stat-tile">
              <div className="stat-label">Quizzes Completed</div>
              <div className="stat-value">{progress.total_quizzes}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">Average Score</div>
              <div className="stat-value" style={{ color: scoreColor(progress.overall_average_score) }}>
                {progress.overall_average_score}%
              </div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">Questions Answered</div>
              <div className="stat-value">{progress.total_questions_answered}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">Weak Areas</div>
              <div className="stat-value" style={{ color: progress.weak_areas.length ? "#b91c1c" : "#15803d" }}>
                {progress.weak_areas.length}
              </div>
            </div>
          </div>

          <div className="result-card" style={{ marginTop: 0, background: "#f0f5f9" }}>
            <strong style={{ fontSize: "0.85rem" }}>Progress Summary</strong>
            <p style={{ margin: "0.25rem 0 0", fontSize: "0.86rem" }}>{progress.summary_text}</p>
          </div>

          {progress.topic_progress.length > 0 && (
            <div style={{ marginTop: "1rem" }}>
              <h3 style={{ fontSize: "0.95rem", margin: "0 0 0.5rem" }}>Topic Mastery</h3>
              {progress.topic_progress.map((tp, idx) => (
                <div key={idx} className="result-card" style={{ marginTop: "0.5rem", padding: "0.75rem 0.9rem" }}>
                  <div className="result-top">
                    <div>
                      <strong style={{ fontSize: "0.88rem" }}>{tp.topic}</strong>{" "}
                      <span style={{ fontSize: "0.78rem", color: "#5a6b80" }}>({tp.body_system})</span>
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      {tp.is_weak_area && (
                        <span className="badge badge-red">
                          <AlertTriangle size={11} /> Needs Revision
                        </span>
                      )}
                      <strong style={{ fontSize: "0.88rem", color: scoreColor(tp.average_score) }}>
                        {tp.average_score}%
                      </strong>
                    </div>
                  </div>
                  <div className="progress-bar-bg">
                    <div
                      className="progress-bar-fill"
                      style={{ width: `${tp.average_score}%`, background: scoreColor(tp.average_score) }}
                    />
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "#5a6b80", marginTop: "0.25rem" }}>
                    {tp.attempts_count} attempt(s) · Best: {tp.best_score}% · Mastery: {tp.mastery_level.replace("_", " ")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {recs && (
        <div style={{ marginTop: "1.1rem" }}>
          <div className="result-top" style={{ marginBottom: "0.4rem" }}>
            <h3 style={{ fontSize: "0.95rem", margin: 0, display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Target size={16} color="#0f766e" /> Revision Recommendations
            </h3>
            <span className="badge badge-blue">{recs.engine_mode}</span>
          </div>
          <p style={{ fontSize: "0.84rem", color: "#5a6b80", margin: "0 0 0.5rem" }}>{recs.study_plan_summary}</p>
          {recs.recommendations.map((rec, idx) => (
            <div key={idx} className="result-card" style={{ marginTop: "0.5rem", padding: "0.8rem 0.9rem" }}>
              <div className="result-top">
                <div>
                  <strong style={{ fontSize: "0.88rem" }}>{rec.topic}</strong>{" "}
                  <span style={{ fontSize: "0.77rem", color: "#5a6b80" }}>· {rec.body_system}</span>
                </div>
                <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                  <span
                    className={`badge ${
                      rec.priority === "high" ? "badge-red" : rec.priority === "medium" ? "badge-warn" : "badge-teal"
                    }`}
                  >
                    {rec.priority} priority
                  </span>
                  {rec.structure_id && (
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => onSelectStructure && onSelectStructure(rec.viewer_action)}
                    >
                      <Box size={11} /> 3D
                    </button>
                  )}
                </div>
              </div>
              <div style={{ fontSize: "0.82rem", marginTop: "0.3rem" }}>{rec.reason}</div>
              <div style={{ fontSize: "0.8rem", color: "#0f766e", marginTop: "0.2rem" }}>
                Next: {rec.suggested_action}
              </div>
            </div>
          ))}
        </div>
      )}

      {progress?.recent_history?.length > 0 && (
        <div style={{ marginTop: "1.1rem" }}>
          <h3 style={{ fontSize: "0.95rem", margin: "0 0 0.45rem" }}>Recent Quiz History</h3>
          {progress.recent_history.map((h) => (
            <div
              key={h.attempt_id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.82rem",
                padding: "0.45rem 0",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <span>
                <strong>{h.topic}</strong> · {h.body_system} ({h.difficulty})
              </span>
              <span style={{ fontWeight: 700, color: scoreColor(h.score_percentage) }}>
                {h.correct_answers}/{h.total_questions} ({h.score_percentage}%)
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
