import React, { useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useLearning } from '../context/LearningContext';

export default function AuthModal() {
  const { authModalOpen, setAuthModalOpen, state, updateUser, showToast } = useLearning();
  const [name, setName] = useState(state.user.name);
  const [email, setEmail] = useState(state.user.email);
  const [password, setPassword] = useState('');

  if (!authModalOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    updateUser({
      name: name.trim() || 'Student User',
      email: email.trim() || 'student@anatomy3d.edu',
      isLoggedIn: true,
    });
    showToast(`Signed in locally as ${name.trim() || 'Student User'}`);
    setAuthModalOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setAuthModalOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge" style={{ marginBottom: 8 }}>Prototype Auth</span>
            <h2>Student Sign In</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Frontend demo session saved in LocalStorage. Ready for FastAPI JWT integration.
            </p>
          </div>
          <button className="icon-btn" onClick={() => setAuthModalOpen(false)} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Dr. Maya Patel"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Institutional Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Password (Demo — not transmitted)</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <div className="notice-box" style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
            <ShieldCheck size={16} color="#22d3ee" style={{ flexShrink: 0 }} />
            <span>No credentials leave your browser in prototype mode.</span>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setAuthModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
              {state.user.isLoggedIn ? 'Update Profile' : 'Enter Dashboard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
