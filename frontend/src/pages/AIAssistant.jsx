import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import {
  SUGGESTED_QUESTIONS,
  askAnatomyAssistant,
  isLiveAIConnected,
} from '../services/aiService';

function renderRichText(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} style={{ color: 'var(--cyan-300)' }}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export default function AIAssistant() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const liveConnected = isLiveAIConnected();

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      title: 'Welcome to ANATOMY 3D Assistant',
      text:
        'Hello! I am **Your Personal Anatomy Learning Assistant**. Ask me about muscle origins and insertions, organ functions, nervous pathways, or differences between anatomical structures.\n\n' +
        (liveConnected
          ? 'Connected to live Gemini backend API.'
          : 'Currently running in **Frontend Prototype Mode** with curated sample educational answers. The AI service is isolated in `src/services/aiService.js` for clean Gemini / FastAPI integration later.'),
      source: liveConnected ? 'live-api' : 'demo-local',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef();
  const autoAskedRef = useRef(false);

  const sendMessage = async (rawText) => {
    const text = (rawText ?? input).trim();
    if (!text || loading) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const reply = await askAnatomyAssistant(text);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          title: reply.title,
          text: reply.text,
          source: reply.source,
          model: reply.model,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: `Could not reach the AI service: ${err.message}`,
          source: 'error',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (initialQuery && !autoAskedRef.current) {
      autoAskedRef.current = true;
      sendMessage(initialQuery);
    }
  }, [initialQuery]);

  return (
    <div className="ai-layout">
      {/* LEFT SUGGESTED PROMPTS */}
      <aside className="glass-card ai-suggestions-panel">
        <div>
          <span className={`badge ${liveConnected ? 'success' : 'warning'}`} style={{ marginBottom: 10 }}>
            <Sparkles size={11} /> {liveConnected ? 'Live Gemini Connected' : 'Demo Responses (No API)'}
          </span>
          <h2 style={{ fontSize: '1.15rem', marginBottom: 6 }}>
            Your Personal Anatomy Learning Assistant
          </h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Try one of these high-yield questions or type your own below.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--text-muted)', fontWeight: 600 }}>
            Suggested Questions
          </span>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button key={q} className="ai-prompt-btn" onClick={() => sendMessage(q)} disabled={loading}>
              {q}
            </button>
          ))}
        </div>

        <div className="notice-box" style={{ marginTop: 'auto' }}>
          <strong>Backend Ready:</strong> Set <span className="mono">VITE_API_BASE_URL</span> in your `.env` to route prompts directly to <span className="mono">POST /api/ai/ask</span> (FastAPI + Gemini).
        </div>
      </aside>

      {/* RIGHT CHAT PANEL */}
      <section className="glass-card ai-chat-panel">
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="stat-icon" style={{ width: 34, height: 34 }}>
              <Bot size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>ANATOMY 3D AI Tutor</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {liveConnected ? 'Gemini API via FastAPI' : 'Offline Sample Knowledge Base (Prototype)'}
              </div>
            </div>
          </div>
          <span className="pulse-dot green" />
        </div>

        <div className="ai-messages">
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: m.role === 'user' ? 'flex-end' : 'flex-start',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', color: 'var(--text-muted)', padding: '0 6px' }}>
                {m.role === 'user' ? <User size={12} /> : <Bot size={12} color="#22d3ee" />}
                <span>{m.role === 'user' ? 'You' : m.model || 'Anatomy Assistant'}</span>
              </div>
              <div className={`chat-bubble ${m.role}`}>
                {m.title && (
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.98rem', color: '#e0f2fe', marginBottom: 6 }}>
                    {m.title}
                  </div>
                )}
                {renderRichText(m.text)}
              </div>
            </div>
          ))}

          {loading && (
            <div className="chat-bubble assistant" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="spinner" style={{ width: 18, height: 18 }} />
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Thinking...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="ai-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <input
            className="input"
            placeholder="Ask about any muscle, bone, organ, or function..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button className="btn btn-primary" type="submit" disabled={loading || !input.trim()}>
            <Send size={16} /> Send
          </button>
        </form>
      </section>
    </div>
  );
}
