import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bookmark, Menu, Search, User } from 'lucide-react';
import Sidebar from './Sidebar';
import { useLearning } from '../context/LearningContext';

const ROUTE_TITLES = {
  '/dashboard': 'Student Dashboard',
  '/viewer': 'Interactive 3D Anatomy Viewer',
  '/layers': 'Layer-by-Layer Exploration',
  '/systems': 'Body Systems Explorer',
  '/muscles': 'Muscle Library & Identification',
  '/search': 'Anatomy Search',
  '/quiz': 'Interactive Anatomy Quiz',
  '/assistant': 'AI Anatomy Assistant',
  '/bookmarks': 'Saved Bookmarks',
  '/study': 'Guided Study Mode',
  '/settings': 'Settings & Integrations',
};

export default function AppLayout({ children, flush = false }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { state, setAuthModalOpen } = useLearning();
  const title = ROUTE_TITLES[location.pathname] || 'ANATOMY 3D';

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              className="icon-btn topbar-menu-btn"
              aria-label="Open Navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <span className="topbar-title">{title}</span>
          </div>

          <div className="topbar-right">
            <Link to="/search" className="topbar-search-pill">
              <Search size={14} />
              <span>Search muscles, bones...</span>
            </Link>
            <Link to="/bookmarks" className="icon-btn" aria-label="Bookmarks" title="Saved Bookmarks">
              <Bookmark size={16} />
            </Link>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setAuthModalOpen(true)}
              style={{ gap: 7 }}
            >
              <User size={15} />
              <span>{state.user.name.split(' ')[0]}</span>
            </button>
          </div>
        </header>

        <main className={`page-content ${flush ? 'flush' : ''}`}>{children}</main>
      </div>
    </div>
  );
}
