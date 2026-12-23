import React from "react";
import { Box } from "lucide-react";

/**
 * Integration preview panel showing the exact JSON payload forwarded
 * to Member 1-3's 3D Anatomy Viewer when a student interacts with AI/Search/Quiz.
 */
export function StructureBridgePanel({ viewerAction }) {
  return (
    <aside className="card" style={{ position: "sticky", top: "1rem" }}>
      <h3 className="card-title" style={{ fontSize: "0.95rem" }}>
        <Box size={17} color="#2563eb" />
        3D Viewer Event Bridge
      </h3>
      <p className="subtitle" style={{ marginBottom: "0.7rem" }}>
        Live <code>structure_id</code> payload emitted to the main Anatomy360 3D viewer.
      </p>

      {viewerAction && viewerAction.action !== "none" && viewerAction.structure_id ? (
        <>
          <div style={{ background: "#ebf2ff", border: "1px solid #c7dcff", borderRadius: 10, padding: "0.75rem" }}>
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>
              Active Highlight Target
            </div>
            <div style={{ fontSize: "1rem", fontWeight: 700, marginTop: "0.2rem" }}>
              {viewerAction.name || viewerAction.structure_id}
            </div>
            <div style={{ fontSize: "0.77rem", color: "#334155", marginTop: "0.15rem" }}>
              ID: <code>{viewerAction.structure_id}</code>
            </div>
            {viewerAction.mesh_key && (
              <div style={{ fontSize: "0.77rem", color: "#334155" }}>
                Mesh: <code>{viewerAction.mesh_key}</code>
              </div>
            )}
            <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: "0.25rem" }}>
              {viewerAction.category} · {viewerAction.system}
            </div>
          </div>

          <pre className="code-block">{JSON.stringify(viewerAction, null, 2)}</pre>
        </>
      ) : (
        <div
          style={{
            background: "#f0f5f9",
            border: "1px dashed #cbd5e1",
            borderRadius: 10,
            padding: "1rem",
            fontSize: "0.82rem",
            color: "#5a6b80",
            textAlign: "center",
          }}
        >
          Ask the chatbot, run a search, or click any <strong>3D</strong> chip to emit a live{" "}
          <code>viewer_action</code> event.
        </div>
      )}
    </aside>
  );
}
