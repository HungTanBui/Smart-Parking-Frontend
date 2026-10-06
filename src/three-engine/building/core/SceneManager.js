import * as THREE from 'three';
import { CONFIG, COLORS } from '../data/colors.js';
import { CameraController } from './CameraController.js';

/**
 * SceneManager - Initializes WebGLRenderer, PerspectiveCamera,
 * Fog, Viewport resize handler, and the main requestAnimationFrame loop.
 */
export class SceneManager {
  constructor(container) {
    this.container = container;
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

    this._init();
    this._bindResize();
  }

  _init() {
    // 1. Scene - Background scene: xám than trung tính 0x3a3b40 (không phải xanh navy)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.background);
    this.scene.fog = null;

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.5, 600);
    this.camera.position.set(75, 55, 85);

    // 3. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Đảm bảo canvas luôn chiếm 100% khung chứa trong bộ xử lý phần cứng GPU
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';

    // Shadow mapping: PCFSoftShadowMap
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // BƯỚC 1: Tone Mapping & Exposure
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CONFIG.EXPOSURE; // 1.5

    this.container.appendChild(this.renderer.domElement);

    // 4. Camera Controller (OrbitControls)
    this.cameraController = new CameraController(this.camera, this.renderer.domElement);
  }

  _bindResize() {
    let resizeTimeout = null;
    const handleResize = (w, h) => {
      this.width = w || this.container.clientWidth || window.innerWidth;
      this.height = h || this.container.clientHeight || window.innerHeight;

      if (!this.camera || !this.renderer) return;

      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();

      // Debounce renderer.setSize để tránh reallocate WebGL drawing buffers liên tục trong animation trượt (300ms)
      if (resizeTimeout) clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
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
    this.stop();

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
