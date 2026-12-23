import { useCallback, useEffect, useRef, useState } from 'react';
import { AnatomyViewer } from '../components/anatomy/AnatomyViewer.js';
import { ANATOMY_SYSTEMS } from '../utils/anatomyMapping.js';

/**
 * useAnatomyModel
 *
 * Reusable React hook that mounts and manages an AnatomyViewer instance.
 * Keeps all Three.js lifecycle logic cleanly inside the 3D Anatomy module so
 * parent pages only consume state and call high-level actions.
 *
 * Integration Contract:
 *   onSelectStructure receives:
 *   {
 *     structure_id: "MUS001",
 *     mesh_name: "BicepsBrachii",
 *     system: "muscular"
 *   }
 *   or null when selection is cleared.
 */
export function useAnatomyModel(options = {}) {
  const {
    autoLoad = true,
    backgroundColor = 0x0b1220,
    showGrid = true,
    systemUrls,
    onSelectStructure,
    onHoverStructure,
    onError,
  } = options;

  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const callbacksRef = useRef({ onSelectStructure, onHoverStructure, onError });
  callbacksRef.current = { onSelectStructure, onHoverStructure, onError };

  const [selectedStructure, setSelectedStructure] = useState(null);
  const [hoveredStructure, setHoveredStructure] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [systemStatus, setSystemStatus] = useState({});
  const [visibleSystems, setVisibleSystems] = useState(() =>
    Object.fromEntries(ANATOMY_SYSTEMS.map((s) => [s, true]))
  );
  const [dissectedLayers, setDissectedLayers] = useState([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const viewer = new AnatomyViewer(container, {
      backgroundColor,
      showGrid,
      autoLoad: false,
      systemUrls,
      onSelectStructure: (payload) => {
        setSelectedStructure(payload);
        callbacksRef.current.onSelectStructure?.(payload);
      },
      onHoverStructure: (payload) => {
        setHoveredStructure(payload);
        callbacksRef.current.onHoverStructure?.(payload);
      },
      onSystemsChange: (summary) => {
        setSystemStatus(summary);
        setVisibleSystems(
          Object.fromEntries(
            Object.entries(summary).map(([sys, info]) => [sys, Boolean(info.visible)])
          )
        );
      },
      onError: (err) => {
        setError(err.message || String(err));
        callbacksRef.current.onError?.(err);
      },
    });

    viewerRef.current = viewer;

    if (autoLoad) {
      setLoading(true);
      setError(null);
      viewer
        .loadAllSystems()
        .catch(() => {})
        .finally(() => setLoading(false));
    }

    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [autoLoad, backgroundColor, showGrid]);

  const loadSystem = useCallback(async (system, opts) => {
    if (!viewerRef.current) return null;
    setLoading(true);
    setError(null);
    try {
      return await viewerRef.current.loadSystem(system, opts);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAllSystems = useCallback(async (opts) => {
    if (!viewerRef.current) return null;
    setLoading(true);
    setError(null);
    try {
      return await viewerRef.current.loadAllSystems(opts);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCustomModel = useCallback(async (url, system = 'muscular', opts) => {
    if (!viewerRef.current) return null;
    setLoading(true);
    setError(null);
    try {
      return await viewerRef.current.loadCustomModel(url, system, opts);
    } finally {
      setLoading(false);
    }
  }, []);

  const setSystemVisible = useCallback((system, visible) => {
    viewerRef.current?.setSystemVisible(system, visible);
  }, []);

  const toggleSystem = useCallback((system) => {
    const next = !viewerRef.current?.systems?.isSystemVisible(system);
    viewerRef.current?.setSystemVisible(system, next);
    return next;
  }, []);

  const isolateSystem = useCallback((system) => {
    viewerRef.current?.isolateSystem(system);
  }, []);

  const hideMesh = useCallback((idOrName) => {
    viewerRef.current?.hideMesh(idOrName);
  }, []);

  const showMesh = useCallback((idOrName) => {
    viewerRef.current?.showMesh(idOrName);
  }, []);

  const isolateStructure = useCallback((idOrName) => {
    return viewerRef.current?.isolateStructure(idOrName) ?? null;
  }, []);

  const setLayerVisible = useCallback((layerName, visible) => {
    viewerRef.current?.setLayerVisible(layerName, visible);
  }, []);

  const setLayerOpacity = useCallback((layerName, opacity) => {
    viewerRef.current?.setLayerOpacity(layerName, opacity);
  }, []);

  const soloLayer = useCallback((layerName) => {
    viewerRef.current?.soloLayer(layerName);
  }, []);

  const dissectNextLayer = useCallback(() => {
    const peeled = viewerRef.current?.dissectNextLayer() ?? null;
    if (viewerRef.current?.layers) {
      setDissectedLayers([...viewerRef.current.layers.dissectedLayers]);
    }
    return peeled;
  }, []);

  const restoreLastLayer = useCallback(() => {
    const restored = viewerRef.current?.restoreLastLayer() ?? null;
    if (viewerRef.current?.layers) {
      setDissectedLayers([...viewerRef.current.layers.dissectedLayers]);
    }
    return restored;
  }, []);

  const resetVisibility = useCallback(() => {
    viewerRef.current?.resetVisibility();
    setDissectedLayers([]);
  }, []);

  const clearSelection = useCallback(() => {
    viewerRef.current?.clearSelection();
  }, []);

  const setCameraPreset = useCallback((presetName, instant = false) => {
    viewerRef.current?.setCameraPreset(presetName, instant);
  }, []);

  const resetCamera = useCallback((instant = false) => {
    viewerRef.current?.resetCamera(instant);
  }, []);

  const zoomIn = useCallback(() => viewerRef.current?.zoomIn(), []);
  const zoomOut = useCallback(() => viewerRef.current?.zoomOut(), []);

  return {
    containerRef,
    viewerRef,
    selectedStructure,
    hoveredStructure,
    loading,
    error,
    systemStatus,
    visibleSystems,
    dissectedLayers,
    loadSystem,
    loadAllSystems,
    loadCustomModel,
    setSystemVisible,
    toggleSystem,
    isolateSystem,
    hideMesh,
    showMesh,
    isolateStructure,
    setLayerVisible,
    setLayerOpacity,
    soloLayer,
    dissectNextLayer,
    restoreLastLayer,
    resetVisibility,
    clearSelection,
    setCameraPreset,
    resetCamera,
    zoomIn,
    zoomOut,
  };
}
