import React from 'react';

export default function ProgressCard({
  icon: Icon,
  label,
  value,
  sublabel,
  progress,
  accentColor = 'var(--cyan-300)',
  badgeText,
}) {
  return (
    <div className="glass-card interactive stat-card">
      <div className="stat-card-top">
        <div className="stat-icon" style={{ color: accentColor }}>
          {Icon && <Icon size={19} />}
        </div>
        {badgeText && <span className="badge muted">{badgeText}</span>}
      </div>

      <div>
        <div className="stat-value" style={{ color: accentColor }}>
          {value}
        </div>
        <div className="stat-label">{label}</div>
        {sublabel && (
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
            {sublabel}
          </div>
        )}
      </div>

      {typeof progress === 'number' && (
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
    </div>
  );
}
