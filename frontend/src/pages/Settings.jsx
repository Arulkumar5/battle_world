import React, { useState } from 'react';
import { Database, RefreshCw, RotateCcw, Save, Settings as SettingsIcon, Sliders } from 'lucide-react';
import { useLearning } from '../context/LearningContext';
import { API_CONFIG } from '../services/apiClient';

export default function Settings() {
  const { state, updateUser, updateSettings, resetProgress, restoreDemoData, showToast } = useLearning();
  const [name, setName] = useState(state.user.name);
  const [role, setRole] = useState(state.user.role);
  const [email, setEmail] = useState(state.user.email);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    updateUser({ name: name.trim(), role: role.trim(), email: email.trim() });
    showToast('Profile preferences saved locally');
  };

  return (
    <div style={{ maxWidth: 880 }}>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <SettingsIcon size={12} /> Preferences &amp; Integrations
          </span>
          <h1>Settings</h1>
          <p>
            Configure your local student profile, 3D viewer rendering preferences, and review backend integration readiness.
          </p>
        </div>
      </div>

      {/* Student Profile */}
      <form className="glass-card panel-card" style={{ marginBottom: 20 }} onSubmit={handleSaveProfile}>
        <h3 style={{ marginBottom: 16 }}>Student Profile (LocalStorage)</h3>
        <div className="cards-grid-2">
          <div className="form-group">
            <label className="form-label">Display Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Academic Role</label>
            <input className="input" value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Email</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button className="btn btn-primary btn-sm" type="submit">
          <Save size={14} /> Save Profile
        </button>
      </form>

      {/* 3D Viewer Preferences */}
      <div className="glass-card panel-card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sliders size={17} color="#22d3ee" /> 3D Rendering Preferences
        </h3>
        <div className="list-stack">
          {[
            {
              key: 'highQuality3D',
              title: 'High Quality Shadows & Anti-Aliasing',
              desc: 'Enables higher DPR and ambient particle effects inside the 3D scene.',
            },
            {
              key: 'showGrid',
              title: 'Show Reference Floor Grid',
              desc: 'Displays the holographic cyan reference rings beneath the anatomical model.',
            },
            {
              key: 'autoRotate',
              title: 'Auto-Rotate on Viewer Open',
              desc: 'Slowly spins the 3D human body when entering the full viewer.',
            },
            {
              key: 'defaultLabels',
              title: 'Show 3D Labels by Default',
              desc: 'Automatically displays floating anatomical pin labels inside the viewer.',
            },
          ].map((opt) => (
            <div key={opt.key} className="list-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{opt.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{opt.desc}</div>
              </div>
              <button
                className={`btn btn-sm ${state.settings[opt.key] ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => updateSettings({ [opt.key]: !state.settings[opt.key] })}
              >
                {state.settings[opt.key] ? 'On' : 'Off'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Backend Integration Readiness */}
      <div className="glass-card panel-card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Database size={17} color="#60a5fa" /> Backend &amp; Gemini API Integration
        </h3>
        <div className="detail-kv-list" style={{ marginTop: 8 }}>
          <div className="detail-kv">
            <label>FastAPI + PostgreSQL API Client (`src/services/apiClient.js`)</label>
            <p className="mono">
              {API_CONFIG.isConfigured
                ? `Connected to ${API_CONFIG.baseUrl}`
                : 'Not configured — running standalone with LocalStorage prototype persistence'}
            </p>
          </div>
          <div className="detail-kv">
            <label>AI Assistant Service (`src/services/aiService.js`)</label>
            <p className="mono">
              {API_CONFIG.isConfigured
                ? 'Routing POST /api/ai/ask to FastAPI Gemini proxy'
                : 'Demo Mode — set VITE_API_BASE_URL in .env to connect Gemini API'}
            </p>
          </div>
        </div>
      </div>

      {/* Data Controls */}
      <div className="glass-card panel-card">
        <h3 style={{ marginBottom: 12 }}>Prototype Data Management</h3>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
          Manage your locally stored progress, explored structures, quiz history, and bookmarks.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={restoreDemoData}>
            <RefreshCw size={14} /> Restore Demo Data
          </button>
          <button className="btn btn-danger btn-sm" onClick={resetProgress}>
            <RotateCcw size={14} /> Clear All Progress
          </button>
        </div>
      </div>
    </div>
  );
}
