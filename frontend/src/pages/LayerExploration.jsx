import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  Box,
  Eye,
  EyeOff,
  Info,
  Layers,
  RotateCcw,
} from 'lucide-react';
import AnatomyCanvas from '../components/three/AnatomyCanvas';
import { ANATOMICAL_LAYERS } from '../data/bodySystems';
import { STRUCTURE_BY_ID } from '../data/structures';
import { useLearning } from '../context/LearningContext';

const DEFAULT_LAYER_MAP = {
  skin: { visible: true, opacity: 0.48 },
  'superficial-muscles': { visible: true, opacity: 0.95 },
  'deep-muscles': { visible: true, opacity: 0.95 },
  bones: { visible: true, opacity: 1 },
  'internal-organs': { visible: true, opacity: 1 },
};

export default function LayerExploration() {
  const { markExplored, state } = useLearning();
  const [layerState, setLayerState] = useState(DEFAULT_LAYER_MAP);
  const [selectedId, setSelectedId] = useState('heart');
  const [cameraPreset, setCameraPreset] = useState('front');
  const [presetTick, setPresetTick] = useState(0);

  const toggleLayer = (layerId) => {
    setLayerState((prev) => ({
      ...prev,
      [layerId]: { ...prev[layerId], visible: !prev[layerId].visible },
    }));
  };

  const setOpacity = (layerId, opacity) => {
    setLayerState((prev) => ({
      ...prev,
      [layerId]: { ...prev[layerId], opacity, visible: opacity > 0.02 },
    }));
  };

  // Peel away the outermost currently visible layer to reveal deeper anatomy
  const revealDeeperLayer = () => {
    const peelOrder = ['skin', 'superficial-muscles', 'deep-muscles', 'bones'];
    const nextToHide = peelOrder.find((id) => layerState[id].visible);
    if (nextToHide) {
      setLayerState((prev) => ({
        ...prev,
        [nextToHide]: { ...prev[nextToHide], visible: false },
      }));
    }
  };

  const resetAllLayers = () => {
    setLayerState(DEFAULT_LAYER_MAP);
    setCameraPreset('front');
    setPresetTick((t) => t + 1);
  };

  const soloLayer = (layerId) => {
    setLayerState((prev) => {
      const next = {};
      Object.keys(prev).forEach((k) => {
        next[k] = { ...prev[k], visible: k === layerId, opacity: k === layerId ? (k === 'skin' ? 0.65 : 1) : prev[k].opacity };
      });
      return next;
    });
  };

  const selected = selectedId ? STRUCTURE_BY_ID[selectedId] : null;
  const visibleCount = Object.values(layerState).filter((l) => l.visible).length;

  return (
    <div className="viewer-shell layer-mode">
      {/* LEFT PANEL: LAYER STACK CONTROLS */}
      <aside className="viewer-side">
        <div className="viewer-side-title">
          <Layers size={14} /> Anatomical Layers ({visibleCount}/5)
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Toggle visibility or adjust transparency for each real 3D mesh group — from outer skin down to internal organs.
        </p>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-primary btn-sm"
            style={{ flex: 1 }}
            onClick={revealDeeperLayer}
            disabled={
              !layerState.skin.visible &&
              !layerState['superficial-muscles'].visible &&
              !layerState['deep-muscles'].visible &&
              !layerState.bones.visible
            }
          >
            <ArrowDown size={14} /> Reveal Deeper
          </button>
          <button className="btn btn-secondary btn-sm" onClick={resetAllLayers} title="Reset all layers">
            <RotateCcw size={14} /> Reset
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {ANATOMICAL_LAYERS.map((layer) => {
            const conf = layerState[layer.id];
            return (
              <div key={layer.id} className={`layer-card ${conf.visible ? 'visible' : 'hidden-layer'}`}>
                <div className="layer-card-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="system-dot"
                      style={{ color: layer.color, background: layer.color }}
                    />
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                        {layer.depth}. {layer.name}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="camera-btn"
                      style={{ padding: '4px 7px', fontSize: '0.7rem' }}
                      onClick={() => soloLayer(layer.id)}
                      title="Isolate this layer"
                    >
                      Solo
                    </button>
                    <button
                      className={`icon-btn ${conf.visible ? 'active' : ''}`}
                      style={{ width: 28, height: 28 }}
                      onClick={() => toggleLayer(layer.id)}
                      aria-label={conf.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                    >
                      {conf.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  {layer.description}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={conf.visible ? conf.opacity : 0}
                    onChange={(e) => setOpacity(layer.id, parseFloat(e.target.value))}
                    className="opacity-slider"
                    aria-label={`${layer.name} opacity`}
                  />
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--cyan-300)', minWidth: 34, textAlign: 'right' }}>
                    {conf.visible ? `${Math.round(conf.opacity * 100)}%` : '0%'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* CENTER 3D DISSECTION VIEWPORT */}
      <section className="viewer-center">
        <div className="viewer-hud-top">
          <div className="viewer-pill-bar">
            {['front', 'back', 'left', 'right', 'reset'].map((view) => (
              <button
                key={view}
                className={`camera-btn ${cameraPreset === view ? 'active' : ''}`}
                style={{ textTransform: 'capitalize' }}
                onClick={() => {
                  setCameraPreset(view);
                  setPresetTick((t) => t + 1);
                }}
              >
                {view}
              </button>
            ))}
          </div>
          <span className="badge" style={{ background: 'rgba(4,10,24,0.82)' }}>
            Live 5-Layer Mesh Control
          </span>
        </div>

        <AnatomyCanvas
          activeSystem="all"
          layerState={layerState}
          selectedId={selectedId}
          cameraPreset={cameraPreset}
          presetTick={presetTick}
          onSelect={(id) => {
            setSelectedId(id);
            if (id) markExplored(id);
          }}
          showGrid={state.settings.showGrid}
          highQuality={state.settings.highQuality3D}
        />

        <div className="viewer-hud-bottom">
          <div className="viewer-hint">
            <span className="pulse-dot green" /> Connected to 5 real scene layer groups
          </div>
          <div className="viewer-hint">Tip: Click &ldquo;Reveal Deeper&rdquo; repeatedly to dissect</div>
        </div>
      </section>

      {/* RIGHT PANEL: DEPTH SUMMARY & SELECTED STRUCTURE */}
      <aside className="viewer-side right">
        <div className="viewer-side-title">
          <Info size={14} /> Dissection Readout
        </div>

        <div className="notice-box">
          <strong>Layer Status:</strong> Active procedural 3D model organizes meshes across all 5 layers so peeling works live. If an external single-mesh GLB is loaded inside the main viewer, layer dissection gracefully switches to demo notice mode.
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Active Depth Stack
          </span>
          {ANATOMICAL_LAYERS.map((l) => (
            <div key={l.id} className="list-row" style={{ padding: '8px 11px' }}>
              <span style={{ fontSize: '0.8rem' }}>{l.name.split(' (')[0]}</span>
              <span className={`badge ${layerState[l.id].visible ? 'success' : 'muted'}`}>
                {layerState[l.id].visible ? 'Visible' : 'Hidden'}
              </span>
            </div>
          ))}
        </div>

        {selected && (
          <div style={{ marginTop: 6 }}>
            <span className="badge" style={{ marginBottom: 6 }}>{selected.category}</span>
            <h3 style={{ fontSize: '1.12rem', marginBottom: 6 }}>{selected.name}</h3>
            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
              {selected.description}
            </p>
            <div className="detail-kv" style={{ marginBottom: 12 }}>
              <label>Main Function</label>
              <p>{selected.function}</p>
            </div>
            <Link to={`/viewer?system=${selected.system}&structure=${selected.id}`} className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
              <Box size={14} /> Open in Full Viewer
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
