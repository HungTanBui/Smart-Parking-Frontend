import * as THREE from 'three';
import { COLORS } from '../data/colors.js';
import { TextureGenerator } from './TextureGenerator.js';
import { FloorBuilder } from './FloorBuilder.js';
import { RampBuilder } from './RampBuilder.js';
import { SlotBuilder } from './SlotBuilder.js';
import { VehicleBuilder } from './VehicleBuilder.js';
import { PropsBuilder } from './PropsBuilder.js';
import { TollStationBuilder } from './TollStationBuilder.js';

/**
 * BuildingBuilder - Master coordinator assembling the 5-level parking facility,
 * facade switchback ramp, exterior staircases, white slots, and uniform white cars.
 */
export class BuildingBuilder {
  constructor(config, slots) {
    this.config = config;
    this.slots = slots;
    this.materials = this._initMaterials();

    this.floorBuilder = new FloorBuilder(this.materials);
    this.rampBuilder = new RampBuilder(this.materials);
    this.slotBuilder = new SlotBuilder(this.materials);
    this.vehicleBuilder = new VehicleBuilder();
    this.propsBuilder = new PropsBuilder(this.materials);
    this.tollStationBuilder = new TollStationBuilder(this.materials);

    this.floorGroups = [];
    this.slotPadMeshes = [];
    this.floorVehicleGroups = [];
    this.vehiclesGroup = null;
  }

  _initMaterials() {
    // 1. Macro concrete/asphalt texture map (2048x2048) covering entire surface seamlessly without tiles
    const realisticMacroTex = TextureGenerator.createRealisticConcreteMacroTexture(2048, 2048);
    realisticMacroTex.wrapS = THREE.ClampToEdgeWrapping;
    realisticMacroTex.wrapT = THREE.ClampToEdgeWrapping;
    realisticMacroTex.anisotropy = 8;

    // 2. Micro stone & sand aggregate roughness/bump map (repeats across surface)
    const concreteRoughnessTex = TextureGenerator.createConcreteRoughnessTexture(512, 512);
    concreteRoughnessTex.repeat.set(32, 32);
    concreteRoughnessTex.wrapS = THREE.RepeatWrapping;
    concreteRoughnessTex.wrapT = THREE.RepeatWrapping;
    concreteRoughnessTex.anisotropy = 8;

    const concreteWallTex = TextureGenerator.createWallTexture();
    concreteWallTex.repeat.set(8, 3);
    concreteWallTex.anisotropy = 4;

    const plinthWallTex = TextureGenerator.createWallTexture(512, 256);
    plinthWallTex.repeat.set(16, 1);
    const podiumPlinthMat = new THREE.MeshStandardMaterial({
      color: 0x3d434d, // Khối bệ đúc chân đế kiến trúc (Solid 3D foundation podium)
      map: plinthWallTex,
      roughness: 0.75,
      metalness: 0.08
    });


    const facadePanelTex = TextureGenerator.createFacadePanelTexture();
    facadePanelTex.repeat.set(3, 2);
    facadePanelTex.anisotropy = 8;

    const brickTex = TextureGenerator.createBrickTexture();
    brickTex.repeat.set(10, 4);
    brickTex.anisotropy = 8;

    const brickBumpTex = TextureGenerator.createBrickBumpTexture();
    brickBumpTex.repeat.set(10, 4);
    brickBumpTex.anisotropy = 8;

    const columnTex = TextureGenerator.createColumnTexture();
    columnTex.anisotropy = 8;

    const columnBumpTex = TextureGenerator.createColumnBumpTexture();
    columnBumpTex.anisotropy = 4;

    // Helper tạo vật liệu gạch kiến trúc đồng bộ với kích thước viên gạch chuẩn tỷ lệ trên mọi mặt tường
    const makeBrickMaterial = (color, repeatX, repeatY, roughness = 0.84, bumpScale = 0.035) => {
      const map = brickTex.clone();
      map.repeat.set(repeatX, repeatY);
      map.needsUpdate = true;

      const bumpMap = brickBumpTex.clone();
      bumpMap.repeat.set(repeatX, repeatY);
      bumpMap.needsUpdate = true;

      return new THREE.MeshStandardMaterial({
        color: color,
        map: map,
        bumpMap: bumpMap,
        bumpScale: bumpScale,
        roughness: roughness,
        metalness: 0.02
      });
    };

    const billboardTex = TextureGenerator.createBillboardTexture();

    return {
      // [PHẦN 1] MẢNG TƯỜNG ỐP LỚN PHÍA TRÊN (Mặt tường đầu hồi lớn Đông & Tây) - VÂN GẠCH KIẾN TRÚC
      wallCladdingUpper: makeBrickMaterial(
        COLORS.wallCladdingUpper || COLORS.westWallCladding,
        10,
        4,
        0.84,
        0.022
      ),
      whiteBillboard: makeBrickMaterial(
        COLORS.westWallCladding || COLORS.wallCladdingUpper,
        5.5,
        4,
        0.84,
        0.022
      ),

      // [PHẦN 2] TƯỜNG KẾT CẤU PHÍA SAU & THÁP THANG MÁY/THANG BỘ
      wallStructureRear: makeBrickMaterial(
        COLORS.wallStructureRear || COLORS.concreteStructure,
        3,
        5,
        0.84,
        0.022
      ),
      concreteWall: makeBrickMaterial(
        COLORS.wallStructureRear || COLORS.concreteStructure,
        3,
        5,
        0.84,
        0.022
      ),

      // [CHÂN ĐẾ] TƯỜNG CHÂN ĐẾ TẦNG TRỆT
      wallBaseLower: makeBrickMaterial(
        COLORS.wallBaseLower || COLORS.concreteStructureDark,
        7,
        1.6,
        0.86,
        0.020
      ),
      concreteWallDark: makeBrickMaterial(
        COLORS.wallBaseLower || COLORS.concreteStructureDark,
        7,
        1.6,
        0.86,
        0.020
      ),

      // Khối bệ đúc kiến trúc chân đế (Solid base)
      podiumPlinthMat,

      // [CỘT & DẦM] CỘT BÊ TÔNG CHỊU LỰC CÓ BĂNG SỌC VÀNG ĐEN CẢNH BÁO
      concreteColumns: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: columnTex,
        bumpMap: columnBumpTex,
        bumpScale: 0.015,
        roughness: 0.72,
        metalness: 0.04
      }),

      // Chân đế bệ cột mở rộng
      columnBase: new THREE.MeshStandardMaterial({
        color: COLORS.columnBase || 0x282a2e,
        roughness: 0.85,
        metalness: 0.02
      }),

      // [RAMP] THÀNH LAN CAN TƯỜNG RAMP DỐC (Đồng bộ gạch kiến trúc running-bond)
      rampWall: makeBrickMaterial(
        COLORS.rampWall || COLORS.wallCladdingUpper,
        8,
        2,
        0.84,
        0.022
      ),

      // [MẶT TIỀN ĐÔNG NAM]
      frontFacadeWall: makeBrickMaterial(
        COLORS.frontFacadeWall || COLORS.wallCladdingUpper,
        2,
        4,
        0.84,
        0.022
      ),

      // [MŨ TƯỜNG TRÊN MÁI]
      wallParapetCap: new THREE.MeshStandardMaterial({
        color: COLORS.wallParapetCap,
        roughness: 0.85,
        metalness: 0.0
      }),

      // 2. MẶT SÀN TẦNG MÁI VÀ CÁC TẦNG ĐỖ XE
      // Đồng bộ cấu trúc sàn bê tông/asphalt cao cấp giống bãi ngoài trời:
      // Kết hợp map hạt cốt liệu và micro-roughness map để triệt tiêu hoàn toàn phản chiếu nhựa (plastic specular)
      // 2. MẶT SÀN TẦNG MÁI VÀ CÁC TẦNG ĐỖ XE
      // Đồng bộ cấu trúc sàn bê tông/asphalt cao cấp giống bãi ngoài trời:
      // Nền màu slate #58606d tự nhiên, hạt cốt liệu thạch anh, không kẻ chia ô nhân tạo
      concreteFloor: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: realisticMacroTex,
        roughnessMap: concreteRoughnessTex,
        bumpMap: concreteRoughnessTex,
        bumpScale: 0.002,
        roughness: 0.72,
        metalness: 0.04
      }),

      // 3. RAMP: Mặt đường dốc dùng chung cùng texture & vật liệu với mặt sàn các tầng
      rampRoad: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: realisticMacroTex,
        roughnessMap: concreteRoughnessTex,
        bumpMap: concreteRoughnessTex,
        bumpScale: 0.002,
        roughness: 0.72,
        metalness: 0.04
      }),

      // Vạch sơn trên ramp: vạch trắng mờ
      rampMarking: new THREE.MeshBasicMaterial({
        color: COLORS.rampMarking,
        transparent: true,
        opacity: 0.45,
        depthWrite: false
      }),

      // 4. NỀN XUNG QUANH (GROUND): Sân bê tông ngoại cảnh
      concreteGround: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: realisticMacroTex,
        roughnessMap: concreteRoughnessTex,
        bumpMap: concreteRoughnessTex,
        bumpScale: 0.002,
        roughness: 0.72,
        metalness: 0.04
      }),

      // 5. CỘT ĐÈN VÀ THIẾT BỊ TRÊN MÁI
      // Cột đèn: Thép mạ kẽm / nhôm bạc sáng bóng
      lampPole: new THREE.MeshStandardMaterial({
        color: COLORS.lampPost || 0xd4d8dd,
        metalness: 0.85,
        roughness: 0.22
      }),
      // Hộp thang máy/kỹ thuật trên mái: kết cấu gạch đồng bộ với khối tháp
      rooftopBox: makeBrickMaterial(
        COLORS.rooftopElevatorBox || COLORS.wallCladdingUpper,
        2,
        2,
        0.84,
        0.018
      ),
      // Hộp máy nhỏ trên mái: màu trắng ngà 0xeeeeea
      rooftopMachine: new THREE.MeshStandardMaterial({
        color: COLORS.rooftopMachineBox,
        roughness: 0.85,
        metalness: 0.0
      }),

      // Vạch kẻ ô đỗ xe: 0xf0eee8, mảnh, hơi mờ
      whiteMarking: new THREE.MeshBasicMaterial({
        color: COLORS.stallMarking,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      }),

      yellowMarking: new THREE.MeshBasicMaterial({
        color: COLORS.rampMarking,
        transparent: true,
        opacity: 0.5,
        depthWrite: false
      }),

      wheelStop: new THREE.MeshStandardMaterial({
        color: COLORS.concreteStructure,
        roughness: 0.9,
        metalness: 0.0
      }),

      // 6. THIẾT BỊ CHIẾU SÁNG TRONG NHÀ & TRÊN MÁI (INTERIOR & ROOFTOP LIGHTING)
      interiorCeilingLight: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff4e2,
        emissiveIntensity: 0.15, // Dịu nhẹ ban ngày
        roughness: 0.1,
        metalness: 0.05
      }),

      lampEmitter: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff6e6,
        emissiveIntensity: 0.2, // Dịu nhẹ ban ngày
        roughness: 0.05
      }),

      billboardTexture: billboardTex
    };
  }

  /**
   * Assembles the complete 5-story parking structure
   */
  build() {
    const root = new THREE.Group();
    root.name = 'parking_building_root';

    const { dimensions, ramp, billboard, elevatorTowers, columnsGrid } = this.config;

    // 1. Foundation Ground Apron
    const apron = this.floorBuilder.buildGroundApron(dimensions.width, dimensions.depth);
    root.add(apron);

    // 2. Central Panoramic Glass Elevator Tower (Hotspot 7)
    if (elevatorTowers.length > 0) {
      const towerMesh = this.propsBuilder.createElevatorTower(elevatorTowers[0]);
      root.add(towerMesh);
      if (towerMesh.userData.updateElevator) {
        this.elevatorUpdate = towerMesh.userData.updateElevator;
      }
    }

    // 3. Exterior Structural Steel Escape Staircase (Hotspot 6 in rear facade)
    const steelStairs = this.propsBuilder.createExteriorSteelStaircase(36, -21.8);
    root.add(steelStairs);

    // 4. West End Wall with Large White Billboard & Stepped Retaining Wall (User Image 1)
    const westEndWall = this.propsBuilder.buildWestEndWall(dimensions);
    root.add(westEndWall);

    // 5. East End Wall with Stepped Concrete Cladding & Foundation (User Image 2)
    const eastEndWall = this.propsBuilder.buildEastEndWall(dimensions);
    root.add(eastEndWall);

    // 6. Facade 3-Tier Parallel Ramp System (Front facade)
    const parallelRamp = this.rampBuilder.buildFacadeSwitchbackRamp(ramp, dimensions.floorHeight);
    root.add(parallelRamp);

    // 7. Check-In & Check-Out Stations with Curved Exit Road & Signs (Mặt Tây Check-In & Mặt Đông Check-Out)
    const accessControl = this.tollStationBuilder.buildAllStations();
    root.add(accessControl);

    // 6. Build All 5 Floors (Basement B1, Floor G, Floor 1, Floor 2, Rooftop)
    this.config.floors.forEach((floorData) => {
      // Floor Slab + Columns
      const floorGroup = this.floorBuilder.buildFloorSlab(floorData, dimensions, columnsGrid);

      // Perimeter Guardrails (cho tất cả các tầng: Floor G, Floor 1, Floor 2, Rooftop)
      const guardrails = this.propsBuilder.buildFloorGuardrails(
        dimensions.width,
        dimensions.depth,
        0,
        floorData.isRooftop,
        floorData.index
      );
      floorGroup.add(guardrails);

      // Floor-specific Slots with permanent white outline frames
      const floorSlots = this.slots.filter((s) => s.floorId === floorData.id);
      const slotResults = this.slotBuilder.buildSlots(floorSlots);

      this.slotPadMeshes.push(slotResults.padMesh);
      floorGroup.add(slotResults.group);

      // Occupied vehicles (all uniform white cars, NO EV)
      const floorVehicles = new THREE.Group();
      floorVehicles.name = `vehicles_floor_${floorData.index}`;

      floorSlots.forEach((slot) => {
        if (slot.status === 'occupied' && slot.vehicle) {
          const car = this.vehicleBuilder.createVehicle(slot.vehicle);
          car.position.set(slot.position.x, 0.05, slot.position.z);
          car.rotation.y = slot.rotationY;
          floorVehicles.add(car);

          // Wheel stop (chắn bánh) — small yellow rubber curb at rear of each occupied stall
          const stopGeo = new THREE.BoxGeometry(1.6, 0.10, 0.20);
          const stop = new THREE.Mesh(stopGeo, this.materials.wheelStop);
          // Place ~1.8m behind car center in local stall coordinates, then rotate with slot
          const stopOffset = new THREE.Vector3(0, 0.05, -1.8);
          stopOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotationY);
          stop.position.set(
            slot.position.x + stopOffset.x,
            0.05,
            slot.position.z + stopOffset.z
          );
          stop.rotation.y = slot.rotationY;
          stop.receiveShadow = true;
          floorVehicles.add(stop);
        }
      });
      floorGroup.add(floorVehicles);
      this.floorVehicleGroups.push(floorVehicles);

      // Rooftop-specific props: Dual-head LED Floodlights (Hotspot 5)
      if (floorData.isRooftop) {
        // High-Mast LED Floodlights along the center median (z = 0)
        const lampGroup = new THREE.Group();
        lampGroup.name = 'rooftop_lamps';

        [-30, -18, -6, 6, 18, 30].forEach((x) => {
          const lamp = this.propsBuilder.createLampPost(6.6);
          lamp.position.set(x, 0, 0);
          lampGroup.add(lamp);
        });

        floorGroup.add(lampGroup);
      }


      root.add(floorGroup);
      this.floorGroups.push(floorGroup);
    });

    return {
      root,
      floorGroups: this.floorGroups,
      floorVehicleGroups: this.floorVehicleGroups,
      slotPadMeshes: this.slotPadMeshes,
      slotBuilder: this.slotBuilder,
      updateElevator: this.elevatorUpdate,
      materials: this.materials
    };
  }
}
