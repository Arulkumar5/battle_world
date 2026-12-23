import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { normalizeSystemName, resolveFullStructureMeta } from '../../utils/anatomyMapping.js';

/**
 * AnatomyModel
 *
 * Wraps Three.js GLTFLoader to load a single .glb/.gltf anatomy model,
 * validate its contents, assign anatomical mesh metadata (structure_id, mesh_name,
 * system, layer), clone materials safely, and cleanly dispose GPU resources.
 */
export class AnatomyModel {
  /**
   * @param {Object} [options]
   * @param {string} [options.system='unknown'] - System key (muscular, skeletal, etc.).
   * @param {boolean} [options.normalize=false] - Auto-center & scale standalone custom models.
   * @param {number} [options.targetSize=1.8] - Desired max dimension when normalize=true.
   */
  constructor(options = {}) {
    this.system = normalizeSystemName(options.system || 'unknown');
    this.normalize = Boolean(options.normalize);
    this.targetSize = options.targetSize ?? 1.8;

    this.loader = new GLTFLoader();
    this.root = null;
    this.meshes = [];
    this.meshMap = new Map();
    this.url = null;
    this.isDisposed = false;
  }

  /**
   * Validates that the provided URL or file path looks usable before attempting network load.
   */
  _validateUrl(url) {
    if (!url || typeof url !== 'string' || !url.trim()) {
      throw new Error('Model URL is empty or invalid.');
    }

    const isBlobOrData = url.startsWith('blob:') || url.startsWith('data:');
    if (!isBlobOrData) {
      const cleanPath = url.split('?')[0].split('#')[0].toLowerCase();
      if (!cleanPath.endsWith('.glb') && !cleanPath.endsWith('.gltf')) {
        throw new Error(`Unsupported 3D model format for "${url}". Expected .glb or .gltf.`);
      }
    }
  }

  /**
   * Loads a GLB/GLTF model and registers all selectable anatomical meshes.
   *
   * @param {string} url - Path, Vite asset URL, or Object URL to a .glb/.gltf file.
   * @param {Object} [callbacks]
   * @param {Function} [callbacks.onProgress] - Receives { loaded, total, percent }.
   * @returns {Promise<{ root: THREE.Group, meshes: THREE.Mesh[], meshNames: string[] }>}
   */
  async load(url, callbacks = {}) {
    this._validateUrl(url);
    this.dispose();
    this.isDisposed = false;
    this.url = url;

    const gltf = await new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (loaded) => resolve(loaded),
        (xhr) => {
          if (callbacks.onProgress) {
            const percent = xhr.total ? Math.round((xhr.loaded / xhr.total) * 100) : null;
            callbacks.onProgress({ loaded: xhr.loaded, total: xhr.total, percent });
          }
        },
        (err) => {
          const message = err?.message || `Failed to load 3D model from "${url}".`;
          reject(new Error(message));
        }
      );
    });

    if (this.isDisposed) {
      this._disposeObject(gltf.scene);
      throw new Error('Model loading was cancelled because the model was disposed.');
    }

    const root = gltf.scene;
    if (!root) {
      throw new Error(`Invalid GLTF/GLB asset "${url}": missing scene data.`);
    }

    const meshes = [];
    const seenNames = new Map();

    root.traverse((child) => {
      if (!child.isMesh) return;

      // Ensure every mesh has a unique, readable name
      let rawName = (child.name || child.parent?.name || `AnatomyMesh_${meshes.length + 1}`).trim();
      const count = seenNames.get(rawName) || 0;
      seenNames.set(rawName, count + 1);
      if (count > 0 && !child.name) {
        rawName = `${rawName}_${count + 1}`;
      }
      child.name = rawName;

      // Clone material(s) safely (supports both single Material and Material[])
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => (m ? m.clone() : m));
      } else if (child.material) {
        child.material = child.material.clone();
      }

      child.castShadow = true;
      child.receiveShadow = true;

      // Attach reusable anatomical identification metadata (NO descriptions)
      const meta = resolveFullStructureMeta(rawName, this.system);
      child.userData = {
        ...child.userData,
        anatomy: {
          structure_id: meta.structure_id,
          mesh_name: rawName,
          system: this.system !== 'unknown' ? this.system : meta.system,
          layer: meta.layer,
          canonical_id: meta.canonical_id,
          frontend_id: meta.frontend_id,
        },
      };

      meshes.push(child);
      this.meshMap.set(rawName, child);
    });

    if (meshes.length === 0) {
      this._disposeObject(root);
      throw new Error(`3D model "${url}" contains no meshes.`);
    }

    if (this.normalize) {
      this._normalizeTransform(root);
    }

    this.root = root;
    this.meshes = meshes;

    return {
      root: this.root,
      meshes: this.meshes,
      meshNames: this.meshes.map((m) => m.name),
    };
  }

  /**
   * Scales and centers a standalone custom model so it fits cleanly inside the viewport.
   */
  _normalizeTransform(object) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = this.targetSize / maxDim;

    object.scale.setScalar(scale);
    object.position.set(
      -center.x * scale,
      -box.min.y * scale, // rest feet cleanly on ground plane y = 0
      -center.z * scale
    );
  }

  getMeshByName(name) {
    return this.meshMap.get(name) || null;
  }

  _disposeObject(object) {
    if (!object) return;
    object.traverse((child) => {
      if (child.isMesh) {
        if (child.geometry) child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of materials) {
          if (!mat) continue;
          // Dispose textures owned by this material if present
          for (const key of Object.keys(mat)) {
            const value = mat[key];
            if (value && value.isTexture) {
              value.dispose();
            }
          }
          mat.dispose();
        }
      }
    });
  }

  dispose() {
    this.isDisposed = true;
    if (this.root) {
      if (this.root.parent) {
        this.root.parent.remove(this.root);
      }
      this._disposeObject(this.root);
      this.root = null;
    }
    this.meshes = [];
    this.meshMap.clear();
  }
}
