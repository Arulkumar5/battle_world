import * as THREE from 'three';
import { AnatomyModel } from './AnatomyModel.js';
import { ANATOMY_SYSTEMS, normalizeSystemName } from '../../utils/anatomyMapping.js';

import muscularGlbUrl from '../../assets/models/muscular/muscular_system.glb?url';
import skeletalGlbUrl from '../../assets/models/skeletal/skeletal_system.glb?url';
import nervousGlbUrl from '../../assets/models/nervous/nervous_system.glb?url';
import circulatoryGlbUrl from '../../assets/models/circulatory/circulatory_system.glb?url';
import respiratoryGlbUrl from '../../assets/models/respiratory/respiratory_system.glb?url';
import digestiveGlbUrl from '../../assets/models/digestive/digestive_system.glb?url';

/**
 * Default placeholder GLB asset URLs organized strictly by anatomical system.
 * Replace these files (or pass custom URLs in constructor options) with licensed
 * human anatomy assets such as Z-Anatomy or BodyParts3D when ready.
 */
export const DEFAULT_SYSTEM_MODEL_URLS = {
  muscular: muscularGlbUrl,
  skeletal: skeletalGlbUrl,
  nervous: nervousGlbUrl,
  circulatory: circulatoryGlbUrl,
  respiratory: respiratoryGlbUrl,
  digestive: digestiveGlbUrl,
};

/**
 * SystemModelManager
 *
 * Manages loading, grouping, isolation, visibility, and cleanup for all six
 * anatomical systems without mixing unrelated structures across systems.
 */
export class SystemModelManager {
  /**
   * @param {THREE.Scene} scene - Parent Three.js scene.
   * @param {Object} [options]
   * @param {Object} [options.systemUrls] - Optional URL overrides per system key.
   * @param {Function} [options.onSystemLoaded] - Called with ({ system, meshes, meshNames }).
   * @param {Function} [options.onSystemError] - Called with ({ system, error }).
   */
  constructor(scene, options = {}) {
    this.scene = scene;
    this.systemUrls = {
      ...DEFAULT_SYSTEM_MODEL_URLS,
      ...(options.systemUrls || {}),
    };
    this.onSystemLoaded = options.onSystemLoaded ?? null;
    this.onSystemError = options.onSystemError ?? null;

    // Dedicated root group per system ensures unrelated anatomy never mixes
    /** @type {Map<string, THREE.Group>} */
    this.groups = new Map();
    /** @type {Map<string, AnatomyModel>} */
    this.models = new Map();
    /** @type {Map<string, 'idle'|'loading'|'loaded'|'error'>} */
    this.status = new Map();
    /** @type {Map<string, string|null>} */
    this.errors = new Map();

    for (const system of ANATOMY_SYSTEMS) {
      const group = new THREE.Group();
      group.name = `system:${system}`;
      group.userData = { system };
      this.scene.add(group);
      this.groups.set(system, group);
      this.status.set(system, 'idle');
      this.errors.set(system, null);
    }
  }

  _assertValidSystem(system) {
    const key = normalizeSystemName(system);
    if (!ANATOMY_SYSTEMS.includes(key)) {
      throw new Error(
        `Unknown anatomical system "${system}". Expected one of: ${ANATOMY_SYSTEMS.join(', ')}.`
      );
    }
    return key;
  }

  /**
   * Loads one anatomical system model (using default URL or custom override).
   */
  async loadSystem(system, options = {}) {
    const key = this._assertValidSystem(system);
    const url = options.url || this.systemUrls[key];
    const normalize = Boolean(options.normalize);

    // Unload existing model for this system cleanly before replacing
    this.unloadSystem(key);

    this.status.set(key, 'loading');
    this.errors.set(key, null);

    const model = new AnatomyModel({ system: key, normalize });
    this.models.set(key, model);

    try {
      const result = await model.load(url, {
        onProgress: (progress) => {
          if (options.onProgress) options.onProgress({ system: key, ...progress });
        },
      });

      const group = this.groups.get(key);
      if (group) {
        group.add(result.root);
      }

      this.status.set(key, 'loaded');
      if (this.onSystemLoaded) {
        this.onSystemLoaded({ system: key, ...result });
      }
      return { system: key, ...result };
    } catch (error) {
      this.models.delete(key);
      this.status.set(key, 'error');
      this.errors.set(key, error?.message || String(error));
      if (this.onSystemError) {
        this.onSystemError({ system: key, error });
      }
      throw error;
    }
  }

  /**
   * Loads all six anatomical systems independently.
   * Individual failures are reported without breaking the other systems.
   */
  async loadAllSystems(options = {}) {
    const systems = options.systems || ANATOMY_SYSTEMS;
    const results = await Promise.allSettled(
      systems.map((sys) =>
        this.loadSystem(sys, {
          url: options.systemUrls?.[sys],
          onProgress: options.onProgress,
        })
      )
    );

    const loaded = [];
    const failed = [];

    results.forEach((outcome, index) => {
      const sys = systems[index];
      if (outcome.status === 'fulfilled') {
        loaded.push(sys);
      } else {
        failed.push({ system: sys, error: outcome.reason });
      }
    });

    return { loaded, failed };
  }

  /**
   * Replaces a system's model (or loads into a chosen system slot) from a custom URL/Blob URL.
   */
  async loadCustomSystemModel(system, url, options = {}) {
    const key = this._assertValidSystem(system);
    return this.loadSystem(key, {
      url,
      normalize: options.normalize ?? true,
      onProgress: options.onProgress,
    });
  }

  unloadSystem(system) {
    const key = this._assertValidSystem(system);
    const existing = this.models.get(key);
    if (existing) {
      existing.dispose();
      this.models.delete(key);
    }
    const group = this.groups.get(key);
    if (group) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
    }
    this.status.set(key, 'idle');
    this.errors.set(key, null);
  }

  setSystemVisible(system, visible) {
    const key = this._assertValidSystem(system);
    const group = this.groups.get(key);
    if (group) {
      group.visible = Boolean(visible);
    }
  }

  isSystemVisible(system) {
    const key = this._assertValidSystem(system);
    return Boolean(this.groups.get(key)?.visible);
  }

  getSystemGroup(system) {
    const key = this._assertValidSystem(system);
    return this.groups.get(key) || null;
  }

  getSystemMeshes(system) {
    const key = this._assertValidSystem(system);
    return this.models.get(key)?.meshes || [];
  }

  getAllMeshes() {
    const all = [];
    for (const model of this.models.values()) {
      all.push(...model.meshes);
    }
    return all;
  }

  getStatusSummary() {
    return Object.fromEntries(
      ANATOMY_SYSTEMS.map((sys) => [
        sys,
        {
          status: this.status.get(sys),
          visible: Boolean(this.groups.get(sys)?.visible),
          meshCount: this.models.get(sys)?.meshes.length || 0,
          error: this.errors.get(sys),
        },
      ])
    );
  }

  dispose() {
    for (const system of ANATOMY_SYSTEMS) {
      this.unloadSystem(system);
      const group = this.groups.get(system);
      if (group && group.parent) {
        group.parent.remove(group);
      }
    }
    this.groups.clear();
    this.status.clear();
    this.errors.clear();
  }
}
