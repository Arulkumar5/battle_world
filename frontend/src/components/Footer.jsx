import React from 'react';
import { Link } from 'react-router-dom';
import { Activity } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="footer" id="about">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link to="/" className="brand-logo" style={{ marginBottom: 14 }}>
              <span className="brand-mark">
                <Activity size={19} />
              </span>
              <span>
                ANATOMY <span className="brand-accent">3D</span>
              </span>
            </Link>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: 320, lineHeight: 1.65 }}>
              Explore the Human Body. Understand Every Structure. An interactive 3D medical education platform crafted for modern anatomy students.
            </p>
          </div>

          <div className="footer-col">
            <h4>Platform</h4>
            <div className="footer-links">
              <Link to="/viewer">3D Anatomy Viewer</Link>
              <Link to="/layers">Layer Dissection</Link>
              <Link to="/systems">Body Systems</Link>
              <Link to="/muscles">Muscle Library</Link>
            </div>
          </div>

          <div className="footer-col">
            <h4>Learning Tools</h4>
            <div className="footer-links">
              <Link to="/study">Guided Study Mode</Link>
              <Link to="/quiz">Anatomy Quiz</Link>
              <Link to="/assistant">AI Anatomy Assistant</Link>
              <Link to="/bookmarks">Saved Bookmarks</Link>
            </div>
          </div>

          <div className="footer-col">
            <h4>Architecture</h4>
            <div className="footer-links">
              <Link to="/dashboard">Student Dashboard</Link>
              <Link to="/search">Structure Search</Link>
              <Link to="/settings">API &amp; Backend Hooks</Link>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 ANATOMY 3D — Interactive Medical Education Prototype</span>
          <span>Built with React, Three.js, React Three Fiber &amp; Drei · Backend-ready for FastAPI + PostgreSQL</span>
        </div>
      </div>
    </footer>
  );
}
