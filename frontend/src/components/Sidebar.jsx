import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  Bookmark,
  Bone,
  BookOpen,
  Bot,
  Box,
  ClipboardCheck,
  Dumbbell,
  Layers,
  LayoutDashboard,
  Network,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useLearning } from '../context/LearningContext';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/viewer', label: 'Explore 3D Anatomy', icon: Box, badge: '3D' },
      { to: '/layers', label: 'Layer Exploration', icon: Layers },
      { to: '/systems', label: 'Body Systems', icon: Network },
    ],
  },
  {
    label: 'Reference Library',
    items: [
      { to: '/muscles', label: 'Muscle Library', icon: Dumbbell },
      { to: '/viewer?system=skeletal', label: 'Skeletal System', icon: Bone, exact: false },
      { to: '/search', label: 'Anatomy Search', icon: Search },
    ],
  },
  {
    label: 'Practice & AI',
    items: [
      { to: '/quiz', label: 'Anatomy Quiz', icon: ClipboardCheck },
      { to: '/assistant', label: 'AI Anatomy Assistant', icon: Bot, badge: 'AI' },
      { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
      { to: '/study', label: 'Study Mode', icon: BookOpen },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export default function Sidebar({ open, onClose }) {
  const { overallProgress, state } = useLearning();

  return (
    <>
      <div className={`sidebar-backdrop ${open ? 'open' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Application Sidebar">
        <div className="sidebar-brand">
          <Link to="/" className="brand-logo" onClick={onClose}>
            <span className="brand-mark">
              <Activity size={19} strokeWidth={2.4} />
            </span>
            <span>
              ANATOMY <span className="brand-accent">3D</span>
            </span>
          </Link>
          <button
            className="icon-btn topbar-menu-btn"
            style={{ width: 32, height: 32 }}
            aria-label="Close Sidebar"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="sidebar-section-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isSkeletalLink = item.label === 'Skeletal System';
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) => {
                      const active = isSkeletalLink ? false : isActive;
                      return `sidebar-link ${active ? 'active' : ''}`;
                    }}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {item.badge && <span className="sidebar-badge">{item.badge}</span>}
                    {item.label === 'Bookmarks' && state.bookmarks.length > 0 && (
                      <span className="sidebar-badge">{state.bookmarks.length}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-progress-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 6 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Course Mastery</span>
              <strong className="mono" style={{ color: 'var(--cyan-300)' }}>
                {overallProgress}%
              </strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${overallProgress}%` }} />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
