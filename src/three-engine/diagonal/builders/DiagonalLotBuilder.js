import * as THREE from 'three';
import { DiagonalPavementBuilder } from './DiagonalPavementBuilder.js';
import { DiagonalSlotBuilder } from './DiagonalSlotBuilder.js';
import { DiagonalSignageBuilder } from './DiagonalSignageBuilder.js';
import { DiagonalEVBuilder } from './DiagonalEVBuilder.js';
import { DiagonalDepotBuilder } from './DiagonalDepotBuilder.js';
import { OutdoorGateBuilder } from '../../outdoor/builders/OutdoorGateBuilder.js';
import { PerimeterFenceBuilder } from '../../outdoor/builders/PerimeterFenceBuilder.js';
import { RestroomBuilder } from '../../outdoor/builders/RestroomBuilder.js';
import { LandscapeBuilder } from '../../outdoor/builders/LandscapeBuilder.js';
import { VehicleBuilder } from '../../building/builders/VehicleBuilder.js';
import { InstancedVehicleBuilder } from '../../building/builders/InstancedVehicleBuilder.js';
import { DIAGONAL_BLOCKS, MID_ISLAND_SPINE_X } from '../data/diagonalLotConfig.js';

/**
 * DiagonalLotBuilder - Master Coordinator lắp ráp Bãi Đỗ Xe Xếp Chéo Panorama 144 Chỗ:
 * Thiết kế kiến trúc riêng biệt hoàn toàn so với Bãi Ngoài Trời (Solar Campus):
 * 1. Khối bê tông Panorama trải ngang (116m × 92m × 3.5m)
 * 2. Cổng Vào (Check-in Gate) tại Đại lộ Cánh Tây (X = -45.5m) & Cổng Ra (Check-out Gate) tại Đại lộ Cánh Đông (X = +45.5m)
 * 3. 8 Dãy × 18 Ô = 144 Ô đỗ xe hình bình hành (Parallelogram Stalls 36°) không có dãy viền dọc Đông/Tây
 * 4. Đảo cây hình bình hành vát 36° xen giữa hàng xe & Đảo mũi tàu bo vỉa sơn ĐỎ (Red-Curbed Nose Islands) ở 2 đầu dãy
 * 5. Quảng trường Dịch vụ, Nhà vệ sinh trung tâm & 12 Trạm sạc nhanh EV đặt dọc mặt tiền phía Nam
 * 6. Hệ thống hàng rào an ninh bao quanh chu vi khối bê tông 116m × 92m, mở 2 cổng ở 2 đầu Tây & Đông
 */
export class DiagonalLotBuilder {
  constructor(config, slots) {
    this.config = config;
    this.slots = slots;

    this.materials = this._initMaterials();
    this.pavementBuilder = new DiagonalPavementBuilder();
    this.slotBuilder = new DiagonalSlotBuilder(this.materials);
    this.gateBuilder = new OutdoorGateBuilder(this.materials);
    this.fenceBuilder = new PerimeterFenceBuilder();
    this.restroomBuilder = new RestroomBuilder();
    this.evBuilder = new DiagonalEVBuilder();
    this.depotBuilder = new DiagonalDepotBuilder();
    this.signageBuilder = new DiagonalSignageBuilder();
    this.landscapeBuilder = new LandscapeBuilder(this.materials);
    this.vehicleBuilder = new VehicleBuilder();
    this.vehicleInstancer = new InstancedVehicleBuilder(this.vehicleBuilder);

    this.slotPadMeshes = [];
    this.floorVehicleGroups = [];
  }

  _initMaterials() {
    return {
      concreteWall: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.75,
        metalness: 0.05
      }),
      wheelStop: new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.82,
        metalness: 0.04
      }),
      whiteMarking: new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    };
  }

  build() {
    const root = new THREE.Group();
    root.name = 'diagonal_herringbone_plaza_root';

    // 1. Khối bê tông nền móng Panorama 3.5m, đảo cây hình bình hành, đảo mũi tàu bo vỉa đỏ & Quảng trường mặt tiền
    const pavement = this.pavementBuilder.buildPavement(this.config);
    root.add(pavement);

    // 2. 144 Ô đỗ xe hình bình hành 36° (8 dãy × 18 ô), mũi tên phân luồng 1 chiều & vạch Zebra
    const slotResults = this.slotBuilder.buildSlots(this.slots);
    this.slotPadMeshes.push(slotResults.padMesh);
    root.add(slotResults.group);

    // 2b. TÒA NHÀ XƯỞNG & VĂN PHÒNG ĐẶT Ở GÓC TRÊN CÙNG PHÍA BẮC BÊN PHẢI (North-East Corner, không có vỉa hè đằng trước)
    const northEastDepot = this.depotBuilder.buildNorthEastDepotBuilding();
    root.add(northEastDepot);

    // 2c. HAI TÒA NHÀ VỆ SINH ĐẶT Ở PHÍA BẮC BÊN TRÁI (North-West Twin Restrooms)
    const northWestRestrooms = this.depotBuilder.buildNorthWestRestrooms(this.restroomBuilder);
    root.add(northWestRestrooms);

    // 2c-2. HAI MÁY BÁN NƯỚC TỰ ĐỘNG (SODA VENDING MACHINES) ĐẶT SÁT TƯỜNG PHÍA BẮC CHỖ KHOẢNG TRỐNG
    const northVendingMachines = this.depotBuilder.buildNorthVendingMachines();
    root.add(northVendingMachines);

    // 2d. GHẾ NGỒI CÓ MÁI CHE PHẲNG 6 CỘT (Thay thế nhà vệ sinh phía Nam & đặt dọc 2 bên xung quanh)
    const canopySeatingShelters = this.depotBuilder.buildAllCanopySeatingShelters();
    root.add(canopySeatingShelters);

    // 3. Cổng Vào Cánh Tây (X = -45.5m) & Cổng Ra Cánh Đông (X = +45.5m) tách biệt theo luồng 1 chiều
    const separatedGates = this._buildSeparatedWingGates();
    root.add(separatedGates);

    // 4. Hàng rào an ninh bao quanh chu vi khối bê tông 116m × 120m (mở lối tại Cổng Vào Tây & Cổng Ra Đông)
    const perimeterFence = this._buildDiagonalPerimeterFence();
    root.add(perimeterFence);

    // 5. Cột đèn đường LED đôi cắm trên các đảo hình bình hành & đại lộ (Đã bỏ toàn bộ cây theo yêu cầu)
    const streetLampsGroup = this._buildStreetLamps();
    root.add(streetLampsGroup);

    // 8. Toàn bộ 18 trạm sạc nhanh xe điện DC 150kW dọc vỉa hè Quảng trường Mặt tiền (EV01..EV18)
    const evZone = this.evBuilder.buildEVChargingZone();
    root.add(evZone);

    // 9. Hệ thống biển báo phân khu 2 mặt (Zones A..G, EV & WC)
    const signage = this.signageBuilder.buildSignageNetwork();
    root.add(signage);

    // 10. Xe 3D InstancedMesh đỗ theo đúng góc nghiêng 36° của từng ô hình bình hành
    this.carSet = this.vehicleInstancer.build(this.slots, {
      name: 'diagonal_parked_vehicles_system',
      castShadow: false
    });
    const vehiclesGroup = this.carSet.group;
    root.add(vehiclesGroup);
    this.floorVehicleGroups.push(vehiclesGroup);

    return {
      root,
      slotPadMeshes: this.slotPadMeshes,
      slotBuilder: this.slotBuilder,
      floorVehicleGroups: this.floorVehicleGroups,
      setVehicleParked: (slotId, parked, vehicle) => this.carSet.setParked(slotId, parked, vehicle),
      streetLightsGroup: streetLampsGroup
    };
  }

  /**
   * Dựng Cổng Vào (Check-in) ở Góc Tây Nam (X = -45.5m) và Cổng Ra (Check-out) ở Góc Đông Nam (X = +45.5m)
   * tạo nên luồng lưu thông một chiều khép kín hoàn toàn khác biệt với bãi ngoài trời cũ.
   */
  _buildSeparatedWingGates() {
    const group = new THREE.Group();
    group.name = 'separated_west_in_east_out_gates';

    const gateZ = 36.5;

    // --- A. CỔNG VÀO CÁNH TÂY (WEST CHECK-IN GATE PLAZA tại X = -45.5m) ---
    // 1. Bốt bảo vệ Cổng Vào ("XIN CHÀO / WELCOME") ở mép Tây làn vào (X = -50.2m)
    const westBooth = this.gateBuilder._createRealisticGuardBooth(-50.2, gateZ, 'inbound');
    group.add(westBooth);

    // 2. Đảo kỹ thuật ANPR & Đầu đọc thẻ ở mép Đông làn vào (X = -40.2m)
    const westIsland = this.gateBuilder._createCentralDividerIsland(-40.2, gateZ + 0.5, 9.6, 1.6);
    group.add(westIsland);

    // 3. Thanh chắn Barie tự động Đỏ-Trắng tại Cổng Vào Tây
    const westBarrier = this.gateBuilder._createGateBarrier(-48.4, gateZ - 0.6, 5.2, '+X', 'red-white');
    group.add(westBarrier);

    // 4. Gờ giảm tốc cao su Vàng-Đen tại Cổng Vào Tây: 2 cái nằm ở 2 đầu bãi cỏ
    // Bãi cỏ (westIsland) dài 9.6m (Z = 32.2m đến 41.8m), 2 gờ cách nhau 9.2m (hơn 1 thân xe)
    const westBumpRear = this.gateBuilder._createPlazaSpeedBump(6.4);
    westBumpRear.position.set(-45.2, 0.0, 32.4);
    group.add(westBumpRear);

    const westBumpFront = this.gateBuilder._createPlazaSpeedBump(6.4);
    westBumpFront.position.set(-45.2, 0.0, 41.6);
    group.add(westBumpFront);

    const inTextTex = this.gateBuilder._createRoadTextTexture('VÀO', 'IN');
    const inTextGeo = new THREE.PlaneGeometry(3.4, 3.4);
    inTextGeo.rotateX(-Math.PI / 2);
    const inTextMesh = new THREE.Mesh(
      inTextGeo,
      new THREE.MeshBasicMaterial({ map: inTextTex, transparent: true, depthWrite: false })
    );
    inTextMesh.position.set(-45.2, 0.055, 44.2);
    group.add(inTextMesh);

    const westPSign = this.gateBuilder._createParkingSign();
    westPSign.position.set(-50.2, 0.22, gateZ + 3.4);
    group.add(westPSign);

    const westLimitSign = this.gateBuilder._createCircularLimitSign('2.5m');
    westLimitSign.position.set(-40.2, 0.22, gateZ + 3.8);
    group.add(westLimitSign);

    // --- B. CỔNG RA CÁNH ĐÔNG (EAST CHECK-OUT GATE PLAZA tại X = +45.5m) ---
    // 1. Bốt bảo vệ Cổng Ra ("CẢM ƠN / THANK YOU") ở mép Đông làn ra (X = +50.2m)
    const eastBooth = this.gateBuilder._createRealisticGuardBooth(50.2, gateZ, 'outbound');
    group.add(eastBooth);

    // 2. Đảo kỹ thuật ANPR & Đầu đọc thẻ ở mép Tây làn ra (X = +40.2m)
    const eastIsland = this.gateBuilder._createCentralDividerIsland(40.2, gateZ + 0.5, 9.6, 1.6);
    group.add(eastIsland);

    // 3. Thanh chắn Barie tự động Đỏ-Trắng tại Cổng Ra Đông (User yêu cầu: màu đỏ hết)
    const eastBarrier = this.gateBuilder._createGateBarrier(48.4, gateZ - 0.6, 5.2, '-X', 'red-white');
    group.add(eastBarrier);

    // 4. Gờ giảm tốc cao su Vàng-Đen tại Cổng Ra Đông: 2 cái nằm ở 2 đầu bãi cỏ
    // Bãi cỏ (eastIsland) dài 9.6m (Z = 32.2m đến 41.8m), 2 gờ cách nhau 9.2m (hơn 1 thân xe)
    const eastBumpRear = this.gateBuilder._createPlazaSpeedBump(6.4);
    eastBumpRear.position.set(45.2, 0.0, 32.4);
    group.add(eastBumpRear);

    const eastBumpFront = this.gateBuilder._createPlazaSpeedBump(6.4);
    eastBumpFront.position.set(45.2, 0.0, 41.6);
    group.add(eastBumpFront);

    const outTextTex = this.gateBuilder._createRoadTextTexture('RA', 'OUT');
    const outTextGeo = new THREE.PlaneGeometry(3.4, 3.4);
    outTextGeo.rotateX(-Math.PI / 2);
    const outTextMesh = new THREE.Mesh(
      outTextGeo,
      new THREE.MeshBasicMaterial({ map: outTextTex, transparent: true, depthWrite: false })
    );
    outTextMesh.position.set(45.2, 0.055, 44.2);
    group.add(outTextMesh);

    const eastPSign = this.gateBuilder._createParkingSign();
    eastPSign.position.set(50.2, 0.22, gateZ + 3.4);
    group.add(eastPSign);

    return group;
  }

  /**
   * Hàng rào an ninh thép hàn bao quanh khối bê tông Panorama mở rộng 116m × 120m,
   * bao trọn Cụm Xưởng Phía Bắc và các nhà nghỉ ngơi ở 2 bên cánh,
   * chừa đúng 2 khoảng mở tại Cổng Vào Cánh Tây (-50.8..-39.4) và Cổng Ra Cánh Đông (+39.4..+50.8),
   * trang bị Cổng Trượt Sắt Đỏ (Red Sliding Security Gates) chuẩn theo ảnh tham chiếu thực tế.
   */
  _buildDiagonalPerimeterFence() {
    const group = new THREE.Group();
    group.name = 'diagonal_perimeter_fence_system';

    const fenceSegments = [
      // 1. Biên Bắc (Z = -73.0m - mở rộng bao quanh trọn vẹn Tòa Nhà Xưởng Phía Bắc)
      { p1: { x: -55.5, z: -73.0 }, p2: { x: 55.5, z: -73.0 } },
      // 2. Biên Tây (X = -55.5m - kéo dài từ Bắc Z = -73m đến Nam Z = +42.5m)
      { p1: { x: -55.5, z: -73.0 }, p2: { x: -55.5, z: 42.5 } },
      // 3. Biên Đông (X = +55.5m - kéo dài từ Bắc Z = -73m đến Nam Z = +42.5m)
      { p1: { x: 55.5, z: -73.0 }, p2: { x: 55.5, z: 42.5 } },
      // 4. Đoạn góc Tây Nam nối tới Bốt Cổng Vào Tây
      { p1: { x: -55.5, z: 42.5 }, p2: { x: -51.4, z: 42.5 } },
      // 5. Đoạn mặt tiền trung tâm bảo vệ Quảng trường Dịch vụ & EV (giữa Cổng Vào Tây và Cổng Ra Đông)
      { p1: { x: -39.0, z: 42.5 }, p2: { x: 39.0, z: 42.5 } },
      // 6. Đoạn góc Đông Nam nối từ Bốt Cổng Ra Đông ra biên Đông
      { p1: { x: 51.4, z: 42.5 }, p2: { x: 55.5, z: 42.5 } }
    ];

    fenceSegments.forEach((seg, idx) => {
      const segGroup = this.fenceBuilder._createFenceSegment(seg.p1, seg.p2);
      segGroup.name = `diagonal_fence_segment_${idx + 1}`;
      group.add(segGroup);
    });

    return group;
  }

  /**
   * Nhà Dịch Vụ & Vệ Sinh Công Cộng đặt trên Quảng trường Mặt tiền Nam (X = +20.0m, Z = +35.8m),
   * xoay mặt về phía Bắc (-Z) hướng ra lối đi bộ và các dãy xe chéo.
   */
  _buildPromenadeRestroom() {
    const group = new THREE.Group();
    group.name = 'promenade_central_restroom';

    const restroom = this.restroomBuilder.createRestroomBuilding(20.0, 35.8, Math.PI / 2);
    restroom.position.y = 0.18;
    group.add(restroom);

    return group;
  }

  /**
   * Hệ thống cột đèn đường LED đôi cắm trên các đảo cây hình bình hành và dọc 2 đại lộ Đông/Tây
   * (Tái hiện đúng những cột đèn cao 2 bóng trên đảo cây trong bức ảnh mẫu).
   */
  _buildStreetLamps() {
    const group = new THREE.Group();
    group.name = 'diagonal_street_lamps';

    const lampPositions = [
      // 1. Cột đèn đôi trên các Đảo cây hình bình hành giữa dãy (X = -11.85m, +11.85m)
      { x: -11.85, z: -25.7 }, { x: 11.85, z: -25.7 },
      { x: -11.85, z: -8.9 },  { x: 11.85, z: -8.9 },
      { x: -11.85, z: 7.9 },   { x: 11.85, z: 7.9 },

      // 2. Cột đèn trên Đảo mũi tàu bo vỉa đỏ ở hai đầu dãy
      { x: -36.5, z: -25.7 }, { x: 36.5, z: -25.7 },
      { x: -36.5, z: -8.9 },  { x: 36.5, z: -8.9 },
      { x: -36.5, z: 7.9 },   { x: 36.5, z: 7.9 },

      // 3. Cột đèn dọc Đại lộ Cánh Tây & Đại lộ Cánh Đông
      { x: -53.8, z: -26.0 }, { x: -53.8, z: 6.0 }, { x: -53.8, z: 32.0 },
      { x: 53.8,  z: -26.0 }, { x: 53.8,  z: 6.0 }, { x: 53.8,  z: 32.0 },

      // 4. Cột đèn dọc Quảng trường Dịch vụ & EV phía Nam (đối xứng 2 bên)
      { x: -31.0, z: 31.5 }, { x: 0.0, z: 31.5 }, { x: 31.0, z: 31.5 },

      // 5. Hai cột đèn đặt ở 2 bên máy bán nước tự động (cách nhau ra hai phía) & chiếu sáng 2 cánh Bắc
      { x: -29.5, z: -69.8 }, { x: -14.5, z: -69.8 },
      { x: -53.8, z: -42.0 }, { x: 53.8, z: -42.0 }
    ];

    lampPositions.forEach((pos) => {
      const lamp = this.landscapeBuilder.createLampPost(6.6);
      lamp.position.set(pos.x, 0.22, pos.z);
      group.add(lamp);
    });

    return group;
  }
}
