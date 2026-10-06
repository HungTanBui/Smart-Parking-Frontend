import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COLORS, LIGHTS } from '../data/colors.js';

/**
 * LightingSystem - Hệ thống chiếu sáng và đổ bóng PBR cao cấp:
 * - PMREM RoomEnvironment: Cung cấp IBL (Image-Based Lighting) cho vật liệu phản chiếu độ bóng chân thật (xe hơi, sàn bê tông, kính, kim loại).
 * - DirectionalLight chính (Mặt trời): Độ phân giải 4096×4096, bias tối ưu, viền bóng mềm tự nhiên (PCFSoftShadowMap).
 * - Rim / Back Light: Ánh sáng vàng nhẹ hắt từ phía sau tạo viền sáng (rim light) nổi khối cho các cạnh lan can và xe.
 * - HemisphereLight: Tạo ánh sáng phản xạ từ mặt đất hắt ngược lên trần các tầng (ground bounce).
 * - PointLights gầm tầng: Chiếu sáng dịu nhẹ bên trong nhà xe.
 */
export class LightingSystem {
  constructor(scene, renderer = null, initialTheme = 'dark') {
    this.scene = scene;
    this.renderer = renderer;
    this.isNight = false;
    this.currentTheme = initialTheme;
    this.studioBg = new THREE.Color(initialTheme === 'light' ? 0xf5f8f6 : 0x0b0e0c);
    this.nightBg  = new THREE.Color(0x070a08);
    this.envMap   = null;

    this._init();
  }

  _init() {
    // 1. Môi trường Background & IBL Reflection Map (Tạo độ bóng chân thật cho kính và thân xe mà không làm tràn sáng mô hình)
    this.scene.background = this.studioBg;
    this.scene.fog = null;

    if (this.renderer) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      pmremGenerator.compileEquirectangularShader();
      const roomEnv = new RoomEnvironment();
      this.envMap = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = this.envMap;
      this.scene.environmentIntensity = 0.28;
    }

    // 2. AmbientLight: Dịu nhẹ để giữ độ sâu tương phản dứt khoát cho bóng đổ
    this.ambientLight = new THREE.AmbientLight(LIGHTS.ambientColor, LIGHTS.ambientIntensity);
    this.scene.add(this.ambientLight);

    // 3. HemisphereLight: Sky xanh mát + Ground be ấm hắt nhẹ vùng khuất
    this.hemiLight = new THREE.HemisphereLight(LIGHTS.hemiSky, LIGHTS.hemiGround, LIGHTS.hemiIntensity);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    // 4. DirectionalLight chính: Luồng ánh sáng rọi (Sun Beam) sắc nét theo góc kiến trúc 48°
    this.dirLight = new THREE.DirectionalLight(LIGHTS.dirColor, LIGHTS.dirIntensity);
    this.dirLight.position.set(...LIGHTS.dirPos);
    this.dirLight.castShadow = true;

    // Trọng tâm rọi sáng tập trung vào giữa khối công trình
    this.dirLightTarget = new THREE.Object3D();
    this.dirLightTarget.position.set(0, 3.5, 0);
    this.scene.add(this.dirLightTarget);
    this.dirLight.target = this.dirLightTarget;

    // Cấu hình bóng đổ 4K sắc nét, dứt khoát, độ phân giải cao
    this.dirLight.shadow.mapSize.width = LIGHTS.shadowMapSize || 4096;
    this.dirLight.shadow.mapSize.height = LIGHTS.shadowMapSize || 4096;
    this.dirLight.shadow.camera.near = 15;
    this.dirLight.shadow.camera.far = 240;

    // Frustum thu gọn chuẩn xác quanh công trình để đạt độ sắc nét bóng đổ tối đa
    const boundsX = LIGHTS.shadowCameraBounds || 76;
    const boundsZ = 64;
    this.dirLight.shadow.camera.left   = -boundsX;
    this.dirLight.shadow.camera.right  =  boundsX;
    this.dirLight.shadow.camera.top    =  boundsZ;
    this.dirLight.shadow.camera.bottom = -boundsZ;

    this.dirLight.shadow.bias       = LIGHTS.shadowBias || -0.00015;
    this.dirLight.shadow.normalBias = LIGHTS.shadowNormalBias || 0.022;
    this.dirLight.shadow.radius     = LIGHTS.shadowRadius || 1.15; // Viền bóng sắc nét, dứt khoát, không bị nhòe bệt
    this.scene.add(this.dirLight);

    // 5. Rim / Back Light: Ánh sáng hắt nhẹ viền lưng để tách khối, không làm mờ bóng
    this.rimLight = new THREE.DirectionalLight(0xfff0dd, 0.20);
    this.rimLight.position.set(70, 50, -65);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // 6. Fill Light nhẹ tinh tế
    this.fillLight = new THREE.DirectionalLight(LIGHTS.fillColor, LIGHTS.fillIntensity);
    this.fillLight.position.set(...LIGHTS.fillPos);
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight);

    // 6. PointLights bên trong các tầng đỗ xe (Tầng G, Tầng 1, Tầng 2)
    this.underfloorLights = new THREE.Group();
    this.underfloorLights.name = 'underfloor_interior_lights';

    // y = 2.6 (Floor G), y = 6.4 (Floor 1), y = 10.2 (Floor 2)
    const floorElevations = [2.6, 6.4, 10.2];
    const xSpans = [-26, 0, 26];
    const zSpans = [-8, 8];

    floorElevations.forEach((y) => {
      xSpans.forEach((x) => {
        zSpans.forEach((z) => {
          const pt = new THREE.PointLight(
            LIGHTS.underfloorColor,
            LIGHTS.underfloorIntensity,
            LIGHTS.underfloorDistance,
            2
          );
          pt.position.set(x, y, z);
          pt.castShadow = false;
          this.underfloorLights.add(pt);
        });
      });
    });
    this.scene.add(this.underfloorLights);

    // 7. Rooftop Night Floodlights Group
    this.nightLights = new THREE.Group();
    this.nightLights.name = 'rooftop_night_lights';
    const lampPositions = [-30, -18, -6, 6, 18, 30];
    lampPositions.forEach((x) => {
      const pl = new THREE.PointLight(0xfff0d0, 0, 28, 2);
      pl.position.set(x, 17.8, 0);
      pl.castShadow = false;
      this.nightLights.add(pl);
    });
    this.scene.add(this.nightLights);

    this.interiorLightMat = null;
    this.rooftopLampMat = null;
  }

  /**
   * Registers architectural lighting materials to synchronize with day/night mode
   */
  registerBuildingMaterials({ interiorLightMat, rooftopLampMat }) {
    if (interiorLightMat) this.interiorLightMat = interiorLightMat;
    if (rooftopLampMat) this.rooftopLampMat = rooftopLampMat;
    this.updateEmissives();
  }

  updateEmissives() {
    if (this.isNight) {
      if (this.interiorLightMat) {
        this.interiorLightMat.emissive.setHex(0xfff5df);
        this.interiorLightMat.emissiveIntensity = 3.2; // Dải đèn LED trần phát sáng rực rỡ ban đêm
      }
      if (this.rooftopLampMat) {
        this.rooftopLampMat.emissive.setHex(0xfff6e6);
        this.rooftopLampMat.emissiveIntensity = 3.5; // Mặt chóa đèn đôi sân thượng phát sáng
      }
    } else {
      if (this.interiorLightMat) {
        this.interiorLightMat.emissive.setHex(0xfff4e2);
        this.interiorLightMat.emissiveIntensity = 0.15; // Dịu nhẹ ban ngày
      }
      if (this.rooftopLampMat) {
        this.rooftopLampMat.emissive.setHex(0xfff6e6);
        this.rooftopLampMat.emissiveIntensity = 0.2;
      }
    }
  }

  setNightMode(enableNight) {
    this.isNight = enableNight;

    if (this.isNight) {
      this.scene.background = this.nightBg;
      if (this.scene.environment) {
        this.scene.environmentIntensity = 0.20;
      }

      this.ambientLight.intensity = 0.08;
      this.ambientLight.color.setHex(0x162032);

      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x020617);
      this.hemiLight.intensity = 0.16;

      this.dirLight.intensity = 0.20;
      this.dirLight.color.setHex(0x60a5fa); // Ánh trăng xanh dịu mát bên ngoài
      if (this.rimLight) this.rimLight.intensity = 0.08;
      this.fillLight.intensity = 0.08;

      // 🌟 ĐÈN BÊN TRONG TÒA NHÀ BẬT SÁNG RỰC RỠ:
      this.underfloorLights.children.forEach((pl) => {
        pl.intensity = 3.6;
        pl.distance = 28;
        pl.color.setHex(0xfff6e4);
      });

      // 💡 ĐÈN CỘT SÂN THƯỢNG BẬT SÁNG:
      this.nightLights.children.forEach((pl) => {
        pl.intensity = 32;
        pl.distance = 28;
      });
    } else {
      // Day mode — hoàn nguyên ánh sáng ban ngày rực rỡ với bóng rọi 4K
      this.scene.background = this.studioBg;
      if (this.scene.environment) {
        this.scene.environmentIntensity = 0.28;
      }

      this.ambientLight.intensity = LIGHTS.ambientIntensity;
      this.ambientLight.color.setHex(LIGHTS.ambientColor);

      this.hemiLight.color.setHex(LIGHTS.hemiSky);
      this.hemiLight.groundColor.setHex(LIGHTS.hemiGround);
      this.hemiLight.intensity = LIGHTS.hemiIntensity;

      this.dirLight.intensity = LIGHTS.dirIntensity;
      this.dirLight.color.setHex(LIGHTS.dirColor);
      if (this.rimLight) this.rimLight.intensity = 0.20;
      this.fillLight.intensity = LIGHTS.fillIntensity;

      // Đèn nội thất dịu nhẹ ban ngày:
      this.underfloorLights.children.forEach((pl) => {
        pl.intensity = LIGHTS.underfloorIntensity;
        pl.distance = LIGHTS.underfloorDistance;
        pl.color.setHex(LIGHTS.underfloorColor);
      });

      this.nightLights.children.forEach((pl) => {
        pl.intensity = 0;
      });
    }

    this.updateEmissives();
  }

  setTheme(theme) {
    this.currentTheme = theme;
    if (theme === 'light') {
      this.studioBg.setHex(0xf5f8f6); // Trắng sáng dịu
      if (!this.isNight) {
        this.scene.background = this.studioBg;
      }
    } else {
      this.studioBg.setHex(0x0b0e0c); // Đen xanh carbon
      if (!this.isNight) {
        this.scene.background = this.studioBg;
      }
    }
  }
}

