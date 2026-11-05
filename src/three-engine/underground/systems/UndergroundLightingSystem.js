import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COLORS } from '../data/colors.underground.js';

/**
 * UndergroundLightingSystem
 * - RoomEnvironment (PMREM) cho kính tòa nhà và thân xe phản chiếu.
 * - Nắng chiếu xiên có bóng đổ cho tòa nhà / cây / mặt đất (mặt đất không đổ bóng xuống hầm).
 * - Cường độ đồng bộ với bãi nhiều tầng (IBL thấp, ambient thấp) để vật liệu không bị bóng nhựa.
 */
export class UndergroundLightingSystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.lights = [];
    this._init();
  }

  _init() {
    const { scene, renderer } = this;
    scene.background = new THREE.Color(COLORS.UG_background);
    scene.fog = null;

    if (renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envMap = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = this.envMap;
      scene.environmentIntensity = 0.28;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const ambient = new THREE.AmbientLight(0xfff5e8, 0.3);
    const hemi = new THREE.HemisphereLight(0xe2ecf8, 0x5a5248, 0.5);

    const sun = new THREE.DirectionalLight(0xfffaec, 3.0);
    sun.position.set(-68, 84, 62);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const c = sun.shadow.camera;
    c.left = -95; c.right = 95; c.top = 95; c.bottom = -95;
    c.near = 10; c.far = 320;
    sun.shadow.bias = -0.00015;
    sun.shadow.normalBias = 0.022;
    sun.shadow.radius = 1.15;

    const fill = new THREE.DirectionalLight(0xdbe6f5, 0.18);
    fill.position.set(50, 35, 60);
    const rim = new THREE.DirectionalLight(0xfff0dd, 0.2);
    rim.position.set(70, 50, -65);

    scene.add(ambient, hemi, sun, sun.target, fill, rim);
    this.lights.push(ambient, hemi, sun, fill, rim);
  }

  dispose() {
    this.envMap?.dispose();
  }
}
