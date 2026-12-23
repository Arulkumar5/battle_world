import React from 'react';
import { Bookmark, ArrowUpRight } from 'lucide-react';
import { useLearning } from '../context/LearningContext';

export default function StructureCard({
  structure,
  onSelect,
  onOpenViewer,
  selected = false,
  compact = false,
}) {
  const { isBookmarked, toggleBookmark } = useLearning();
  const saved = isBookmarked(structure.id);

  return (
    <div
      className={`glass-card interactive structure-card ${selected ? 'selected' : ''}`}
      onClick={() => onSelect && onSelect(structure)}
    >
      <div className="structure-card-head">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            {structure.category || structure.system}
          </span>
          <h3>{structure.name}</h3>
          {structure.latinName && (
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              {structure.latinName}
            </div>
          )}
        </div>
        <button
          className={`icon-btn ${saved ? 'active' : ''}`}
          style={{ width: 32, height: 32, flexShrink: 0 }}
          aria-label={saved ? 'Remove bookmark' : 'Bookmark structure'}
          onClick={(e) => {
            e.stopPropagation();
            toggleBookmark(structure.id, structure.name);
          }}
        >
          <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      <p>{structure.description || structure.location}</p>

      {!compact && (
        <div className="structure-meta-grid">
          <div className="structure-meta-item">
            <span>Region</span>
            <strong>{structure.region}</strong>
          </div>
          <div className="structure-meta-item">
            <span>System</span>
            <strong style={{ textTransform: 'capitalize' }}>{structure.system}</strong>
          </div>
        </div>
      )}

      {onOpenViewer && (
        <button
          className="btn btn-secondary btn-sm"
          style={{ marginTop: 'auto', width: '100%' }}
          onClick={(e) => {
            e.stopPropagation();
            onOpenViewer(structure);
          }}
        >
          Inspect in 3D <ArrowUpRight size={14} />
        </button>
      )}
    </div>
  );
}
