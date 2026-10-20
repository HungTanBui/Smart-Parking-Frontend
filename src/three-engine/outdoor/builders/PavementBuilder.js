import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * PavementBuilder - High-Realism Asphalt Roadway & Concrete Curbs
 * Solves user feedback: "chi tiết mặt đường cũng được chi tiết hơn, nó đang còn khá nhựa".
 * - Macro texture layer with oil stains in stalls, tire scuffs on boulevard, and weathering
 * - High-frequency micro roughness/bump map to break up plastic specular reflections
 * - 3D beveled concrete curbs around all planter islands and roadways
 * - Cast-iron storm drainage grates along curb gutters
 * - Segmented yellow/black hazard speed ramps at crossings
 */
export class PavementBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Macro concrete floor map (2048x2048 covering the entire lot footprint)
    const macroTex = TextureGenerator.createRealisticConcreteMacroTexture(2048, 2048);
    macroTex.wrapS = THREE.ClampToEdgeWrapping;
    macroTex.wrapT = THREE.ClampToEdgeWrapping;
    macroTex.anisotropy = 8;

    // 2. Micro stone & sand aggregate roughness/bump map (repeats across surface)
    const roughnessTex = TextureGenerator.createConcreteRoughnessTexture(512, 512);
    roughnessTex.repeat.set(32, 32);
    roughnessTex.wrapS = THREE.RepeatWrapping;
    roughnessTex.wrapT = THREE.RepeatWrapping;
    roughnessTex.anisotropy = 8;

    this.realisticAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, // Preserves exact canvas texture color without dark tinting
      map: macroTex,
      roughnessMap: roughnessTex,
      bumpMap: roughnessTex,
      bumpScale: 0.002,
      roughness: 0.72,
      metalness: 0.04
    });

    // 3. Beveled concrete curb material
    const concreteWallTex = TextureGenerator.createWallTexture(512, 256);
    concreteWallTex.repeat.set(6, 1);
    this.curbMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCurb || 0xd2d6dc,
      map: concreteWallTex,
      roughness: 0.75,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 1.5
    });

    // 4. Cast-iron storm drain grate material
    this.drainGrateMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorDrainGrate || 0x1e293b,
      roughness: 0.55,
      metalness: 0.82
    });

    // 5. Speed bump rubber hazard material
    this.speedBumpYellowMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorSpeedBumpYellow || 0xfacc15,
      roughness: 0.5,
      metalness: 0.1
    });

    this.speedBumpBlackMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorSpeedBumpBlack || 0x18181b,
      roughness: 0.6,
      metalness: 0.1
    });

    // 6. Perimeter lawn border (replaces plain white concrete sidewalk with grass)
    const borderGrassTex = TextureGenerator.createGrassTexture(512, 512);
    borderGrassTex.repeat.set(8, 2);
    this.borderGrassMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorGrass || 0x2e6024,
      map: borderGrassTex,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5
    });

    // Planter island & forecourt grass bed material (đồng bộ màu sẫm tự nhiên với nhà vệ sinh)
    const islandGrassTex = TextureGenerator.createGrassTexture(512, 512);
    islandGrassTex.repeat.set(4, 1);
    this.islandGrassMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorGrass || 0x2e6024,
      map: islandGrassTex,
      roughness: 0.82,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5
    });


    // 7. Architectural concrete podium foundation material (vertical side walls of 3D block)
    const plinthWallTex = TextureGenerator.createWallTexture(512, 256);
    plinthWallTex.repeat.set(16, 1);
    this.podiumPlinthMat = new THREE.MeshStandardMaterial({
      color: 0x3d434d, // Clean modern architectural slate podium block wall
      map: plinthWallTex,
      roughness: 0.75,
      metalness: 0.08
    });

    // 8. Architectural interlocking sidewalk paver materials ("vỉa hè sẽ thật chi tiết, các cấu trúc xếp gạch")
    this.sidewalkPaverTex = TextureGenerator.createSidewalkPaverTexture(1024, 1024);
    this.sidewalkPaverBump = TextureGenerator.createSidewalkPaverBumpTexture(1024, 1024);
    this.sidewalkPaverMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.sidewalkPaverTex,
      bumpMap: this.sidewalkPaverBump,
      bumpScale: 0.04,
      roughness: 0.70,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5
    });

    // 9. Tactile warning & directional paving strip (gạch xúc giác màu vàng)
    this.tactileYellowTex = TextureGenerator.createTactilePaverTexture(512, 512);
    this.tactileYellowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tactileYellowTex,
      roughness: 0.60,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2.5,
      polygonOffsetUnits: -2.5
    });

    // 10. Segmented granite curb stone for sidewalk edges
    this.graniteCurbTex = TextureGenerator.createGraniteCurbTexture(512, 128);
    this.graniteCurbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.graniteCurbTex,
      roughness: 0.72,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 1.5
    });
  }

  /**
   * Assembles the high-realism roadway base, curbs, drains, and crosswalk elements
   * @param {Object} lotConfig
   */
  buildPavement(lotConfig) {
    const group = new THREE.Group();
    group.name = 'realistic_pavement_system';

    const { dimensions } = lotConfig;
    const lotW = dimensions.lotWidth; // 106m
    const lotD = dimensions.lotDepth; // 112m

    // User requirement: "không nằm trên mặt phẳng nào hết" (surround ground plane removed)
    // User requirement: "Bãi hiện đang là mặt phẳng nên kéo thêm chiều cao bên dưới ra để thành một khối."
    // 1. Solid 3D Architectural Foundation Podium Block
    const blockW = dimensions.lotWidth || 104;
    const blockD = dimensions.lotDepth || 120;
    const slabH = 3.5; // 3.5m solid foundation block height
    const blockGeo = new THREE.BoxGeometry(blockW, slabH, blockD);

    const blockMaterials = [
      this.podiumPlinthMat,     // +X (East wall)
      this.podiumPlinthMat,     // -X (West wall)
      this.realisticAsphaltMat, // +Y (Top surface - Asphalt lot)
      this.podiumPlinthMat,     // -Y (Bottom foundation)
      this.podiumPlinthMat,     // +Z (South front wall)
      this.podiumPlinthMat      // -Z (North rear wall)
    ];

    const blockMesh = new THREE.Mesh(blockGeo, blockMaterials);
    blockMesh.position.set(0, -slabH / 2, 4.0); // Top face flush at Y = 0.0
    blockMesh.receiveShadow = true;
    blockMesh.castShadow = true;
    group.add(blockMesh);

    // 2. Beveled Concrete Planter Curbs around Canopy Module Ends (North & South of each module)
    // User requirement: "phần cỏ sẽ nằm đều ở 2 đầu các khu ở giữa"
    // All 4 columns of canopy modules: X = [-28.8, -9.6, 9.6, 28.8]
    // 4 Z coordinates:
    // - North module outer end: Z = -37.8
    // - North module inner end (facing cross-aisle): Z = -7.3
    // - South module inner end (facing cross-aisle): Z = +7.3
    // - South module outer end: Z = +37.8
    const islandXCoords = [-28.8, -9.6, 9.6, 28.8];
    const islandZCoords = [-37.8, -7.3, 7.3, 37.8];

    islandXCoords.forEach((ix) => {
      islandZCoords.forEach((iz) => {
        group.add(this._createBeveledIsland(ix, iz, 11.4, 2.2));
      });
    });

    // 2b. Outer Row End-Cap Grass Islands (User requirement: "4 phần này chưa có cỏ")
    // All 8 end-caps on the outer perimeter rows matching all 4 Z tiers:
    const outerGrassIslands = [
      // West perimeter row (X = -44.5)
      { x: -44.5, z: -37.8 }, // North outer end
      { x: -44.5, z: -7.3 },  // North inner end (at cross-aisle)
      { x: -44.5, z: 7.3 },   // South inner end (at cross-aisle)
      { x: -44.5, z: 37.8 },  // South outer end

      // East perimeter row (X = 44.5)
      { x: 44.5,  z: -37.8 }, // North outer end
      { x: 44.5,  z: -7.3 },  // North inner end (at cross-aisle)
      { x: 44.5,  z: 7.3 },   // South inner end (at cross-aisle)
      { x: 44.5,  z: 37.8 }   // South outer end
    ];

    outerGrassIslands.forEach((pos) => {
      // Outer rows are single-width stalls (widthX = 5.6m, depthZ = 2.2m)
      group.add(this._createBeveledIsland(pos.x, pos.z, 5.6, 2.2));
    });

    // 2c. Unified Continuous Front Forecourt Plazas (Sidewalk + Lawn with single unified rounded nose)
    // User requirement: "phần này tôi muốn nó bo đều, cả 2 thành một luôn. Bỏ 2 cái biển báo ở ngoài đó luôn đi"
    group.add(this._createContinuousForecourtPlaza('west'));
    group.add(this._createContinuousForecourtPlaza('east'));

    // 3. Roadway Edge & Shoulder Lines for Central Boulevard & Aisles
    group.add(this._createRoadwayEdgeLines());

    // 4. Storm drains removed per user request: "bỏ ống cống trên sàn"

    return group;
  }

  /**
   * Creates a beveled concrete rounded rectangular planter island with lush grass inlay
   * Matching the 12m width of each canopy module in Photo 2
   */
  _createBeveledIsland(x, z, widthX = 11.4, depthZ = 2.4) {
    const group = new THREE.Group();
    const curbH = 0.18;
    const r = 1.0;
    const hw = widthX / 2;
    const hd = depthZ / 2;

    // 1. Concrete curb base and beveled rim
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const extrudeSettings = {
      depth: curbH,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.03
    };

    const curbGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    curbGeo.rotateX(Math.PI / 2);
    const curb = new THREE.Mesh(curbGeo, this.curbMat);
    curb.position.set(x, curbH, z);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);

    // 2. Lush Green Grass Lawn Top (elevated on top of the curb to avoid occlusion)
    const gr = r - 0.22;
    const ghw = hw - 0.25;
    const ghd = hd - 0.25;
    const grassShape = new THREE.Shape();
    grassShape.moveTo(-ghw + gr, -ghd);
    grassShape.lineTo(ghw - gr, -ghd);
    grassShape.quadraticCurveTo(ghw, -ghd, ghw, -ghd + gr);
    grassShape.lineTo(ghw, ghd - gr);
    grassShape.quadraticCurveTo(ghw, ghd, ghw - gr, ghd);
    grassShape.lineTo(-ghw + gr, ghd);
    grassShape.quadraticCurveTo(-ghw, ghd, -ghw, ghd - gr);
    grassShape.lineTo(-ghw, -ghd + gr);
    grassShape.quadraticCurveTo(-ghw, -ghd, -ghw + gr, -ghd);

    const grassGeo = new THREE.ShapeGeometry(grassShape);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(grassGeo, this.islandGrassMat);
    // Elevated cleanly above the curb top to eliminate Z-fighting at distance
    grass.position.set(x, 0.222, z);
    grass.receiveShadow = true;
    group.add(grass);

    return group;
  }

  /**
   * Continuous Unified Front Forecourt Plaza Island
   * User requirements:
   * - "tôi muốn phần vỉa hè này trải dài giống với bãi cỏ, vỉa hè sẽ thật chi tiết, các cấu trúc xếp gạch"
   * - "tôi muốn phần vỉa hè trắng nằm bên trên bãi cỏ chứ không nằm như vậy"
   * - "phần này nhích lên 2m đi, phần kết thúc của cỏ và vỉa hè không cần bo tròn"
   * - "phần này tôi muốn nó bo đều, cả 2 thành một luôn. Bỏ 2 cái biển báo ở ngoài đó luôn đi"
   *
   * Features:
   * - Single continuous beveled granite curb perimeter wrapping both sidewalk and lawn into ONE unified island
   * - Outer ends at X = +-49.5 are straight square cuts (no rounding)
   * - South end forms ONE smooth, unified 5.3m-wide rounded nose ("bo đều, cả 2 thành một luôn")
   * - Sidewalk (paver + tactile strip) sits on the inner / upper portion (Z = 43.2 to 45.8)
   * - Grass lawn sits on the outer / lower portion (Z = 45.8 to 48.0, alongside fence)
   * - Sidewalk and grass fit together flush with no internal dividing curb or split noses
   * @param {'west' | 'east'} side
   * @returns {THREE.Group}
   */
  _createContinuousForecourtPlaza(side = 'west') {
    const group = new THREE.Group();
    group.name = `continuous_forecourt_plaza_${side}`;
    const isWest = side === 'west';
    const curbH = 0.18;
    const d = 0.08; // Inset distance from outer perimeter to reveal beveled granite curb border

    // Corner fillet radius for "bo vuông có góc tròn nhẹ"
    const rCorner = 0.85; // 0.85m subtle rounded corner fillet
    const rIn = rCorner - d; // 0.77m inset fillet radius
    const endY = -60.0;
    const endYIn = endY + d; // -59.92

    const curbShape = new THREE.Shape();
    const paverShape = new THREE.Shape();
    const grassShape = new THREE.Shape();

    // Map 3D World (x, z) to 2D Shape (x, y) where y = -z
    if (isWest) {
      // 1. Unified West Curb Perimeter (Square end with gentle rounded corners)
      curbShape.moveTo(-49.5, -43.2);
      curbShape.lineTo(-49.5, -48.0);
      curbShape.lineTo(-14.7, -48.0);
      curbShape.quadraticCurveTo(-13.5, -48.0, -13.5, -49.2);
      curbShape.lineTo(-13.5, endY + rCorner);
      // Outer rounded corner
      curbShape.quadraticCurveTo(-13.5, endY, -13.5 + rCorner, endY);
      // Straight horizontal flat bottom edge (bo vuông)
      curbShape.lineTo(-8.2 - rCorner, endY);
      // Inner rounded corner
      curbShape.quadraticCurveTo(-8.2, endY, -8.2, endY + rCorner);
      curbShape.lineTo(-8.2, -45.0);
      curbShape.quadraticCurveTo(-8.2, -43.2, -10.0, -43.2);
      curbShape.lineTo(-49.5, -43.2);
      curbShape.closePath();

      // 2. West Paver (Sidewalk) Inset Shape - Inner / Upper portion
      paverShape.moveTo(-49.5 + d, -43.2 - d);
      paverShape.lineTo(-10.0, -43.2 - d);
      paverShape.quadraticCurveTo(-8.2 - d, -43.2 - d, -8.2 - d, -45.0);
      paverShape.lineTo(-8.2 - d, endYIn + rIn);
      // Inner corner fillet
      paverShape.quadraticCurveTo(-8.2 - d, endYIn, -8.2 - d - rIn, endYIn);
      // Flat bottom edge to internal divider
      paverShape.lineTo(-10.85, endYIn);
      // Shared internal divider up along X = -10.85
      paverShape.lineTo(-10.85, -45.8);
      // Shared internal divider west along y = -45.8
      paverShape.lineTo(-49.5 + d, -45.8);
      paverShape.lineTo(-49.5 + d, -43.2 - d);
      paverShape.closePath();

      // 3. West Grass Lawn Inset Shape - Outer / Lower portion
      grassShape.moveTo(-49.5 + d, -45.8);
      grassShape.lineTo(-10.85, -45.8);
      // Shared internal divider down along X = -10.85
      grassShape.lineTo(-10.85, endYIn);
      // Flat bottom edge to outer corner fillet
      grassShape.lineTo(-13.5 + d + rIn, endYIn);
      // Outer corner fillet
      grassShape.quadraticCurveTo(-13.5 + d, endYIn, -13.5 + d, endYIn + rIn);
      grassShape.lineTo(-13.5 + d, -49.2);
      grassShape.quadraticCurveTo(-13.5 + d, -48.0 + d, -14.7 + d, -48.0 + d);
      grassShape.lineTo(-49.5 + d, -48.0 + d);
      grassShape.lineTo(-49.5 + d, -45.8);
      grassShape.closePath();
    } else {
      // 1. Unified East Curb Perimeter (Square end with gentle rounded corners)
      curbShape.moveTo(49.5, -43.2);
      curbShape.lineTo(10.0, -43.2);
      curbShape.quadraticCurveTo(8.2, -43.2, 8.2, -45.0);
      curbShape.lineTo(8.2, endY + rCorner);
      // Inner rounded corner
      curbShape.quadraticCurveTo(8.2, endY, 8.2 + rCorner, endY);
      // Straight horizontal flat bottom edge (bo vuông)
      curbShape.lineTo(13.5 - rCorner, endY);
      // Outer rounded corner
      curbShape.quadraticCurveTo(13.5, endY, 13.5, endY + rCorner);
      curbShape.lineTo(13.5, -49.2);
      curbShape.quadraticCurveTo(13.5, -48.0, 14.7, -48.0);
      curbShape.lineTo(49.5, -48.0);
      curbShape.lineTo(49.5, -43.2);
      curbShape.closePath();

      // 2. East Paver (Sidewalk) Inset Shape - Inner / Upper portion
      paverShape.moveTo(49.5 - d, -43.2 - d);
      paverShape.lineTo(10.0, -43.2 - d);
      paverShape.quadraticCurveTo(8.2 + d, -43.2 - d, 8.2 + d, -45.0);
      paverShape.lineTo(8.2 + d, endYIn + rIn);
      // Inner corner fillet
      paverShape.quadraticCurveTo(8.2 + d, endYIn, 8.2 + d + rIn, endYIn);
      // Flat bottom edge to internal divider
      paverShape.lineTo(10.85, endYIn);
      // Shared internal divider up along X = 10.85
      paverShape.lineTo(10.85, -45.8);
      // Shared internal divider east along y = -45.8
      paverShape.lineTo(49.5 - d, -45.8);
      paverShape.lineTo(49.5 - d, -43.2 - d);
      paverShape.closePath();

      // 3. East Grass Lawn Inset Shape - Outer / Lower portion
      grassShape.moveTo(49.5 - d, -45.8);
      grassShape.lineTo(10.85, -45.8);
      // Shared internal divider down along X = 10.85
      grassShape.lineTo(10.85, endYIn);
      // Flat bottom edge to outer corner fillet
      grassShape.lineTo(13.5 - d - rIn, endYIn);
      // Outer corner fillet
      grassShape.quadraticCurveTo(13.5 - d, endYIn, 13.5 - d, endYIn + rIn);
      grassShape.lineTo(13.5 - d, -49.2);
      grassShape.quadraticCurveTo(13.5 - d, -48.0 + d, 14.7 - d, -48.0 + d);
      grassShape.lineTo(49.5 - d, -48.0 + d);
      grassShape.lineTo(49.5 - d, -45.8);
      grassShape.closePath();
    }

    // A. Concrete & Granite Curb Extrusion (Single unified perimeter)
    const curbGeo = new THREE.ExtrudeGeometry(curbShape, {
      depth: curbH,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.03
    });
    curbGeo.rotateX(-Math.PI / 2);
    const curb = new THREE.Mesh(curbGeo, this.graniteCurbMat);
    curb.position.set(0, 0, 0);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);

    // B. High-Fidelity Interlocking Brick Paver Surface
    const paverGeo = new THREE.ShapeGeometry(paverShape);
    this._applyWorldUV(paverGeo, 2.0);
    paverGeo.rotateX(-Math.PI / 2);
    const paverMesh = new THREE.Mesh(paverGeo, this.sidewalkPaverMat);
    paverMesh.position.set(0, 0.222, 0); // elevated cleanly above curb top
    paverMesh.receiveShadow = true;
    group.add(paverMesh);

    // C. Lush Green Grass Bed Top
    const grassGeo = new THREE.ShapeGeometry(grassShape);
    this._applyWorldUV(grassGeo, 0.8);
    grassGeo.rotateX(-Math.PI / 2);
    const grassMesh = new THREE.Mesh(grassGeo, this.islandGrassMat);
    grassMesh.position.set(0, 0.224, 0); // elevated cleanly above curb top and flush with paver
    grassMesh.receiveShadow = true;
    group.add(grassMesh);

    // D. Yellow Tactile Paving Strip (Gạch xúc giác dẫn hướng)
    const tactileStrip = this._createTactileGuideStrip(isWest);
    tactileStrip.position.set(0, 0.228, 0);
    group.add(tactileStrip);

    return group;
  }

  /**
   * Cast-iron storm drainage grate
   */
  _createStormDrain() {
    const group = new THREE.Group();

    // Grate frame
    const frameGeo = new THREE.BoxGeometry(0.95, 0.04, 1.4);
    const frame = new THREE.Mesh(frameGeo, this.drainGrateMat);
    group.add(frame);

    // Slotted drainage bars
    for (let s = -0.55; s <= 0.55; s += 0.16) {
      const slotGeo = new THREE.BoxGeometry(0.8, 0.05, 0.06);
      const slot = new THREE.Mesh(slotGeo, this.drainGrateMat);
      slot.position.set(0, 0.01, s);
      group.add(slot);
    }

    return group;
  }

  /**
   * Segmented yellow/black rubber speed ramp
   */
  _createSpeedBump(lengthX) {
    const group = new THREE.Group();
    const segW = 0.5;
    const numSegs = Math.floor(lengthX / segW);
    const startX = -((numSegs - 1) * segW) / 2;

    for (let i = 0; i < numSegs; i++) {
      const mat = (i % 2 === 0) ? this.speedBumpYellowMat : this.speedBumpBlackMat;
      const segGeo = new THREE.CylinderGeometry(0.24, 0.24, segW - 0.04, 8, 1, false, 0, Math.PI);
      segGeo.rotateZ(Math.PI / 2);
      segGeo.scale(1, 0.35, 1);

      const seg = new THREE.Mesh(segGeo, mat);
      seg.position.set(startX + i * segW, 0.02, 0);
      group.add(seg);
    }

    return group;
  }

  /**
   * Crisp white edge/shoulder lines defining the Central Boulevard and North road
   * Gives the digital twin refined civil engineering road details ("chi tiết mặt đường")
   */
  _createRoadwayEdgeLines() {
    const group = new THREE.Group();
    group.name = 'roadway_edge_markings';

    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    const addLine = (x, z1, z2, isX = false, w = 0.16) => {
      const len = Math.abs(z2 - z1);
      const geo = isX
        ? new THREE.PlaneGeometry(len, w)
        : new THREE.PlaneGeometry(w, len);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, edgeMat);
      if (isX) {
        m.position.set((z1 + z2) / 2, 0.035, x);
      } else {
        m.position.set(x, 0.035, (z1 + z2) / 2);
      }
      group.add(m);
    };

    // User requirement: "bỏ các vạch kẻ đường đi"
    return group;
  }



  /**
   * Continuous Yellow Tactile Paving Ribbon (Gạch xúc giác dẫn hướng)
   * Turns 90 degrees with the sidewalk from the gate road onto the front forecourt
   */
  _createTactileGuideStrip(isWest = true) {
    const shape = new THREE.Shape();
    const tw = 0.36; // 36cm wide tactile paving tile strip
    const htw = tw / 2; // 0.18m half width

    if (isWest) {
      const centerX = -9.5;
      const centerY = -44.5;

      shape.moveTo(-49.0, centerY + htw);
      shape.lineTo(centerX + htw, centerY + htw);
      shape.lineTo(centerX + htw, -58.5);
      shape.lineTo(centerX - htw, -58.5);
      shape.lineTo(centerX - htw, centerY - htw);
      shape.lineTo(-49.0, centerY - htw);
      shape.closePath();
    } else {
      const centerX = 9.5;
      const centerY = -44.5;

      shape.moveTo(49.0, centerY + htw);
      shape.lineTo(centerX - htw, centerY + htw);
      shape.lineTo(centerX - htw, -58.5);
      shape.lineTo(centerX + htw, -58.5);
      shape.lineTo(centerX + htw, centerY - htw);
      shape.lineTo(49.0, centerY - htw);
      shape.closePath();
    }

    const geo = new THREE.ShapeGeometry(shape);
    this._applyWorldUV(geo, 3.2);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.tactileYellowMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Generates isometric world UV coordinates for ShapeGeometry
   * Guarantees zero distortion and uniform paver size across all spans and angles
   */
  _applyWorldUV(geometry, scale = 2.0) {
    const pos = geometry.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = y * scale;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.uvsNeedUpdate = true;
  }
}

