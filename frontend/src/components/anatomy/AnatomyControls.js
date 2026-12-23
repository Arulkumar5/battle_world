import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Standard anatomical camera viewpoints relative to the centered human body.
 */
export const ANATOMY_CAMERA_PRESETS = {
  front: { position: [0, 0.9, 3.2], target: [0, 0.85, 0] },
  back: { position: [0, 0.9, -3.2], target: [0, 0.85, 0] },
  left: { position: [-3.1, 0.9, 0.05], target: [0, 0.85, 0] },
  right: { position: [3.1, 0.9, 0.05], target: [0, 0.85, 0] },
  top: { position: [0, 3.6, 0.65], target: [0, 0.85, 0] },
  reset: { position: [0.45, 0.95, 3.25], target: [0, 0.85, 0] },
};

/**
 * AnatomyControls
 *
 * Wraps Three.js OrbitControls to give users smooth rotation, zooming, panning,
 * safe distance limits, preset camera views, and object-focused transitions.
 */
export class AnatomyControls {
  /**
   * @param {THREE.Camera} camera - Active Three.js camera.
   * @param {HTMLElement} domElement - Renderer canvas DOM element.
   * @param {Object} [options]
   */
  constructor(camera, domElement, options = {}) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = options.enableDamping ?? true;
    this.controls.dampingFactor = options.dampingFactor ?? 0.07;
    this.controls.enableRotate = options.enableRotate ?? true;
    this.controls.enableZoom = options.enableZoom ?? true;
    this.controls.enablePan = options.enablePan ?? true;
    this.controls.minDistance = options.minDistance ?? 0.6;
    this.controls.maxDistance = options.maxDistance ?? 8.5;
    this.controls.maxPolarAngle = options.maxPolarAngle ?? Math.PI * 0.95;
    this.controls.autoRotate = options.autoRotate ?? false;
    this.controls.autoRotateSpeed = options.autoRotateSpeed ?? 1.2;

    const initialPreset = ANATOMY_CAMERA_PRESETS.reset;
    this.defaultPosition = new THREE.Vector3(...(options.initialPosition ?? initialPreset.position));
    this.defaultTarget = new THREE.Vector3(...(options.initialTarget ?? initialPreset.target));

    this.camera.position.copy(this.defaultPosition);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();

    // Smooth camera transition targets (cleared when transition arrives or user drags)
    this._goalPosition = null;
    this._goalTarget = null;
    this._onUserStart = () => {
      this._goalPosition = null;
      this._goalTarget = null;
    };
    this.controls.addEventListener('start', this._onUserStart);
  }

  /**
   * Called once per animation frame to apply damping and smooth camera transitions.
   * @param {number} delta - Elapsed time since last frame in seconds.
   */
  update(delta = 0.016) {
    if (this._goalPosition && this._goalTarget) {
      const alpha = Math.min(1, delta * 5.5);
      this.camera.position.lerp(this._goalPosition, alpha);
      this.controls.target.lerp(this._goalTarget, alpha);

      if (
        this.camera.position.distanceTo(this._goalPosition) < 0.015 &&
        this.controls.target.distanceTo(this._goalTarget) < 0.015
      ) {
        this.camera.position.copy(this._goalPosition);
        this.controls.target.copy(this._goalTarget);
        this._goalPosition = null;
        this._goalTarget = null;
      }
    }

    this.controls.update();
  }

  /**
   * Moves camera smoothly to a named preset ('front', 'back', 'left', 'right', 'top', 'reset').
   */
  setPreset(presetName, instant = false) {
    const preset = ANATOMY_CAMERA_PRESETS[presetName] || ANATOMY_CAMERA_PRESETS.reset;
    const targetPos = new THREE.Vector3(...preset.position);
    const targetLook = new THREE.Vector3(...preset.target);

    if (instant) {
      this._goalPosition = null;
      this._goalTarget = null;
      this.camera.position.copy(targetPos);
      this.controls.target.copy(targetLook);
      this.controls.update();
      return;
    }

    this._goalPosition = targetPos;
    this._goalTarget = targetLook;
  }

  /**
   * Resets camera and orbit target to the default framing.
   */
  reset(instant = false) {
    if (instant) {
      this._goalPosition = null;
      this._goalTarget = null;
      this.camera.position.copy(this.defaultPosition);
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
      return;
    }

    this._goalPosition = this.defaultPosition.clone();
    this._goalTarget = this.defaultTarget.clone();
  }

  /**
   * Zooms the camera in along the current view ray.
   */
  zoomIn(factor = 0.8) {
    this._scaleDistance(factor);
  }

  /**
   * Zooms the camera out along the current view ray.
   */
  zoomOut(factor = 1.25) {
    this._scaleDistance(factor);
  }

  _scaleDistance(multiplier) {
    this._goalPosition = null;
    this._goalTarget = null;

    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextLength = THREE.MathUtils.clamp(
      offset.length() * multiplier,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(nextLength);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  /**
   * Smoothly frames a specific mesh or group so users can inspect it up close.
   */
  focusOnObject(object3D, padding = 1.9) {
    if (!object3D) return;
    const box = new THREE.Box3().setFromObject(object3D);
    if (box.isEmpty()) return;

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z, 0.25);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 45);
    const distance = THREE.MathUtils.clamp(
      (maxDim / (2 * Math.tan(fovRad / 2))) * padding,
      this.controls.minDistance,
      this.controls.maxDistance
    );

    const direction = this.camera.position.clone().sub(this.controls.target);
    if (direction.lengthSq() < 0.0001) {
      direction.set(0, 0.2, 1);
    }
    direction.normalize();

    this._goalTarget = center;
    this._goalPosition = center.clone().addScaledVector(direction, distance);
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = Boolean(enabled);
  }

  setEnabled(enabled) {
    this.controls.enabled = Boolean(enabled);
  }

  dispose() {
    this.controls.removeEventListener('start', this._onUserStart);
    this.controls.dispose();
  }
}
