import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { VehicleBuilder } from '../../building/builders/VehicleBuilder.js';
import { COLORS } from '../data/colors.underground.js';
import { SignFactory } from './SignFactory.js';
import { UndergroundSlotBuilder } from './UndergroundSlotBuilder.js';
import { BasementFloorBuilder } from './BasementFloorBuilder.js';
import { SiteBuilder } from './SiteBuilder.js';
import { TowerBuilder } from './TowerBuilder.js';
import { InstancedVehicleBuilder } from '../../building/builders/InstancedVehicleBuilder.js';

/**
 * UndergroundFacilityBuilder - Ghép toàn bộ mô hình: mặt đất + tòa nhà (siteGroup) và các tầng hầm (floorGroups).
 * Vật liệu dùng lại đúng bộ texture của bãi nhiều tầng (sàn bê tông macro, cột sọc cảnh báo, tường gạch)
 * và bãi ngoài trời (gạch lát vỉa hè, bó vỉa granite, cỏ) để cùng một phong cách.
 * setXray(true): mặt đất + tường vây trong suốt để nhìn xuyên từ bên ngoài; setXray(false): đặc như thật khi camera ở trong hầm.
 */
export class UndergroundFacilityBuilder {
  constructor(config, slots) {
    this.config = config;
    this.slots = slots;
    this.signs = new SignFactory();
    this.textures = this._initTextures();
    this.materials = this._initMaterials();
    this.slotBuilder = new UndergroundSlotBuilder({
      concreteWall: this.materials.wheelStop,
      whiteMarking: this.materials.whitePaint
    });
    this.vehicleBuilder = new VehicleBuilder();
    // Cùng model + màu xe với bãi nhiều tầng, vẽ dạng instanced cho nhẹ
    this.carInstancer = new InstancedVehicleBuilder(this.vehicleBuilder);
  }

  _initTextures() {
    const repeat = (tex, x = 1, y = x) => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(x, y); tex.anisotropy = 8; return tex; };

    // Giống bãi nhiều tầng: texture bê tông macro phủ cả mặt sàn + map hạt cốt liệu lặp lại cho roughness/bump
    const macroConcrete = TextureGenerator.createRealisticConcreteMacroTexture(2048, 2048);
    macroConcrete.wrapS = macroConcrete.wrapT = THREE.ClampToEdgeWrapping;
    macroConcrete.anisotropy = 8;

    return {
      macroConcrete,
      concreteRough: repeat(TextureGenerator.createConcreteRoughnessTexture(512, 512), 32),
      rampRough: repeat(TextureGenerator.createConcreteRoughnessTexture(512, 512), 8),
      column: TextureGenerator.createColumnTexture(),
      columnBump: TextureGenerator.createColumnBumpTexture(),
      brick: repeat(TextureGenerator.createBrickTexture(), 3, 2),
      brickBump: repeat(TextureGenerator.createBrickBumpTexture(), 3, 2),
      wall: repeat(TextureGenerator.createWallTexture(), 8, 1),
      paver: repeat(TextureGenerator.createSidewalkPaverTexture(1024, 1024)),
      paverBump: repeat(TextureGenerator.createSidewalkPaverBumpTexture(1024, 1024)),
      graniteCurb: repeat(TextureGenerator.createGraniteCurbTexture(512, 128)),
      rampRoad: repeat(TextureGenerator.createRampRoadTexture())
    };
  }

  _initMaterials() {
    const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.04, ...opts });
    const t = this.textures;
    const hazard = this.signs.hazardTexture(14);
    hazard.repeat.set(6, 1);
    const concrete = (map) => std(0xffffff, {
      map, roughnessMap: t.concreteRough, bumpMap: t.concreteRough, bumpScale: 0.002, roughness: 0.72
    });

    return {
      // Hầm (theo vật liệu bãi nhiều tầng)
      floor: concrete(t.macroConcrete),
      rampDeck: concrete(t.macroConcrete),
      ceiling: std(0xc9cdd2, { roughness: 0.92 }),
      slabEdge: std(0xb9bec4, { roughness: 0.9 }),
      wall: std(0xe6e8eb, { map: t.wall, roughness: 0.86 }),
      wallBand: std(0x4b5563, { roughness: 0.85, side: THREE.DoubleSide }),
      basementWall: std(0xe6e8eb, { map: t.wall, roughness: 0.86 }),
      column: std(0xffffff, { map: t.column, bumpMap: t.columnBump, bumpScale: 0.015, roughness: 0.72 }),
      coreWall: std(0xf0f2f5, { map: t.brick, bumpMap: t.brickBump, bumpScale: 0.022, roughness: 0.84, metalness: 0.02 }),
      roomWall: std(0xd5d9de, { map: t.brick, bumpMap: t.brickBump, bumpScale: 0.022, roughness: 0.84, metalness: 0.02 }),
      door: std(0x64748b, { roughness: 0.45, metalness: 0.55 }),
      fireCabinet: std(0xc81e1e, { roughness: 0.45, metalness: 0.25 }),
      steel: std(0xc8ccd2, { roughness: 0.3, metalness: 0.8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x9ec5e0, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.45 }),
      fluorescent: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e2, emissiveIntensity: 0.9, roughness: 0.1 }),
      sprinkler: std(COLORS.UG_pipeSprinkler, { roughness: 0.5, metalness: 0.3 }),
      duct: std(COLORS.UG_duct, { roughness: 0.45, metalness: 0.65 }),
      wheelStop: std(0xf0f2f5, { roughness: 0.9, metalness: 0 }),
      yellowPaint: new THREE.MeshBasicMaterial({ color: COLORS.UG_safetyYellow, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      whitePaint: new THREE.MeshBasicMaterial({ color: 0xf0eee8, transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),

      // Mặt đất (theo vật liệu bãi ngoài trời)
      paver: std(0xffffff, { map: t.paver, bumpMap: t.paverBump, bumpScale: 0.04, roughness: 0.7, metalness: 0.05 }),
      curb: std(0xffffff, { map: t.graniteCurb, roughness: 0.72, metalness: 0.06 }),
      groundGlass: new THREE.MeshStandardMaterial({ color: 0xd7e3ea, roughness: 0.3, metalness: 0.05 }),
      groundGrid: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }),
      gatePillar: std(0x3d434d, { map: t.wall, roughness: 0.75, metalness: 0.08 }),
      driveway: std(0xffffff, { map: t.macroConcrete, roughnessMap: t.concreteRough, bumpMap: t.concreteRough, bumpScale: 0.002, roughness: 0.75 }),
      darkMetal: std(0x374151, { roughness: 0.45, metalness: 0.7 }),
      grooveDark: new THREE.MeshBasicMaterial({ color: 0x4b5563, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      hazard: new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6 }),
      gateCabinet: std(COLORS.UG_safetyYellow, { roughness: 0.5, metalness: 0.3 }),
      barrierArm: std(0xf8fafc, { roughness: 0.4 }),
      barrierRed: std(COLORS.UG_signRed, { roughness: 0.4 }),
      boothWall: std(0xf1f5f9, { roughness: 0.6 }),
      roofGreen: std(0x15803d, { roughness: 0.6 }),
      roofRed: std(0xb91c1c, { roughness: 0.6 }),

      // Tòa nhà
      towerGlass: new THREE.MeshStandardMaterial({ color: COLORS.UG_glass, roughness: 0.08, metalness: 0.9 }),
      towerFrame: std(COLORS.UG_towerFrame, { roughness: 0.55, metalness: 0.15 }),
      towerSpandrel: std(COLORS.UG_towerSpandrel, { roughness: 0.6, metalness: 0.3 })
    };
  }

  build() {
    const root = new THREE.Group();
    root.name = 'underground_facility_root';
    const arrows = { geo: this.slotBuilder.straightArrowGeo, mat: this.slotBuilder.whiteOutlineMat };

    // Mặt đất + tòa nhà: cùng một nhóm để khi "bung tầng" cả hai nâng lên, lộ các tầng hầm bên dưới
    const siteGroup = new SiteBuilder({ materials: this.materials, signs: this.signs, textures: this.textures, arrows }).build();
    siteGroup.add(new TowerBuilder({ materials: this.materials, signs: this.signs }).build());
    siteGroup.userData = { baseElevation: 0 };
    root.add(siteGroup);

    const floorBuilder = new BasementFloorBuilder({
      materials: this.materials,
      signs: this.signs,
      slotBuilder: this.slotBuilder,
      carInstancer: this.carInstancer,
      textures: this.textures,
      arrows,
      floors: this.config.floors
    });

    const floorGroups = [];
    const floorVehicleGroups = [];
    const ceilingGroups = [];
    const slotPadMeshes = [];
    const levelLabels = [];
    const carSets = [];
    this.config.floors.forEach((floor) => {
      const floorSlots = this.slots.filter((s) => s.floorIndex === floor.index);
      const { group, padMesh, vehicles, cars, ceiling, label } = floorBuilder.build(floor, floorSlots);
      carSets.push(cars);
      levelLabels.push(label);
      root.add(group);
      floorGroups.push(group);
      floorVehicleGroups.push(vehicles);
      ceilingGroups.push(ceiling);
      slotPadMeshes.push(padMesh);
    });

    this.setXray(true);

    return {
      root,
      siteGroup,
      floorGroups,
      floorVehicleGroups,
      ceilingGroups,
      slotPadMeshes,
      levelLabels,
      carSets,
      setXray: (on) => this.setXray(on),
      slotBuilder: this.slotBuilder,
      vehicleBuilder: this.vehicleBuilder
    };
  }

  /** Bật/tắt chế độ nhìn xuyên cho mặt đất và tường vây hầm. */
  setXray(on) {
    if (this._xray === on) return;
    this._xray = on;
    const m = this.materials;
    const apply = (mat, opacity, color) => {
      mat.transparent = on;
      mat.opacity = on ? opacity : 1;
      mat.depthWrite = !on;
      if (color !== undefined) mat.color.setHex(color);
      mat.needsUpdate = true;
    };
    apply(m.groundGlass, 0.14, on ? 0xd7e3ea : 0xc9cdd2);
    apply(m.basementWall, 0.16);
    apply(m.wallBand, 0.25);
  }
}
