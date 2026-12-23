import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Bot,
  Compass,
  Crosshair,
  Eye,
  Grid3X3,
  Info,
  Layers,
  MousePointerClick,
  PanelLeft,
  PanelRight,
  RotateCcw,
  RotateCw,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import AnatomyCanvas from '../components/three/AnatomyCanvas';
import { ANATOMICAL_LAYERS, BODY_SYSTEMS, SYSTEM_BY_ID } from '../data/bodySystems';
import { STRUCTURES, STRUCTURE_BY_ID } from '../data/structures';
import { useLearning } from '../context/LearningContext';

const INITIAL_LAYERS = Object.fromEntries(
  ANATOMICAL_LAYERS.map((l) => [l.id, { visible: l.defaultVisible, opacity: l.defaultOpacity }])
);

const VIEWS = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'reset', label: 'Reset', icon: RotateCcw },
];

export default function AnatomyViewer() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSys = searchParams.get('system') || 'all';
  const initialStruct = searchParams.get('structure') || null;

  const { state, markExplored, isBookmarked, toggleBookmark, showToast } = useLearning();

  const [activeSystem, setActiveSystem] = useState(initialSys);
  const [selectedId, setSelectedId] = useState(initialStruct);
  const [hoveredId, setHoveredId] = useState(null);
  const [layerState, setLayerState] = useState(INITIAL_LAYERS);
  const [cameraPreset, setCameraPreset] = useState('reset');
  const [presetTick, setPresetTick] = useState(0);
  const [customFocus, setCustomFocus] = useState(null);
  const [showLabels, setShowLabels] = useState(state.settings.defaultLabels);
  const [autoRotate, setAutoRotate] = useState(state.settings.autoRotate);
  const [showGrid, setShowGrid] = useState(state.settings.showGrid);

  // Mobile drawer visibility
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  // Optional custom GLB model integration state
  const [glbUrl, setGlbUrl] = useState(null);
  const [glbName, setGlbName] = useState('');
  const [glbMeta, setGlbMeta] = useState(null);
  const [glbSelectedMesh, setGlbSelectedMesh] = useState(null);
  const fileInputRef = useRef();

  // Sync URL params when navigating from Body Systems / Muscle Library / Search / Bookmarks
  useEffect(() => {
    const paramSys = searchParams.get('system');
    const paramStruct = searchParams.get('structure');
    if (paramSys && paramSys !== activeSystem) {
      setActiveSystem(paramSys);
      // Automatically ensure relevant layers are visible
      const sysDef = SYSTEM_BY_ID[paramSys];
      if (sysDef) {
        setLayerState((prev) => {
          const next = { ...prev };
          sysDef.defaultLayers.forEach((lid) => {
            next[lid] = { ...next[lid], visible: true, opacity: Math.max(next[lid].opacity, 0.9) };
          });
          return next;
        });
      }
    }
    if (paramStruct) {
      setSelectedId(paramStruct);
      markExplored(paramStruct);
      const st = STRUCTURE_BY_ID[paramStruct];
      if (st) {
        setLayerState((prev) => ({
          ...prev,
          [st.layer]: { ...prev[st.layer], visible: true, opacity: Math.max(prev[st.layer].opacity, 0.9) },
        }));
        setCustomFocus(st.cameraFocus || null);
      }
    }
  }, [searchParams]);

  const handleSelectStructure = (id) => {
    setSelectedId(id);
    if (id) {
      markExplored(id);
      if (window.innerWidth <= 1024) setRightOpen(true);
    } else {
      setCustomFocus(null);
    }
  };

  const handleSystemChange = (sysId) => {
    setActiveSystem(sysId);
    setCustomFocus(null);
    const nextParams = new URLSearchParams(searchParams);
    if (sysId === 'all') nextParams.delete('system');
    else nextParams.set('system', sysId);
    setSearchParams(nextParams, { replace: true });

    if (sysId !== 'all') {
      const sysDef = SYSTEM_BY_ID[sysId];
      if (sysDef) {
        setLayerState((prev) => {
          const next = { ...prev };
          sysDef.defaultLayers.forEach((lid) => {
            next[lid] = { ...next[lid], visible: true, opacity: Math.max(next[lid].opacity, 0.92) };
          });
          return next;
        });
        if (sysDef.cameraFocus) setCustomFocus(sysDef.cameraFocus);
      }
    } else {
      setLayerState(INITIAL_LAYERS);
      setCameraPreset('reset');
      setPresetTick((t) => t + 1);
    }
  };

  const handleCameraPreset = (presetId) => {
    setCustomFocus(null);
    setCameraPreset(presetId);
    setPresetTick((t) => t + 1);
  };

  const handleUploadGLB = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (glbUrl) URL.revokeObjectURL(glbUrl);
    const objectUrl = URL.createObjectURL(file);
    setGlbUrl(objectUrl);
    setGlbName(file.name);
    setGlbMeta(null);
    setGlbSelectedMesh(null);
    setSelectedId(null);
    showToast(`Loaded custom 3D model: ${file.name}`);
  };

  const clearCustomGLB = () => {
    if (glbUrl) URL.revokeObjectURL(glbUrl);
    setGlbUrl(null);
    setGlbName('');
    setGlbMeta(null);
    setGlbSelectedMesh(null);
    showToast('Switched back to built-in multi-mesh anatomy model');
  };

  const filteredStructures = useMemo(() => {
    return STRUCTURES.filter((s) => (activeSystem === 'all' ? true : s.system === activeSystem));
  }, [activeSystem]);

  const selectedStructure = selectedId ? STRUCTURE_BY_ID[selectedId] : null;
  const hoveredStructure = hoveredId ? STRUCTURE_BY_ID[hoveredId] : null;

  return (
    <div className="viewer-shell">
      {/* LEFT SIDEBAR: BODY SYSTEMS */}
      <aside className={`viewer-side ${leftOpen ? 'mobile-open' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="viewer-side-title">
            <Compass size={14} /> Body Systems
          </span>
          <button
            className="icon-btn topbar-menu-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => setLeftOpen(false)}
          >
            <X size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            className={`system-toggle-btn ${activeSystem === 'all' ? 'active' : ''}`}
            onClick={() => handleSystemChange('all')}
          >
            <span className="system-dot" style={{ color: '#22d3ee', background: '#22d3ee' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>All Body Systems</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Complete multi-layer body</div>
            </div>
          </button>

          {BODY_SYSTEMS.map((sys) => (
            <button
              key={sys.id}
              className={`system-toggle-btn ${activeSystem === sys.id ? 'active' : ''}`}
              onClick={() => handleSystemChange(sys.id)}
            >
              <span className="system-dot" style={{ color: sys.color, background: sys.color }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>{sys.name}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {STRUCTURES.filter((s) => s.system === sys.id).length} selectable meshes
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Quick Structure Chips */}
        <div style={{ marginTop: 4 }}>
          <div className="viewer-side-title" style={{ marginBottom: 8 }}>
            <MousePointerClick size={14} /> Quick Select
          </div>
          <div className="structure-chip-list">
            {filteredStructures.map((s) => (
              <button
                key={s.id}
                className={`structure-mini-chip ${selectedId === s.id ? 'active' : ''}`}
                onClick={() => {
                  handleSelectStructure(s.id);
                  setCustomFocus(s.cameraFocus || null);
                  setLayerState((prev) => ({
                    ...prev,
                    [s.layer]: { ...prev[s.layer], visible: true, opacity: Math.max(prev[s.layer].opacity, 0.9) },
                  }));
                }}
              >
                {s.name.split(' (')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Layer Shortcut & GLB Loader */}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
          <Link to="/layers" className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
            <Layers size={14} /> Open Layer Dissection
          </Link>
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            style={{ display: 'none' }}
            onChange={handleUploadGLB}
          />
          {glbUrl ? (
            <button className="btn btn-danger btn-sm" onClick={clearCustomGLB}>
              <X size={14} /> Unload {glbName.slice(0, 16)}
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" style={{ border: '1px dashed var(--border-glass)' }} onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} /> Load Custom .GLB/.GLTF
            </button>
          )}
        </div>
      </aside>

      {/* CENTER: FULL INTERACTIVE 3D VIEWPORT */}
      <section className="viewer-center">
        {/* Top Floating HUD */}
        <div className="viewer-hud-top">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="viewer-mobile-toggles">
              <button className="icon-btn" onClick={() => setLeftOpen(true)} title="Body Systems">
                <PanelLeft size={16} />
              </button>
            </div>
            <div className="viewer-pill-bar">
              {VIEWS.map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    className={`camera-btn ${!customFocus && cameraPreset === v.id ? 'active' : ''}`}
                    onClick={() => handleCameraPreset(v.id)}
                  >
                    {Icon && <Icon size={13} />}
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="viewer-pill-bar">
              <button
                className={`camera-btn ${showLabels ? 'active' : ''}`}
                onClick={() => setShowLabels((l) => !l)}
                title="Toggle 3D Labels"
              >
                <Tag size={13} /> Labels
              </button>
              <button
                className={`camera-btn ${autoRotate ? 'active' : ''}`}
                onClick={() => setAutoRotate((a) => !a)}
                title="Auto Rotate"
              >
                <RotateCw size={13} /> Spin
              </button>
              <button
                className={`camera-btn ${showGrid ? 'active' : ''}`}
                onClick={() => setShowGrid((g) => !g)}
                title="Toggle Reference Grid"
              >
                <Grid3X3 size={13} />
              </button>
            </div>
            <div className="viewer-mobile-toggles">
              <button className="icon-btn" onClick={() => setRightOpen(true)} title="Structure Details">
                <PanelRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* The 3D WebGL Canvas */}
        <AnatomyCanvas
          activeSystem={activeSystem}
          layerState={layerState}
          selectedId={selectedId}
          showLabels={showLabels}
          autoRotate={autoRotate}
          cameraPreset={cameraPreset}
          presetTick={presetTick}
          customFocus={customFocus}
          onSelect={handleSelectStructure}
          onHover={setHoveredId}
          glbUrl={glbUrl}
          onGLBMeshSelect={(meshName) => {
            setGlbSelectedMesh(meshName);
            if (window.innerWidth <= 1024) setRightOpen(true);
          }}
          onGLBMeta={setGlbMeta}
          showGrid={showGrid}
          highQuality={state.settings.highQuality3D}
        />

        {/* Bottom Floating HUD */}
        <div className="viewer-hud-bottom">
          <div className="viewer-hint">
            <span className="pulse-dot" />
            {glbUrl
              ? `Custom GLB: ${glbName} (${glbMeta ? `${glbMeta.meshCount} meshes` : 'loading...'})`
              : 'Procedural Multi-Mesh 3D Anatomy · Separate selectable structures'}
          </div>

          {hoveredStructure ? (
            <div className="viewer-hint" style={{ borderColor: 'var(--border-bright)', color: 'var(--cyan-300)' }}>
              <Eye size={13} /> {hoveredStructure.name} — Click to inspect
            </div>
          ) : (
            <div className="viewer-hint">Drag: Rotate · Scroll: Zoom · Right-Drag: Pan · Click: Select</div>
          )}
        </div>
      </section>

      {/* RIGHT SIDEBAR: STRUCTURE INSPECTOR */}
      <aside className={`viewer-side right ${rightOpen ? 'mobile-open' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="viewer-side-title">
            <Info size={14} /> Structure Details
          </span>
          <button
            className="icon-btn topbar-menu-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => setRightOpen(false)}
          >
            <X size={14} />
          </button>
        </div>

        {/* Custom GLB Inspection State */}
        {glbUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="notice-box amber">
              Custom GLB active: <strong>{glbName}</strong>.
              {glbMeta && !glbMeta.supportsIndividualSelection
                ? ' This file contains only 1 merged mesh, so individual structure selection is unavailable.'
                : ` Detected ${glbMeta?.meshCount || 0} separate meshes available for click highlighting.`}
            </div>
            {glbSelectedMesh ? (
              <div className="detail-kv">
                <label>Selected Mesh Name</label>
                <p className="mono">{glbSelectedMesh}</p>
              </div>
            ) : (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Click any mesh on your loaded GLB/GLTF model to highlight and inspect its node name.
              </p>
            )}
          </div>
        ) : selectedStructure ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className="badge">{selectedStructure.category}</span>
                <span className="badge blue" style={{ textTransform: 'capitalize' }}>
                  {selectedStructure.system}
                </span>
              </div>
              <h2 style={{ fontSize: '1.35rem', marginBottom: 3 }}>{selectedStructure.name}</h2>
              {selectedStructure.latinName && (
                <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                  {selectedStructure.latinName}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`btn btn-sm ${isBookmarked(selectedStructure.id) ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: 1 }}
                onClick={() => toggleBookmark(selectedStructure.id, selectedStructure.name)}
              >
                <Bookmark size={14} fill={isBookmarked(selectedStructure.id) ? 'currentColor' : 'none'} />
                {isBookmarked(selectedStructure.id) ? 'Saved' : 'Bookmark'}
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCustomFocus(selectedStructure.cameraFocus || null)}
                title="Focus camera on structure"
              >
                <Crosshair size={14} /> Focus
              </button>
            </div>

            <div className="detail-kv-list" style={{ margin: '4px 0' }}>
              <div className="detail-kv">
                <label>Anatomical Region</label>
                <p>{selectedStructure.region}</p>
              </div>
              <div className="detail-kv">
                <label>Layer</label>
                <p style={{ textTransform: 'capitalize' }}>{selectedStructure.layer.replace('-', ' ')}</p>
              </div>
              <div className="detail-kv">
                <label>Description</label>
                <p>{selectedStructure.description}</p>
              </div>
              <div className="detail-kv">
                <label>Main Function</label>
                <p>{selectedStructure.function}</p>
              </div>
              {selectedStructure.clinicalNote && (
                <div className="detail-kv" style={{ borderColor: 'rgba(34, 211, 238, 0.25)' }}>
                  <label>Clinical Pearl</label>
                  <p style={{ color: 'var(--text-secondary)' }}>{selectedStructure.clinicalNote}</p>
                </div>
              )}
            </div>

            <Link
              to={`/assistant?q=${encodeURIComponent(`Explain the anatomy and function of ${selectedStructure.name}`)}`}
              className="btn btn-primary btn-sm"
              style={{ width: '100%' }}
            >
              <Bot size={15} /> Ask AI About This Structure
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="empty-state" style={{ padding: '28px 12px' }}>
              <MousePointerClick size={32} />
              <h3 style={{ fontSize: '1rem', marginBottom: 6, color: 'var(--text-primary)' }}>
                Select a Structure
              </h3>
              <p style={{ fontSize: '0.84rem' }}>
                Click directly on any bone, muscle, organ, nerve, or vessel in the 3D viewport to inspect its anatomy and function.
              </p>
            </div>

            <div className="notice-box">
              <strong>Transparent Asset Note:</strong> Currently rendering ANATOMY 3D&apos;s built-in procedural model made of <strong>separate named Three.js meshes</strong>, so individual selection, highlighting, and layer controls work genuinely. Use &ldquo;Load Custom .GLB&rdquo; on the left to drop in licensed Z-Anatomy / BodyParts3D models anytime.
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
