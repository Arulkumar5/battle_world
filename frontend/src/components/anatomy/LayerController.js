import { ANATOMY_LAYERS, ANATOMY_SYSTEMS, normalizeSystemName } from '../../utils/anatomyMapping.js';

/**
 * LayerController
 *
 * Controls visibility and transparency of:
 *   - Individual anatomical meshes (hide / reveal / toggle)
 *   - Groups / anatomical layers (skin, superficial-muscles, deep-muscles, bones, internal-organs)
 *   - Entire anatomical systems (muscular, skeletal, nervous, circulatory, respiratory, digestive)
 *   - Isolation mode (focus on one structure, layer, or system)
 *   - Basic 3D dissection mode (step-by-step outer-to-inner peeling + undo + reset)
 */
export class LayerController {
  /**
   * @param {Object} [options]
   * @param {string[]} [options.dissectionOrder] - Outermost-to-innermost layer peeling sequence.
   */
  constructor(options = {}) {
    this.dissectionOrder = options.dissectionOrder ?? [
      'skin',
      'superficial-muscles',
      'deep-muscles',
      'bones',
      'internal-organs',
    ];

    /** @type {Set<import('three').Mesh>} */
    this.meshes = new Set();

    /** @type {Map<string, boolean>} */
    this.systemVisibility = new Map(ANATOMY_SYSTEMS.map((sys) => [sys, true]));

    /** @type {Map<string, { visible: boolean, opacity: number }>} */
    this.layerStates = new Map(
      ANATOMY_LAYERS.map((layer) => [layer, { visible: true, opacity: 1 }])
    );

    /** @type {Set<string>} Individual mesh names or structure IDs explicitly hidden */
    this.hiddenIdentifiers = new Set();

    /** @type {string|null} If set, only this structure_id or mesh_name stays visible */
    this.isolatedIdentifier = null;

    /** Tracks peeled layers in LIFO order for undoDissect() */
    this.dissectedLayers = [];

    /** Stores each material's original opacity/transparent/depthWrite */
    this._materialDefaults = new WeakMap();
  }

  /**
   * Registers a single mesh or array of meshes under visibility control.
   */
  registerMeshes(meshes) {
    const list = Array.isArray(meshes) ? meshes : [meshes];
    for (const mesh of list) {
      if (!mesh || !mesh.isMesh) continue;
      this.meshes.add(mesh);
      this._captureMaterialDefaults(mesh);
      this._applyToMesh(mesh);
    }
  }

  /**
   * Unregisters meshes (for example when a system model is unloaded).
   */
  unregisterMeshes(meshes) {
    const list = Array.isArray(meshes) ? meshes : [meshes];
    for (const mesh of list) {
      this.meshes.delete(mesh);
    }
  }

  _getMaterials(mesh) {
    if (!mesh || !mesh.material) return [];
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  }

  _captureMaterialDefaults(mesh) {
    for (const mat of this._getMaterials(mesh)) {
      if (!this._materialDefaults.has(mat)) {
        this._materialDefaults.set(mat, {
          opacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
          transparent: Boolean(mat.transparent),
          depthWrite: mat.depthWrite !== undefined ? mat.depthWrite : true,
        });
      }
    }
  }

  _getMeta(mesh) {
    const meta = mesh.userData?.anatomy || {};
    return {
      structure_id: meta.structure_id || mesh.name,
      mesh_name: meta.mesh_name || mesh.name,
      system: normalizeSystemName(meta.system || 'unknown'),
      layer: meta.layer || 'internal-organs',
    };
  }

  _matchesIdentifier(mesh, identifier) {
    if (!identifier) return false;
    const meta = this._getMeta(mesh);
    const target = String(identifier).trim().toLowerCase();
    return (
      String(meta.structure_id).toLowerCase() === target ||
      String(meta.mesh_name).toLowerCase() === target ||
      String(mesh.name).toLowerCase() === target
    );
  }

  _applyToMesh(mesh) {
    const meta = this._getMeta(mesh);

    const systemVisible = this.systemVisibility.has(meta.system)
      ? this.systemVisibility.get(meta.system)
      : true;
    const layerState = this.layerStates.get(meta.layer) || { visible: true, opacity: 1 };

    const isExplicitlyHidden =
      this.hiddenIdentifiers.has(meta.structure_id.toLowerCase()) ||
      this.hiddenIdentifiers.has(meta.mesh_name.toLowerCase()) ||
      this.hiddenIdentifiers.has(mesh.name.toLowerCase());

    const isIsolatedMatch =
      !this.isolatedIdentifier || this._matchesIdentifier(mesh, this.isolatedIdentifier);

    const visible =
      systemVisible &&
      layerState.visible &&
      !isExplicitlyHidden &&
      isIsolatedMatch &&
      layerState.opacity > 0.01;

    mesh.visible = visible;

    // Apply layer opacity while respecting original material transparency
    for (const mat of this._getMaterials(mesh)) {
      const defaults = this._materialDefaults.get(mat);
      if (!defaults) continue;

      const finalOpacity = defaults.opacity * layerState.opacity;
      mat.opacity = finalOpacity;
      mat.transparent = defaults.transparent || finalOpacity < 0.99;
      mat.depthWrite = finalOpacity > 0.65 ? defaults.depthWrite : false;
      mat.needsUpdate = true;
    }
  }

  applyAll() {
    for (const mesh of this.meshes) {
      this._applyToMesh(mesh);
    }
  }

  // -------------------- Individual Mesh Controls --------------------

  hideMesh(identifier) {
    if (!identifier) return;
    this.hiddenIdentifiers.add(String(identifier).trim().toLowerCase());
    this.applyAll();
  }

  showMesh(identifier) {
    if (!identifier) return;
    const key = String(identifier).trim().toLowerCase();
    this.hiddenIdentifiers.delete(key);

    // Also remove any matching alias (structure_id vs mesh_name)
    for (const mesh of this.meshes) {
      if (this._matchesIdentifier(mesh, identifier)) {
        const meta = this._getMeta(mesh);
        this.hiddenIdentifiers.delete(meta.structure_id.toLowerCase());
        this.hiddenIdentifiers.delete(meta.mesh_name.toLowerCase());
        this.hiddenIdentifiers.delete(mesh.name.toLowerCase());
      }
    }
    this.applyAll();
  }

  toggleMesh(identifier) {
    if (this.isMeshVisible(identifier)) {
      this.hideMesh(identifier);
      return false;
    }
    this.showMesh(identifier);
    return true;
  }

  isMeshVisible(identifier) {
    for (const mesh of this.meshes) {
      if (this._matchesIdentifier(mesh, identifier)) {
        return mesh.visible;
      }
    }
    return false;
  }

  isolateStructure(identifier) {
    this.isolatedIdentifier = identifier ? String(identifier).trim() : null;
    if (this.isolatedIdentifier) {
      // Ensure isolated structure itself isn't blocked by hidden list/system/layer
      for (const mesh of this.meshes) {
        if (this._matchesIdentifier(mesh, this.isolatedIdentifier)) {
          const meta = this._getMeta(mesh);
          this.hiddenIdentifiers.delete(meta.structure_id.toLowerCase());
          this.hiddenIdentifiers.delete(meta.mesh_name.toLowerCase());
          this.hiddenIdentifiers.delete(mesh.name.toLowerCase());
          this.systemVisibility.set(meta.system, true);
          this.layerStates.set(meta.layer, {
            visible: true,
            opacity: Math.max(this.layerStates.get(meta.layer)?.opacity ?? 1, 1),
          });
        }
      }
    }
    this.applyAll();
  }

  clearIsolation() {
    this.isolatedIdentifier = null;
    this.applyAll();
  }

  // -------------------- Layer Group Controls --------------------

  setLayerVisible(layerName, visible) {
    const prev = this.layerStates.get(layerName) || { visible: true, opacity: 1 };
    this.layerStates.set(layerName, { ...prev, visible: Boolean(visible) });
    this.applyAll();
  }

  setLayerOpacity(layerName, opacity) {
    const clamped = Math.max(0, Math.min(1, Number(opacity)));
    const prev = this.layerStates.get(layerName) || { visible: true, opacity: 1 };
    this.layerStates.set(layerName, {
      ...prev,
      opacity: clamped,
      visible: clamped > 0.01 ? prev.visible || true : false,
    });
    this.applyAll();
  }

  soloLayer(layerName) {
    for (const layer of ANATOMY_LAYERS) {
      const prev = this.layerStates.get(layer) || { visible: true, opacity: 1 };
      this.layerStates.set(layer, {
        ...prev,
        visible: layer === layerName,
        opacity: layer === layerName ? 1 : prev.opacity,
      });
    }
    this.applyAll();
  }

  // -------------------- System Controls --------------------

  setSystemVisible(system, visible) {
    const key = normalizeSystemName(system);
    this.systemVisibility.set(key, Boolean(visible));
    this.applyAll();
  }

  isSystemVisible(system) {
    const key = normalizeSystemName(system);
    return this.systemVisibility.has(key) ? this.systemVisibility.get(key) : true;
  }

  isolateSystem(system) {
    const target = normalizeSystemName(system);
    for (const sys of ANATOMY_SYSTEMS) {
      this.systemVisibility.set(sys, sys === target);
    }
    this.isolatedIdentifier = null;
    this.applyAll();
  }

  // -------------------- Basic 3D Dissection Mode --------------------

  /**
   * Peels away the outermost currently visible layer that contains registered meshes.
   * Returns the name of the layer that was hidden, or null if no outer layer remains.
   */
  dissectNextLayer() {
    for (const layerName of this.dissectionOrder) {
      const hasMeshInLayer = Array.from(this.meshes).some(
        (m) => this._getMeta(m).layer === layerName && this.isSystemVisible(this._getMeta(m).system)
      );
      if (!hasMeshInLayer) continue;

      const state = this.layerStates.get(layerName);
      if (state && state.visible) {
        this.setLayerVisible(layerName, false);
        this.dissectedLayers.push(layerName);
        return layerName;
      }
    }
    return null;
  }

  /**
   * Restores the most recently peeled layer.
   */
  restoreLastLayer() {
    const layerName = this.dissectedLayers.pop();
    if (!layerName) return null;
    this.setLayerVisible(layerName, true);
    return layerName;
  }

  /**
   * Restores all systems, layers, opacities, hidden meshes, and clears isolation.
   */
  resetAll() {
    this.hiddenIdentifiers.clear();
    this.isolatedIdentifier = null;
    this.dissectedLayers = [];

    for (const sys of ANATOMY_SYSTEMS) {
      this.systemVisibility.set(sys, true);
    }
    for (const layer of ANATOMY_LAYERS) {
      this.layerStates.set(layer, { visible: true, opacity: 1 });
    }
    this.applyAll();
  }

  getStateSnapshot() {
    return {
      visibleSystems: Object.fromEntries(this.systemVisibility),
      layers: Object.fromEntries(this.layerStates),
      hiddenMeshes: Array.from(this.hiddenIdentifiers),
      isolated: this.isolatedIdentifier,
      dissectedLayers: [...this.dissectedLayers],
    };
  }

  dispose() {
    this.meshes.clear();
    this.hiddenIdentifiers.clear();
    this.dissectedLayers = [];
  }
}
