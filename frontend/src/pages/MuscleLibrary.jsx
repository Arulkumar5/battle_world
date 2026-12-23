import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bookmark, Bot, Dumbbell, Search } from 'lucide-react';
import { MUSCLES } from '../data/muscles';
import BodySystemPreview from '../components/three/BodySystemPreview';
import { useLearning } from '../context/LearningContext';

const REGIONS = ['All', 'Upper Limb (Arm)', 'Shoulder', 'Thorax (Chest)', 'Back & Neck', 'Abdomen (Core)', 'Pelvis & Hip', 'Lower Limb (Thigh)', 'Lower Limb (Leg)'];

export default function MuscleLibrary() {
  const { isBookmarked, toggleBookmark, markExplored } = useLearning();
  const [region, setRegion] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(MUSCLES[0]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MUSCLES.filter((m) => {
      const regionMatch = region === 'All' || m.region === region;
      const textMatch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.region.toLowerCase().includes(q) ||
        m.function.toLowerCase().includes(q) ||
        m.action.toLowerCase().includes(q);
      return regionMatch && textMatch;
    });
  }, [region, query]);

  const handleSelect = (muscle) => {
    setSelected(muscle);
    markExplored(muscle.id);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <Dumbbell size={12} /> {MUSCLES.length} High-Yield Skeletal Muscles
          </span>
          <h1>Muscle Identification Library</h1>
          <p>
            Select any muscle card to inspect its origin, insertion, action, innervation, and live highlighted 3D position.
          </p>
        </div>
        <Link to="/viewer?system=muscular" className="btn btn-primary">
          Full Muscular 3D View <ArrowUpRight size={15} />
        </Link>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <div className="search-input-wrap" style={{ maxWidth: 340 }}>
          <Search size={16} />
          <input
            className="input"
            placeholder="Filter muscles by name, action, or region..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {REGIONS.map((r) => (
            <button
              key={r}
              className={`chip ${region === r ? 'active' : ''}`}
              onClick={() => setRegion(r)}
            >
              {r.split(' (')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="muscle-layout">
        {/* Muscle Cards */}
        <div className="cards-grid-2">
          {filtered.map((m) => {
            const isSel = selected?.id === m.id;
            const saved = isBookmarked(m.id);
            return (
              <div
                key={m.id}
                className={`glass-card interactive structure-card ${isSel ? 'selected' : ''}`}
                onClick={() => handleSelect(m)}
              >
                <div className="structure-card-head">
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
                      <span className="badge">{m.region.split(' (')[0]}</span>
                      <span className="badge muted">{m.layer === 'deep-muscles' ? 'Deep' : 'Superficial'}</span>
                    </div>
                    <h3>{m.name}</h3>
                    <div style={{ fontSize: '0.75rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                      {m.latinName}
                    </div>
                  </div>
                  <button
                    className={`icon-btn ${saved ? 'active' : ''}`}
                    style={{ width: 32, height: 32, flexShrink: 0 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBookmark(m.id, m.name);
                    }}
                    aria-label="Bookmark muscle"
                  >
                    <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <p>{m.function}</p>

                <div className="structure-meta-grid">
                  <div className="structure-meta-item">
                    <span>Location</span>
                    <strong>{m.location.split(',')[0]}</strong>
                  </div>
                  <div className="structure-meta-item">
                    <span>Action</span>
                    <strong>{m.action.split(';')[0]}</strong>
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="glass-card empty-state" style={{ gridColumn: '1 / -1' }}>
              <Search size={28} />
              <p>No muscles match &ldquo;{query}&rdquo; in this region.</p>
            </div>
          )}
        </div>

        {/* Sticky 3D Preview + Detailed Attachment Inspector */}
        {selected && (
          <div className="glass-card muscle-detail-sticky">
            <div className="mini-3d-box">
              <BodySystemPreview
                system={selected.system}
                selectedId={selected.id}
                height={240}
                autoRotate
              />
              <span
                className="badge"
                style={{
                  position: 'absolute',
                  top: 10,
                  left: 10,
                  background: 'rgba(4,10,24,0.82)',
                }}
              >
                Live 3D Highlight
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: '1.35rem' }}>{selected.name}</h2>
                <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                  {selected.latinName} · {selected.region}
                </div>
              </div>
              <button
                className={`icon-btn ${isBookmarked(selected.id) ? 'active' : ''}`}
                onClick={() => toggleBookmark(selected.id, selected.name)}
                aria-label="Bookmark muscle"
              >
                <Bookmark size={16} fill={isBookmarked(selected.id) ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="detail-kv-list">
              <div className="detail-kv">
                <label>Anatomical Location</label>
                <p>{selected.location}</p>
              </div>
              <div className="detail-kv">
                <label>Origin</label>
                <p>{selected.origin}</p>
              </div>
              <div className="detail-kv">
                <label>Insertion</label>
                <p>{selected.insertion}</p>
              </div>
              <div className="detail-kv">
                <label>Action</label>
                <p>{selected.action}</p>
              </div>
              <div className="detail-kv">
                <label>Primary Function</label>
                <p>{selected.function}</p>
              </div>
              <div className="detail-kv">
                <label>Innervation</label>
                <p>{selected.innervation}</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <Link
                to={`/viewer?system=${selected.system}&structure=${selected.id}`}
                className="btn btn-primary btn-sm"
                style={{ flex: 1 }}
              >
                Inspect in 3D <ArrowUpRight size={14} />
              </Link>
              <Link
                to={`/assistant?q=${encodeURIComponent(`Explain the origin and insertion of the ${selected.name}.`)}`}
                className="btn btn-secondary btn-sm"
              >
                <Bot size={14} /> Ask AI
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
