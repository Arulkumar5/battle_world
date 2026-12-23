import React, { useRef, useState } from "react";
import { Box, MessageSquare, Send, Sparkles, BookOpen, ShieldCheck, AlertCircle } from "lucide-react";
import { anatomyApi } from "../api/anatomyApi.js";

function renderFormattedText(text) {
  return text.split("\n").map((line, i) => {
    const htmlParts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, j) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={j}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("*") && part.endsWith("*")) {
        return <em key={j}>{part.slice(1, -1)}</em>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={j}
            style={{
              background: "#f1f5f9",
              padding: "0.08rem 0.3rem",
              borderRadius: 4,
              fontSize: "0.82em",
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
    return (
      <div key={i} style={{ marginBottom: line.trim() === "" ? "0.45rem" : "0.18rem" }}>
        {htmlParts}
      </div>
    );
  });
}

const STARTER_PROMPTS = [
  "What is the biceps brachii?",
  "What is its nerve supply?",
  "Explain the heart and aorta.",
  "Where is the collarbone?",
  "How does the diaphragm work?",
];

export function AnatomyChatbot({ studentId = "demo_student", activeStructureId = null, onSelectStructure }) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hello! I'm your **Anatomy360 AI Anatomy Assistant**. Ask about muscles (origin, insertion, action, innervation), bones, organs, nerves, or follow up on any structure selected in the 3D viewer.",
      ai_mode: "rag_fallback",
      is_verified_grounding: true,
      sources: [],
      follow_up_suggestions: STARTER_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState("");
  const [difficulty, setDifficulty] = useState("beginner");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const inFlightRef = useRef(false);

  const sendQuestion = async (questionText) => {
    const cleaned = questionText.trim();
    if (!cleaned || loading || inFlightRef.current) return;
    inFlightRef.current = true;

    setError("");
    const userMsg = { role: "user", content: cleaned };
    const historyPayload = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const data = await anatomyApi.chat({
        message: cleaned,
        student_id: studentId,
        history: historyPayload,
        difficulty_level: difficulty,
        active_structure_id: activeStructureId,
      });

      const assistantMsg = {
        role: "assistant",
        content: data.answer,
        structure_id: data.structure_id,
        identified_structure: data.identified_structure,
        related_structures: data.related_structures || [],
        viewer_action: data.viewer_action,
        verified_confidence: data.verified_confidence,
        is_verified_grounding: data.is_verified_grounding,
        ai_mode: data.ai_mode,
        sources: data.sources || [],
        follow_up_suggestions: data.follow_up_suggestions || [],
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (data.viewer_action?.action && data.viewer_action.action !== "none" && onSelectStructure) {
        onSelectStructure(data.viewer_action);
      }

      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(err.message || "Failed to contact AI assistant backend.");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <MessageSquare size={18} color="#0f766e" />
            AI Anatomy Assistant
          </h2>
          <p className="subtitle">RAG-grounded explanations linked to 3D viewer structure IDs</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <label htmlFor="chat-difficulty" style={{ fontSize: "0.78rem", color: "#5a6b80", fontWeight: 600 }}>
            Level:
          </label>
          <select
            id="chat-difficulty"
            className="select"
            style={{ width: "auto", padding: "0.35rem 0.6rem", fontSize: "0.82rem" }}
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="chat-window">
        {messages.map((msg, idx) => (
          <div key={idx} className={`msg ${msg.role === "user" ? "msg-user" : "msg-assistant"}`}>
            <div>{renderFormattedText(msg.content)}</div>

            {msg.role === "assistant" && idx > 0 && (
              <>
                <div className="msg-meta">
                  {msg.ai_mode === "gemini" && (
                    <span className="badge badge-blue">
                      <Sparkles size={12} /> Gemini Live
                    </span>
                  )}
                  {msg.ai_mode === "rag_fallback" && (
                    <span className="badge badge-teal">
                      <ShieldCheck size={12} /> Verified RAG
                    </span>
                  )}
                  {msg.ai_mode === "no_match_fallback" && (
                    <span className="badge badge-warn">
                      <AlertCircle size={12} /> No Verified Match
                    </span>
                  )}

                  {msg.structure_id && (
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => onSelectStructure && onSelectStructure(msg.viewer_action)}
                    >
                      <Box size={12} /> View in 3D: {msg.structure_id}
                    </button>
                  )}
                </div>

                {msg.sources?.length > 0 && (
                  <div className="msg-sources">
                    <BookOpen size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                    Sources: {msg.sources.map((s) => s.title).join(" · ")}
                  </div>
                )}

                {msg.follow_up_suggestions?.length > 0 && idx === messages.length - 1 && (
                  <div className="chips-row">
                    {msg.follow_up_suggestions.map((sug, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: "0.28rem 0.6rem", fontSize: "0.75rem" }}
                        onClick={() => sendQuestion(sug)}
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
        {loading && (
          <div className="msg msg-assistant" style={{ fontStyle: "italic", color: "#5a6b80" }}>
            Retrieving verified anatomy references...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          id="chat-message-input"
          name="message"
          className="input"
          placeholder="Ask about any muscle, bone, organ, nerve, or follow-up question..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
        />
        <button className="btn btn-primary" type="submit" disabled={loading || !input.trim()}>
          <Send size={15} /> Ask
        </button>
      </form>

      <div className="chips-row">
        {STARTER_PROMPTS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            className="btn btn-outline"
            style={{ padding: "0.26rem 0.6rem", fontSize: "0.75rem" }}
            onClick={() => sendQuestion(p)}
          >
            {p}
          </button>
        ))}
      </div>
    </section>
  );
}
