import * as THREE from 'three';
import { AnatomyControls } from './AnatomyControls.js';
import { StructureHighlighter } from './StructureHighlighter.js';
import { LayerController } from './LayerController.js';
import { SystemModelManager } from './SystemModelManager.js';
import { ANATOMY_SYSTEMS, toSelectionPayload } from '../../utils/anatomyMapping.js';

/**
 * AnatomyViewer
 *
 * Complete, reusable Three.js engine coordinator for the 3D Anatomy Developer module.
 * Responsibilities:
 *   - Scene, PerspectiveCamera, WebGLRenderer, studio lighting, resize handling
 *   - OrbitControls navigation (rotate, zoom, pan, camera presets, focus)
 *   - Loading & organizing all six anatomical system GLB/GLTF models
 *   - Raycaster-based mouse selection & hover detection (ignores orbit drags)
 *   - Safe material highlighting & restoration
 *   - Individual mesh, layer, system visibility & basic dissection controls
 *   - Clean selection callback emitting { structure_id, mesh_name, system }
 *   - Proper GPU resource disposal on unmount
 *
 * Hardcoded anatomical descriptions are intentionally excluded from this module.
 */
export class AnatomyViewer {
  /**
   * @param {HTMLElement} container - DOM element where the 3D canvas will mount.
   * @param {Object} [options]
   * @param {number} [options.backgroundColor=0x0b1220]
   * @param {boolean} [options.showGrid=true]
   * @param {boolean} [options.autoLoad=false] - Auto-load all six placeholder GLB systems.
   * @param {Object} [options.systemUrls] - Optional GLB URL overrides per system key.
   * @param {Function|null} [options.onSelectStructure=null] - Integration callback.
   * @param {Function|null} [options.onHoverStructure=null] - Hover callback.
   * @param {Function|null} [options.onSystemsChange=null] - Fired when system load/visibility changes.
   * @param {Function|null} [options.onError=null] - Fired on missing/invalid GLB or WebGL errors.
   */
  constructor(container, options = {}) {
    if (!container || !(container instanceof HTMLElement)) {
      throw new Error('AnatomyViewer requires a valid HTML container element.');
    }

    this.container = container;
    this.options = {
      backgroundColor: options.backgroundColor ?? 0x0b1220,
      showGrid: options.showGrid ?? true,
      autoLoad: options.autoLoad ?? false,
      systemUrls: options.systemUrls ?? {},
      onSelectStructure: options.onSelectStructure ?? null,
      onHoverStructure: options.onHoverStructure ?? null,
      onSystemsChange: options.onSystemsChange ?? null,
      onError: options.onError ?? null,
    };

    // Core Three.js instances
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.gridHelper = null;
    this.clock = new THREE.Clock();

    // Sub-modules
    this.controls = null;
    this.highlighter = null;
    this.layers = null;
    this.systems = null;

    // Raycaster & pointer state (distinguish click vs orbit drag)
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._pointerDownPos = null;
    this._clickThresholdPx = 5;

    // Lifecycle
    this.animationFrameId = null;
    this.resizeObserver = null;
    this.isDisposed = false;
    this.selectedPayload = null;

    // Bind handlers so removeEventListener receives identical references
    this._handleResize = this._handleResize.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerLeave = this._handlePointerLeave.bind(this);
    this._animate = this._animate.bind(this);

    this._init();

    if (this.options.autoLoad) {
      this.loadAllSystems().catch(() => {
        // Individual errors are surfaced via onError callback
      });
    }
  }

  _init() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    // 1. Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.options.backgroundColor);

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 100);

    // 3. Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 4. Lighting & reference floor
    this._setupLights();
    if (this.options.showGrid) {
      this.gridHelper = new THREE.GridHelper(4.5, 18, 0x1e3a5f, 0x132238);
      this.scene.add(this.gridHelper);
    }

    // 5. Sub-modules
    this.controls = new AnatomyControls(this.camera, this.renderer.domElement);
    this.highlighter = new StructureHighlighter();
    this.layers = new LayerController();
    this.systems = new SystemModelManager(this.scene, {
      systemUrls: this.options.systemUrls,
      onSystemLoaded: ({ system, meshes }) => {
        this.layers.registerMeshes(meshes);
        this._emitSystemsChange();
      },
      onSystemError: ({ system, error }) => {
        this._emitError(error, system);
        this._emitSystemsChange();
      },
    });

    // 6. Pointer events for Raycaster selection & hover
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this._handlePointerDown);
    dom.addEventListener('pointerup', this._handlePointerUp);
    dom.addEventListener('pointermove', this._handlePointerMove);
    dom.addEventListener('pointerleave', this._handlePointerLeave);

    // 7. Resize observation (handles both browser window & parent flex/grid container resize)
    window.addEventListener('resize', this._handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this._handleResize);
      this.resizeObserver.observe(this.container);
    }

    // 8. Start render loop
    this._animate();
  }

  _setupLights() {
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.55);
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.65);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3.5, 5, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-3.5, 3, -3.5);
    this.scene.add(rimLight);
  }

  // -------------------- Raycaster Mouse Picking --------------------

  _updatePointerNDC(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _getVisiblePickableMeshes() {
    return this.systems.getAllMeshes().filter((mesh) => {
      let node = mesh;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    });
  }

  _pickMesh(event) {
    if (!this.renderer || !this.camera || !this.systems) return null;
    this._updatePointerNDC(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const candidates = this._getVisiblePickableMeshes();
    if (candidates.length === 0) return null;

    const hits = this.raycaster.intersectObjects(candidates, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  _buildSelectionPayload(mesh) {
    if (!mesh) return null;
    const meta = mesh.userData?.anatomy;
    if (meta && meta.structure_id && meta.mesh_name && meta.system) {
      return {
        structure_id: meta.structure_id,
        mesh_name: meta.mesh_name,
        system: meta.system,
      };
    }
    return toSelectionPayload(mesh.name, meta?.system || 'unknown');
  }

  _handlePointerDown(event) {
    if (event.button !== 0) return; // left click only
    this._pointerDownPos = { x: event.clientX, y: event.clientY };
  }

  _handlePointerUp(event) {
    if (event.button !== 0 || !this._pointerDownPos) return;

    const dx = event.clientX - this._pointerDownPos.x;
    const dy = event.clientY - this._pointerDownPos.y;
    this._pointerDownPos = null;

    // Ignore drags meant for rotating the camera
    if (Math.hypot(dx, dy) > this._clickThresholdPx) return;

    const hitMesh = this._pickMesh(event);
    if (hitMesh) {
      this.selectMesh(hitMesh);
    } else {
      this.clearSelection();
    }
  }

  _handlePointerMove(event) {
    if (!this.renderer || this.isDisposed) return;
    const hitMesh = this._pickMesh(event);
    this.highlighter.hover(hitMesh);
    this.renderer.domElement.style.cursor = hitMesh ? 'pointer' : 'grab';

    if (this.options.onHoverStructure) {
      this.options.onHoverStructure(hitMesh ? this._buildSelectionPayload(hitMesh) : null);
    }
  }

  _handlePointerLeave() {
    this.highlighter.clearHover();
    if (this.renderer?.domElement) {
      this.renderer.domElement.style.cursor = 'auto';
    }
    if (this.options.onHoverStructure) {
      this.options.onHoverStructure(null);
    }
  }

  // -------------------- Selection API --------------------

  selectMesh(mesh) {
    if (!mesh) {
      this.clearSelection();
      return null;
    }

    this.highlighter.highlight(mesh);
    this.selectedPayload = this._buildSelectionPayload(mesh);

    if (this.options.onSelectStructure) {
      this.options.onSelectStructure(this.selectedPayload);
    }
    return this.selectedPayload;
  }

  selectStructure(idOrMeshName) {
    if (!idOrMeshName) {
      this.clearSelection();
      return null;
    }
    const target = String(idOrMeshName).trim().toLowerCase();
    const match = this.systems.getAllMeshes().find((mesh) => {
      const meta = mesh.userData?.anatomy || {};
      return (
        String(meta.structure_id || '').toLowerCase() === target ||
        String(meta.mesh_name || '').toLowerCase() === target ||
        String(mesh.name || '').toLowerCase() === target ||
        String(meta.canonical_id || '').toLowerCase() === target ||
        String(meta.frontend_id || '').toLowerCase() === target
      );
    });
    return match ? this.selectMesh(match) : null;
  }

  clearSelection() {
    this.highlighter.clearSelection();
    if (this.selectedPayload !== null) {
      this.selectedPayload = null;
      if (this.options.onSelectStructure) {
        this.options.onSelectStructure(null);
      }
    }
  }

  // -------------------- Model & System API --------------------

  async loadSystem(system, options = {}) {
    return this.systems.loadSystem(system, options);
  }

  async loadAllSystems(options = {}) {
    return this.systems.loadAllSystems(options);
  }

  async loadCustomModel(url, system = 'muscular', options = {}) {
    const oldMeshes = this.systems.getSystemMeshes(system);
    if (oldMeshes.length > 0) {
      if (oldMeshes.includes(this.highlighter.getSelectedMesh())) {
        this.clearSelection();
      }
      this.layers.unregisterMeshes(oldMeshes);
    }
    return this.systems.loadCustomSystemModel(system, url, options);
  }

  setSystemVisible(system, visible) {
    this.systems.setSystemVisible(system, visible);
    this.layers.setSystemVisible(system, visible);
    if (!visible) {
      const selected = this.highlighter.getSelectedMesh();
      if (selected && selected.userData?.anatomy?.system === system) {
        this.clearSelection();
      }
    }
    this._emitSystemsChange();
  }

  isolateSystem(system) {
    this.layers.isolateSystem(system);
    for (const sys of ANATOMY_SYSTEMS) {
      this.systems.setSystemVisible(sys, sys === system);
    }
    this._emitSystemsChange();
  }

  // -------------------- Layer & Dissection API --------------------

  hideMesh(idOrName) {
    const selected = this.highlighter.getSelectedMesh();
    this.layers.hideMesh(idOrName);
    if (selected && !selected.visible) {
      this.clearSelection();
    }
  }

  showMesh(idOrName) {
    this.layers.showMesh(idOrName);
  }

  toggleMesh(idOrName) {
    return this.layers.toggleMesh(idOrName);
  }

  isolateStructure(idOrName) {
    this.layers.isolateStructure(idOrName);
    const match = this.selectStructure(idOrName);
    const selectedMesh = this.highlighter.getSelectedMesh();
    if (selectedMesh) {
      this.controls.focusOnObject(selectedMesh);
    }
    return match;
  }

  setLayerVisible(layerName, visible) {
    this.layers.setLayerVisible(layerName, visible);
  }

  setLayerOpacity(layerName, opacity) {
    this.layers.setLayerOpacity(layerName, opacity);
  }

  soloLayer(layerName) {
    this.layers.soloLayer(layerName);
  }

  dissectNextLayer() {
    const hiddenLayer = this.layers.dissectNextLayer();
    const selected = this.highlighter.getSelectedMesh();
    if (selected && !selected.visible) {
      this.clearSelection();
    }
    return hiddenLayer;
  }

  restoreLastLayer() {
    return this.layers.restoreLastLayer();
  }

  resetVisibility() {
    for (const sys of ANATOMY_SYSTEMS) {
      this.systems.setSystemVisible(sys, true);
    }
    this.layers.resetAll();
    this._emitSystemsChange();
  }

  // -------------------- Camera API --------------------

  setCameraPreset(presetName, instant = false) {
    this.controls.setPreset(presetName, instant);
  }

  resetCamera(instant = false) {
    this.controls.reset(instant);
  }

  zoomIn() {
    this.controls.zoomIn();
  }

  zoomOut() {
    this.controls.zoomOut();
  }

  setAutoRotate(enabled) {
    this.controls.setAutoRotate(enabled);
  }

  // -------------------- Internal Events & Lifecycle --------------------

  _emitSystemsChange() {
    if (this.options.onSystemsChange && this.systems) {
      this.options.onSystemsChange(this.systems.getStatusSummary());
    }
  }

  _emitError(error, system = null) {
    if (this.options.onError) {
      this.options.onError({
        system,
        message: error?.message || String(error),
        error,
      });
    }
  }

  _handleResize() {
    if (this.isDisposed || !this.renderer || !this.camera) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  _animate() {
    if (this.isDisposed) return;
    this.animationFrameId = requestAnimationFrame(this._animate);

    const delta = Math.min(this.clock.getDelta(), 0.05);
    if (this.controls) {
      this.controls.update(delta);
    }
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.isDisposed = true;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    window.removeEventListener('resize', this._handleResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.renderer?.domElement) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this._handlePointerDown);
      dom.removeEventListener('pointerup', this._handlePointerUp);
      dom.removeEventListener('pointermove', this._handlePointerMove);
      dom.removeEventListener('pointerleave', this._handlePointerLeave);
    }

    if (this.highlighter) {
      this.highlighter.dispose();
      this.highlighter = null;
    }
    if (this.systems) {
      this.systems.dispose();
      this.systems = null;
    }
    if (this.layers) {
      this.layers.dispose();
      this.layers = null;
    }
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }

    if (this.gridHelper) {
      if (this.gridHelper.geometry) this.gridHelper.geometry.dispose();
      const mats = Array.isArray(this.gridHelper.material)
        ? this.gridHelper.material
        : [this.gridHelper.material];
      mats.forEach((m) => m?.dispose());
      this.gridHelper = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
  }
}
