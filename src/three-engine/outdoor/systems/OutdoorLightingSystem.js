import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COLORS, LIGHTS } from '../data/colors.outdoor.js';

/**
 * OutdoorLightingSystem - Hệ thống chiếu sáng và đổ bóng PBR cao cấp cho bãi ngoài trời:
 * Đồng bộ 100% với chuẩn frontend:
 * - PMREM RoomEnvironment: Cung cấp IBL (Image-Based Lighting) cho vật liệu phản chiếu chân thật (sàn bê tông, xe, kính).
 * - Nền studio màu xám trung tính 0x38393e (chuẩn AGENTS.md 5.2).
 * - DirectionalLight chính rọi 48°, bóng đổ 4K sắc nét dứt khoát.
 * - Ambient / Hemi / Fill / Rim lights hài hòa, đồng bộ chuẩn sàn bê tông của frontend.
 */
export class OutdoorLightingSystem {
  constructor(scene, renderer = null, initialTheme = 'dark') {
    this.scene = scene;
    this.renderer = renderer;
    this.isNight = false;
    this.currentTheme = initialTheme;

    this.studioBg = new THREE.Color(COLORS.background || 0x38393e);
    this.nightBg  = new THREE.Color(0x181a1f);
    this.envMap   = null;

    this.canopyLedMat = null;
    this.streetLightsGroup = null;

    this._init();
  }

  _init() {
    // 1. Môi trường Background & IBL Reflection Map chuẩn studio
    this.scene.background = this.studioBg;
    this.scene.fog = null;

    if (this.renderer) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      pmremGenerator.compileEquirectangularShader();
      const roomEnv = new RoomEnvironment();
      this.envMap = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = this.envMap;
      this.scene.environmentIntensity = 0.28;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // 2. AmbientLight: Dịu nhẹ để giữ độ sâu tương phản dứt khoát cho bóng đổ
    this.ambientLight = new THREE.AmbientLight(LIGHTS.ambientColor || 0xfff5e8, LIGHTS.ambientIntensity || 0.16);
    this.scene.add(this.ambientLight);

    // 3. HemisphereLight: Sky xanh mát + Ground be ấm hắt nhẹ vùng khuất
    this.hemiLight = new THREE.HemisphereLight(
      LIGHTS.hemiSky || 0xeae7e1,
      LIGHTS.hemiGround || 0x5a5248,
      LIGHTS.hemiIntensity || 0.32
    );
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    // 4. DirectionalLight chính: Luồng ánh sáng rọi (Sun Beam) sắc nét theo góc kiến trúc 48°
    this.sunLight = new THREE.DirectionalLight(LIGHTS.dirColor || 0xfffaec, LIGHTS.dirIntensity || 3.2);
    this.sunLight.position.set(...(LIGHTS.dirPos || [-68, 64, 52]));
    this.sunLight.castShadow = true;

    // Trọng tâm rọi sáng tập trung vào giữa bãi đỗ xe ngoài trời
    this.sunLightTarget = new THREE.Object3D();
    this.sunLightTarget.position.set(0, 0, 4.0);
    this.scene.add(this.sunLightTarget);
    this.sunLight.target = this.sunLightTarget;

    // Cấu hình bóng đổ 4K sắc nét, dứt khoát, độ phân giải cao
    this.sunLight.shadow.mapSize.width = LIGHTS.shadowMapSize || 4096;
    this.sunLight.shadow.mapSize.height = LIGHTS.shadowMapSize || 4096;
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 240;

    const boundsX = LIGHTS.shadowCameraBounds || 76;
    const boundsZ = 76;
    this.sunLight.shadow.camera.left   = -boundsX;
    this.sunLight.shadow.camera.right  =  boundsX;
    this.sunLight.shadow.camera.top    =  boundsZ;
    this.sunLight.shadow.camera.bottom = -boundsZ;

    this.sunLight.shadow.bias       = LIGHTS.shadowBias || -0.00015;
    this.sunLight.shadow.normalBias = LIGHTS.shadowNormalBias || 0.022;
    this.sunLight.shadow.radius     = LIGHTS.shadowRadius || 1.15;
    this.scene.add(this.sunLight);

    // 5. Rim / Back Light: Ánh sáng hắt nhẹ viền lưng để tách khối, không làm mờ bóng
    this.rimLight = new THREE.DirectionalLight(0xfff0dd, 0.20);
    this.rimLight.position.set(70, 50, -65);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // 6. Fill Light nhẹ tinh tế
    this.fillLight = new THREE.DirectionalLight(LIGHTS.fillColor || 0xf2efe9, LIGHTS.fillIntensity || 0.10);
    this.fillLight.position.set(50, 35, 60);
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight);
  }

  registerMaterials({ canopyLedMat, streetLightsGroup }) {
    if (canopyLedMat) this.canopyLedMat = canopyLedMat;
    if (streetLightsGroup) this.streetLightsGroup = streetLightsGroup;
  }

  setNightMode(isNight) {
    this.isNight = isNight;

    if (isNight) {
      this.scene.background = this.nightBg;
      this.sunLight.intensity = 0.15;
      if (this.fillLight) this.fillLight.intensity = 0.05;
      this.ambientLight.intensity = 0.22;
      this.hemiLight.intensity = 0.20;

      if (this.canopyLedMat) {
        this.canopyLedMat.emissiveIntensity = 1.6;
      }
      if (this.streetLightsGroup) {
        this.streetLightsGroup.visible = true;
      }
    } else {
      this.scene.background = this.studioBg;
      this.sunLight.intensity = LIGHTS.dirIntensity || 3.2;
      if (this.fillLight) this.fillLight.intensity = LIGHTS.fillIntensity || 0.10;
      this.ambientLight.intensity = LIGHTS.ambientIntensity || 0.16;
      this.hemiLight.intensity = LIGHTS.hemiIntensity || 0.32;

      if (this.canopyLedMat) {
        this.canopyLedMat.emissiveIntensity = 0.18;
      }
      if (this.streetLightsGroup) {
        this.streetLightsGroup.visible = false;
      }
    }
  }

  dispose() {
    this.envMap?.dispose();
  }
}

