import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bookmark, Plus, Search, Trash2 } from 'lucide-react';
import { useLearning } from '../context/LearningContext';
import { STRUCTURES, STRUCTURE_BY_ID } from '../data/structures';

export default function Bookmarks() {
  const navigate = useNavigate();
  const { state, toggleBookmark } = useLearning();
  const [query, setQuery] = useState('');

  const savedStructures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.bookmarks
      .map((id) => STRUCTURE_BY_ID[id])
      .filter(Boolean)
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.system.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q)
      );
  }, [state.bookmarks, query]);

  const quickAdd = useMemo(
    () => STRUCTURES.filter((s) => !state.bookmarks.includes(s.id)).slice(0, 6),
    [state.bookmarks]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <Bookmark size={12} /> {state.bookmarks.length} Saved Structures
          </span>
          <h1>Bookmarks</h1>
          <p>
            Review, search, and jump straight to your saved high-yield anatomical structures. Persisted automatically in LocalStorage.
          </p>
        </div>
        <Link to="/search" className="btn btn-secondary">
          <Search size={15} /> Find More Structures
        </Link>
      </div>

      {/* Search Saved */}
      <div className="filter-bar">
        <div className="search-input-wrap" style={{ maxWidth: 420 }}>
          <Search size={16} />
          <input
            className="input"
            placeholder="Search saved bookmarks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {savedStructures.length === 0 ? (
        <div className="glass-card empty-state" style={{ marginBottom: 24 }}>
          <Bookmark size={34} />
          <h3>{state.bookmarks.length === 0 ? 'No bookmarks saved yet' : 'No bookmarks match your search'}</h3>
          <p style={{ marginBottom: 16 }}>
            Bookmark important muscles, bones, and organs while exploring the 3D viewer or use the quick-add chips below.
          </p>
          <Link to="/viewer" className="btn btn-primary btn-sm">
            Explore 3D Anatomy
          </Link>
        </div>
      ) : (
        <div className="cards-grid-3" style={{ marginBottom: 28 }}>
          {savedStructures.map((s) => (
            <div key={s.id} className="glass-card interactive structure-card" style={{ cursor: 'default' }}>
              <div className="structure-card-head">
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    <span className="badge">{s.category}</span>
                    <span className="badge blue" style={{ textTransform: 'capitalize' }}>
                      {s.system}
                    </span>
                  </div>
                  <h3>{s.name}</h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{s.region}</div>
                </div>
                <button
                  className="icon-btn"
                  style={{ width: 32, height: 32, color: 'var(--danger)' }}
                  title="Remove bookmark"
                  onClick={() => toggleBookmark(s.id, s.name)}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <p>{s.description}</p>

              <button
                className="btn btn-primary btn-sm"
                style={{ marginTop: 'auto', width: '100%' }}
                onClick={() => navigate(`/viewer?system=${s.system}&structure=${s.id}`)}
              >
                Open in 3D Viewer <ArrowUpRight size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Quick Add Suggestions */}
      {quickAdd.length > 0 && (
        <div className="glass-card panel-card">
          <div className="panel-header">
            <h3>Suggested High-Yield Structures to Bookmark</h3>
          </div>
          <div className="structure-chip-list">
            {quickAdd.map((s) => (
              <button
                key={s.id}
                className="btn btn-secondary btn-sm"
                onClick={() => toggleBookmark(s.id, s.name)}
              >
                <Plus size={13} /> {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
