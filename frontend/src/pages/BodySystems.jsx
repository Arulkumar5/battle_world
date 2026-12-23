import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Layers } from 'lucide-react';
import { BODY_SYSTEMS } from '../data/bodySystems';
import BodySystemPreview from '../components/three/BodySystemPreview';

export default function BodySystems() {
  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <Layers size={12} /> 6 Core Anatomical Systems
          </span>
          <h1>Body Systems Explorer</h1>
          <p>
            Explore live 3D system previews below. Click &ldquo;Explore System in 3D&rdquo; to isolate its structures, layers, and camera focus in the full-screen viewer.
          </p>
        </div>
        <Link to="/layers" className="btn btn-secondary">
          <Layers size={15} /> Layer-by-Layer Mode
        </Link>
      </div>

      <div className="cards-grid-3">
        {BODY_SYSTEMS.map((sys) => (
          <div key={sys.id} className="glass-card interactive" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {/* Live Interactive 3D System Preview */}
            <div
              style={{
                background: `radial-gradient(circle at 50% 45%, ${sys.color}22, rgba(4, 10, 24, 0.94) 72%)`,
                borderBottom: '1px solid var(--border-subtle)',
                position: 'relative',
              }}
            >
              <BodySystemPreview system={sys.id} height={220} autoRotate />
              <span
                className="badge"
                style={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  background: 'rgba(4,10,24,0.82)',
                  color: sys.accent,
                  borderColor: `${sys.color}55`,
                }}
              >
                <span className="system-dot" style={{ width: 7, height: 7, background: sys.color, color: sys.color }} />
                {sys.shortName}
              </span>
            </div>

            <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
              <div>
                <h3 style={{ fontSize: '1.18rem', marginBottom: 6 }}>{sys.name}</h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{sys.description}</p>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 7, fontWeight: 600 }}>
                  Major Structures
                </div>
                <div className="structure-chip-list">
                  {sys.majorStructures.slice(0, 6).map((name) => (
                    <span key={name} className="structure-mini-chip" style={{ cursor: 'default' }}>
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 7, fontWeight: 600 }}>
                  Core Functions
                </div>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {sys.functions.slice(0, 3).map((fn) => (
                    <li key={fn} style={{ display: 'flex', gap: 8, fontSize: '0.81rem', color: 'var(--text-secondary)' }}>
                      <CheckCircle2 size={14} color={sys.accent} style={{ flexShrink: 0, marginTop: 3 }} />
                      <span>{fn}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to={`/viewer?system=${sys.id}`}
                className="btn btn-primary btn-sm"
                style={{ marginTop: 'auto', width: '100%' }}
              >
                Explore {sys.shortName} in 3D <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
