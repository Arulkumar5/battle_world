import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Activity, Menu, X } from 'lucide-react';
import { useLearning } from '../context/LearningContext';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { setAuthModalOpen, state } = useLearning();

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-logo" onClick={() => setMobileOpen(false)}>
          <span className="brand-mark">
            <Activity size={20} strokeWidth={2.4} />
          </span>
          <span>
            ANATOMY <span className="brand-accent">3D</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary Navigation">
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Home
          </NavLink>
          <NavLink to="/viewer" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Explore Anatomy
          </NavLink>
          <NavLink to="/study" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Learning
          </NavLink>
          <a href="#about" className="nav-link">
            About
          </a>
        </nav>

        <div className="nav-actions">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setAuthModalOpen(true)}
          >
            {state.user.isLoggedIn ? state.user.name.split(' ')[0] : 'Login'}
          </button>
          <Link to="/dashboard" className="btn btn-primary btn-sm">
            Get Started
          </Link>
        </div>

        <button
          className="icon-btn nav-mobile-toggle"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((o) => !o)}
        >
          {mobileOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer">
          <Link to="/" className="nav-link" onClick={() => setMobileOpen(false)}>
            Home
          </Link>
          <Link to="/viewer" className="nav-link" onClick={() => setMobileOpen(false)}>
            Explore Anatomy
          </Link>
          <Link to="/study" className="nav-link" onClick={() => setMobileOpen(false)}>
            Learning
          </Link>
          <a href="#about" className="nav-link" onClick={() => setMobileOpen(false)}>
            About
          </a>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button
              className="btn btn-secondary btn-sm"
              style={{ flex: 1 }}
              onClick={() => {
                setMobileOpen(false);
                setAuthModalOpen(true);
              }}
            >
              Login
            </button>
            <Link
              to="/dashboard"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              onClick={() => setMobileOpen(false)}
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
