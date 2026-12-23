import * as THREE from 'three';

/**
 * StructureHighlighter
 *
 * Safely highlights selected and hovered 3D meshes while preserving and restoring
 * every mesh's original material properties (color, emissive, emissiveIntensity).
 * Handles both single-material meshes and multi-material arrays cleanly.
 */
export class StructureHighlighter {
  /**
   * @param {Object} [options]
   * @param {string|number} [options.highlightColor=0x22d3ee]
   * @param {number} [options.highlightIntensity=0.55]
   * @param {string|number} [options.hoverColor=0x38bdf8]
   * @param {number} [options.hoverIntensity=0.25]
   */
  constructor(options = {}) {
    this.highlightColor = new THREE.Color(options.highlightColor ?? 0x22d3ee);
    this.highlightIntensity = options.highlightIntensity ?? 0.55;
    this.hoverColor = new THREE.Color(options.hoverColor ?? 0x38bdf8);
    this.hoverIntensity = options.hoverIntensity ?? 0.25;

    this.selectedMesh = null;
    this.hoveredMesh = null;

    // Stores original appearance per Material instance so restoration is exact
    this._originals = new WeakMap();
    // Tracks cloned materials so dispose() can free GPU memory cleanly
    this._clonedMaterials = new Set();
  }

  /**
   * Returns all material instances attached to a mesh (normalizing single vs array).
   */
  _getMaterials(mesh) {
    if (!mesh || !mesh.material) return [];
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  }

  /**
   * Ensures this mesh owns private material clones before editing its appearance.
   */
  _ensureSnapshot(mesh) {
    if (!mesh || !mesh.material) return;

    const cloneIfNeeded = (mat) => {
      if (!mat) return mat;
      if (!mat.userData.__anatomyCloned) {
        const cloned = mat.clone();
        cloned.userData = { ...mat.userData, __anatomyCloned: true };
        this._clonedMaterials.add(cloned);
        this._saveOriginal(cloned);
        return cloned;
      }
      this._saveOriginal(mat);
      return mat;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(cloneIfNeeded);
    } else {
      mesh.material = cloneIfNeeded(mesh.material);
    }
  }

  _saveOriginal(mat) {
    if (!mat || this._originals.has(mat)) return;
    this._originals.set(mat, {
      color: mat.color ? mat.color.clone() : null,
      emissive: mat.emissive ? mat.emissive.clone() : null,
      emissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 0,
    });
  }

  _applyTint(mesh, color, intensity) {
    this._ensureSnapshot(mesh);
    for (const mat of this._getMaterials(mesh)) {
      if (mat.emissive) {
        mat.emissive.copy(color);
        mat.emissiveIntensity = intensity;
      } else if (mat.color) {
        // Fallback for MeshBasicMaterial that lacks an emissive channel
        const orig = this._originals.get(mat);
        if (orig?.color) {
          mat.color.copy(orig.color).lerp(color, 0.55);
        }
      }
      mat.needsUpdate = true;
    }
  }

  _restore(mesh) {
    if (!mesh) return;
    for (const mat of this._getMaterials(mesh)) {
      const orig = this._originals.get(mat);
      if (!orig) continue;

      if (orig.emissive && mat.emissive) {
        mat.emissive.copy(orig.emissive);
        mat.emissiveIntensity = orig.emissiveIntensity;
      }
      if (orig.color && mat.color) {
        mat.color.copy(orig.color);
      }
      mat.needsUpdate = true;
    }
  }

  /**
   * Highlights the selected mesh and cleanly removes highlighting from any previous selection.
   */
  highlight(mesh) {
    if (this.selectedMesh === mesh) return;

    // Restore previously selected mesh
    if (this.selectedMesh) {
      const prev = this.selectedMesh;
      this.selectedMesh = null;
      if (prev === this.hoveredMesh) {
        this._applyTint(prev, this.hoverColor, this.hoverIntensity);
      } else {
        this._restore(prev);
      }
    }

    this.selectedMesh = mesh || null;
    if (this.selectedMesh) {
      this._applyTint(this.selectedMesh, this.highlightColor, this.highlightIntensity);
    }
  }

  /**
   * Applies subtle hover highlighting without overriding the active selection highlight.
   */
  hover(mesh) {
    if (this.hoveredMesh === mesh) return;

    if (this.hoveredMesh && this.hoveredMesh !== this.selectedMesh) {
      this._restore(this.hoveredMesh);
    }

    this.hoveredMesh = mesh || null;
    if (this.hoveredMesh && this.hoveredMesh !== this.selectedMesh) {
      this._applyTint(this.hoveredMesh, this.hoverColor, this.hoverIntensity);
    }
  }

  clearSelection() {
    this.highlight(null);
  }

  clearHover() {
    this.hover(null);
  }

  clearAll() {
    if (this.hoveredMesh && this.hoveredMesh !== this.selectedMesh) {
      this._restore(this.hoveredMesh);
    }
    this.hoveredMesh = null;

    if (this.selectedMesh) {
      this._restore(this.selectedMesh);
      this.selectedMesh = null;
    }
  }

  getSelectedMesh() {
    return this.selectedMesh;
  }

  dispose() {
    this.clearAll();
    for (const mat of this._clonedMaterials) {
      mat.dispose();
    }
    this._clonedMaterials.clear();
  }
}
