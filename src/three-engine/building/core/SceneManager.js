import * as THREE from 'three';
import { CONFIG, COLORS } from '../data/colors.js';
import { CameraController } from './CameraController.js';

// Lưu trữ tọa độ camera và điểm nhìn controls target theo từng bãi xe
let savedLotId = null;
let savedCameraPosition = null;
let savedControlsTarget = null;

/**
 * SceneManager - Initializes WebGLRenderer, PerspectiveCamera,
 * Fog, Viewport resize handler, and the main requestAnimationFrame loop.
 */
export class SceneManager {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    const nextLotId = options?.lotId ?? null;
    if (nextLotId !== savedLotId) {
      savedLotId = nextLotId;
      savedCameraPosition = null;
      savedControlsTarget = null;
    }
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.cameraController = null;
    this.updateCallbacks = [];
    this.animationFrameId = null;
    this.isRunning = false;
    this._resizeObserver = null;
    this._onWindowResize = null;
    this._resizeTimeout = null;

    this._init();
    this._bindResize();
  }

  _init() {
    // 1. Scene - Background scene: xám than trung tính 0x3a3b40 (không phải xanh navy)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.background);
    this.scene.fog = null;

    // 2. Camera - Khôi phục góc camera cũ nếu có
    const fov = this.options?.fov || 45;
    this.camera = new THREE.PerspectiveCamera(fov, this.width / this.height, 0.5, 600);
    if (savedCameraPosition) {
      this.camera.position.set(savedCameraPosition.x, savedCameraPosition.y, savedCameraPosition.z);
    } else {
      this.camera.position.set(0, 58, 92);
    }

    // 3. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      logarithmicDepthBuffer: true
    });
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Đảm bảo canvas luôn chiếm 100% khung chứa trong bộ xử lý phần cứng GPU
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';

    // Shadow mapping: PCFShadowMap
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // BƯỚC 1: Tone Mapping & Exposure
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CONFIG.EXPOSURE; // 1.5

    this.container.appendChild(this.renderer.domElement);

    // 4. Camera Controller (OrbitControls) - Khôi phục điểm nhìn target cũ nếu có
    this.cameraController = new CameraController(this.camera, this.renderer.domElement);
    if (savedControlsTarget && this.cameraController.controls) {
      this.cameraController.controls.target.set(savedControlsTarget.x, savedControlsTarget.y, savedControlsTarget.z);
    } else if (this.cameraController.controls) {
      this.cameraController.controls.target.set(0, 6.5, 0);
    }
  }

  _bindResize() {
    const handleResize = (w, h) => {
      this.width = w || this.container.clientWidth || window.innerWidth;
      this.height = h || this.container.clientHeight || window.innerHeight;

      if (!this.camera || !this.renderer) return;

      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();

      // Debounce renderer.setSize để tránh reallocate WebGL drawing buffers liên tục trong animation trượt (300ms)
      if (this._resizeTimeout) clearTimeout(this._resizeTimeout);
      this._resizeTimeout = setTimeout(() => {
        if (this.renderer && this.isRunning) {
          const finalW = this.container.clientWidth || this.width;
          const finalH = this.container.clientHeight || this.height;
          this.renderer.setSize(finalW, finalH, false);
          this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        }
      }, 80);
    };

    if (window.ResizeObserver) {
      this._resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const cr = entry.contentRect;
          if (cr.width > 0 && cr.height > 0) {
            handleResize(cr.width, cr.height);
          }
        }
      });
      this._resizeObserver.observe(this.container);
    } else {
      this._onWindowResize = () => handleResize();
      window.addEventListener('resize', this._onWindowResize);
    }
  }

  onUpdate(callback) {
    this.updateCallbacks.push(callback);
  }

  start() {
    this.isRunning = true;
    const animate = (time) => {
      if (!this.isRunning) return;
      this.animationFrameId = requestAnimationFrame(animate);

      // Update controls
      if (this.cameraController) {
        this.cameraController.update();
      }

      // Lưu liên tục vị trí camera và target để bảo toàn góc nhìn của người dùng
      if (this.camera && this.cameraController?.controls) {
        const cp = this.camera.position;
        const ct = this.cameraController.controls.target;
        savedCameraPosition = { x: cp.x, y: cp.y, z: cp.z };
        savedControlsTarget = { x: ct.x, y: ct.y, z: ct.z };
      }

      // Run registered update hooks
      for (let i = 0; i < this.updateCallbacks.length; i++) {
        this.updateCallbacks[i](time);
      }

      // Render scene
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };

    this.animationFrameId = requestAnimationFrame(animate);
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  dispose() {
    // Lưu lại góc camera trước khi dispose
    if (this.camera && this.cameraController?.controls) {
      const cp = this.camera.position;
      const ct = this.cameraController.controls.target;
      savedCameraPosition = { x: cp.x, y: cp.y, z: cp.z };
      savedControlsTarget = { x: ct.x, y: ct.y, z: ct.z };
    }

    this.stop();

    if (this._resizeTimeout) {
      clearTimeout(this._resizeTimeout);
      this._resizeTimeout = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
      this._onWindowResize = null;
    }

    if (this.cameraController) {
      this.cameraController.dispose();
      this.cameraController = null;
    }

    this.updateCallbacks = [];

    if (this.scene) {
      this.scene.traverse((object) => {
        if (object.geometry) {
          object.geometry.dispose?.();
        }
        if (object.material) {
          if (Array.isArray(object.material)) {
            object.material.forEach((mat) => {
              mat.map?.dispose?.();
              mat.dispose?.();
            });
          } else {
            object.material.map?.dispose?.();
            object.material.dispose?.();
          }
        }
      });
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
  }

  getDomElement() {
    return this.renderer ? this.renderer.domElement : null;
  }
}
