import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bookmark, Bot, Search as SearchIcon, X } from 'lucide-react';
import { STRUCTURES } from '../data/structures';
import { BODY_SYSTEMS } from '../data/bodySystems';
import StructureCard from '../components/StructureCard';
import { useLearning } from '../context/LearningContext';

const CATEGORIES = ['All', 'Muscle', 'Bone', 'Organ', 'Nerve', 'Vessel', 'System'];

export default function Search() {
  const navigate = useNavigate();
  const { isBookmarked, toggleBookmark, markExplored } = useLearning();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [detailItem, setDetailItem] = useState(null);

  // Merge body systems into the unified search catalog
  const allEntries = useMemo(() => {
    const sysEntries = BODY_SYSTEMS.map((s) => ({
      id: `sys-${s.id}`,
      name: s.name,
      category: 'System',
      system: s.id,
      region: 'Whole Body',
      description: s.description,
      function: s.functions.join(' · '),
      clinicalNote: s.clinicalNote,
      isSystem: true,
    }));
    return [...STRUCTURES, ...sysEntries];
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((item) => {
      const catMatch =
        category === 'All' || item.category.toLowerCase().includes(category.toLowerCase());
      const qMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.latinName && item.latinName.toLowerCase().includes(q)) ||
        item.system.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.function.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [allEntries, query, category]);

  const openInViewer = (item) => {
    if (item.isSystem) {
      navigate(`/viewer?system=${item.system}`);
    } else {
      markExplored(item.id);
      navigate(`/viewer?system=${item.system}&structure=${item.id}`);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <SearchIcon size={12} /> Global Anatomical Index
          </span>
          <h1>Anatomy Search</h1>
          <p>
            Search across muscles, bones, organs, nerves, major vessels, and all six body systems.
          </p>
        </div>
      </div>

      {/* Search Bar & Category Chips */}
      <div className="glass-card panel-card" style={{ marginBottom: 24 }}>
        <div className="search-input-wrap" style={{ marginBottom: 14 }}>
          <SearchIcon size={18} />
          <input
            className="input"
            style={{ padding: '13px 14px 13px 44px', fontSize: '0.98rem' }}
            placeholder="Try: biceps, femur, heart, sciatic, respiratory, liver..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button
              className="icon-btn"
              style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', width: 28, height: 28 }}
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                className={`chip ${category === c ? 'active' : ''}`}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {results.length} results
          </span>
        </div>
      </div>

      {/* Results Grid */}
      {results.length === 0 ? (
        <div className="glass-card empty-state">
          <SearchIcon size={32} />
          <h3>No matching structures found</h3>
          <p>Try a broader anatomical term or switch the category filter to All.</p>
        </div>
      ) : (
        <div className="cards-grid-3">
          {results.map((item) => (
            <StructureCard
              key={item.id}
              structure={item}
              onSelect={() => {
                setDetailItem(item);
                if (!item.isSystem) markExplored(item.id);
              }}
              onOpenViewer={openInViewer}
            />
          ))}
        </div>
      )}

      {/* Details Modal */}
      {detailItem && (
        <div className="modal-backdrop" onClick={() => setDetailItem(null)}>
          <div className="modal-card" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <span className="badge">{detailItem.category}</span>
                  <span className="badge blue" style={{ textTransform: 'capitalize' }}>
                    {detailItem.system}
                  </span>
                </div>
                <h2>{detailItem.name}</h2>
                {detailItem.latinName && (
                  <p style={{ fontSize: '0.82rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                    {detailItem.latinName}
                  </p>
                )}
              </div>
              <button className="icon-btn" onClick={() => setDetailItem(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="detail-kv-list">
              <div className="detail-kv">
                <label>Region</label>
                <p>{detailItem.region}</p>
              </div>
              <div className="detail-kv">
                <label>Description</label>
                <p>{detailItem.description}</p>
              </div>
              <div className="detail-kv">
                <label>Main Function</label>
                <p>{detailItem.function}</p>
              </div>
              {detailItem.clinicalNote && (
                <div className="detail-kv">
                  <label>Clinical Note</label>
                  <p>{detailItem.clinicalNote}</p>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => openInViewer(detailItem)}>
                Inspect in 3D <ArrowUpRight size={15} />
              </button>
              {!detailItem.isSystem && (
                <button
                  className={`btn ${isBookmarked(detailItem.id) ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleBookmark(detailItem.id, detailItem.name)}
                >
                  <Bookmark size={15} fill={isBookmarked(detailItem.id) ? 'currentColor' : 'none'} />
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => navigate(`/assistant?q=${encodeURIComponent(`Explain ${detailItem.name}`)}`)}
              >
                <Bot size={15} /> Ask AI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
