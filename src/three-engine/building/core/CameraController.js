import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * CameraController - Configured OrbitControls with smooth damping,
 * constrained polar angles, and auto-framing.
 */
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(this.camera, this.domElement);
    this._configure();
  }

  _configure() {
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;

    // Constrain pitch so user cannot flip upside down or clip below ground
    this.controls.maxPolarAngle = Math.PI * 0.495; // Allow near-horizontal eye-level perspective
    this.controls.minPolarAngle = 0.001; // Allow zenith perpendicular top-down view without forced trapezoid distortion

    // Distance limits
    this.controls.minDistance = 8;
    this.controls.maxDistance = 240;

    // Default target
    this.controls.target.set(0, 6.5, 0);
  }

  update() {
    this.controls.update();
  }

  getControls() {
    return this.controls;
  }

  dispose() {
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
  }
}
