import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.diagonal.js';
import {
  DIAGONAL_BLOCKS,
  DIAGONAL_TAN,
  MID_ISLAND_SPINE_X,
  MID_ISLAND_WIDTH_X,
  ROW_OUTER_SPINE_X
} from '../data/diagonalLotConfig.js';

/**
 * DiagonalPavementBuilder - Dựng kết cấu hạ tầng đặc trưng của Bãi Đỗ Xe Xếp Chéo:
 * 1. Khối đế bê tông Panorama nguyên khối dày 3.5m (116m × 92m × 3.5m)
 * 2. Đảo cây hình bình hành vát chéo 36° (Parallelogram Planter Islands) nằm xen giữa các cụm 6 ô đỗ
 * 3. Đảo mũi tàu vát chéo bo vỉa sơn ĐỎ (Red-Curbed Angled Nose Islands) ở hai đầu mỗi dãy (khớp ảnh mẫu)
 * 4. Quảng trường dịch vụ & đi bộ trung tâm phía Nam (nằm giữa Cổng Vào Tây và Cổng Ra Đông)
 * 5. Dải bồn cỏ cảnh quan bao quanh chu vi Bắc, Đông, Tây
 */
export class DiagonalPavementBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Macro concrete/asphalt floor map (2048x2048)
    const macroTex = TextureGenerator.createRealisticConcreteMacroTexture(2048, 2048);
    macroTex.wrapS = THREE.ClampToEdgeWrapping;
    macroTex.wrapT = THREE.ClampToEdgeWrapping;
    macroTex.anisotropy = 8;

    // 2. Micro stone & sand aggregate roughness/bump map
    const roughnessTex = TextureGenerator.createConcreteRoughnessTexture(512, 512);
    roughnessTex.repeat.set(32, 32);
    roughnessTex.wrapS = THREE.RepeatWrapping;
    roughnessTex.wrapT = THREE.RepeatWrapping;
    roughnessTex.anisotropy = 8;

    this.realisticAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: macroTex,
      roughnessMap: roughnessTex,
      bumpMap: roughnessTex,
      bumpScale: 0.002,
      roughness: 0.72,
      metalness: 0.04
    });

    // 3. Standard concrete curb material (cho đảo cây hình bình hành giữa dãy)
    const concreteWallTex = TextureGenerator.createWallTexture(512, 256);
    concreteWallTex.repeat.set(6, 1);
    this.curbMat = new THREE.MeshStandardMaterial({
      color: COLORS.diagonalCurb || 0xd6dae0,
      map: concreteWallTex,
      roughness: 0.72,
      metalness: 0.05
    });

    // 4. White-painted nose curb material (bo vỉa màu TRẮNG ở đầu mỗi dãy theo yêu cầu người dùng)
    this.redCurbMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: concreteWallTex,
      roughness: 0.62,
      metalness: 0.05
    });

    // 5. Planter island grass & mulch bed material
    const islandGrassTex = TextureGenerator.createGrassTexture(512, 512);
    islandGrassTex.repeat.set(0.18, 0.18);
    islandGrassTex.wrapS = THREE.RepeatWrapping;
    islandGrassTex.wrapT = THREE.RepeatWrapping;
    this.islandGrassMat = new THREE.MeshStandardMaterial({
      color: COLORS.diagonalGrass || 0x4d8a2c,
      map: islandGrassTex,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2.0,
      polygonOffsetUnits: -2.0
    });

    // 6. Architectural concrete podium foundation material (4 mặt đứng của khối bê tông 3.5m)
    const plinthWallTex = TextureGenerator.createWallTexture(512, 256);
    plinthWallTex.repeat.set(16, 1);
    this.podiumPlinthMat = new THREE.MeshStandardMaterial({
      color: COLORS.diagonalPodiumWall || 0x3d434d,
      map: plinthWallTex,
      roughness: 0.75,
      metalness: 0.08
    });

    // 7. Sidewalk interlocking brick paver material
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

    // 8. Yellow tactile warning paving strip
    this.tactileYellowTex = TextureGenerator.createTactilePaverTexture(512, 512);
    this.tactileYellowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tactileYellowTex,
      roughness: 0.60,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -3.0,
      polygonOffsetUnits: -3.0
    });

    // 9. Granite curb stone for promenade edges
    this.graniteCurbTex = TextureGenerator.createGraniteCurbTexture(512, 128);
    this.graniteCurbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.graniteCurbTex,
      roughness: 0.72,
      metalness: 0.06
    });
  }

  buildPavement(lotConfig) {
    const group = new THREE.Group();
    group.name = 'diagonal_pavement_system';

    const { dimensions } = lotConfig;

    // 1. Khối đế bê tông Panorama nguyên khối dày 3.5m (116m × 92m × 3.5m)
    const blockW = dimensions.lotWidth || 116;
    const blockD = dimensions.lotDepth || 92;
    const slabH = 3.5;
    const blockGeo = new THREE.BoxGeometry(blockW, slabH, blockD);

    const blockMaterials = [
      this.podiumPlinthMat,     // +X (East wall)
      this.podiumPlinthMat,     // -X (West wall)
      this.realisticAsphaltMat, // +Y (Top deck)
      this.podiumPlinthMat,     // -Y (Bottom)
      this.podiumPlinthMat,     // +Z (South wall)
      this.podiumPlinthMat      // -Z (North wall)
    ];

    const blockMesh = new THREE.Mesh(blockGeo, blockMaterials);
    blockMesh.position.set(0, -slabH / 2, dimensions.slabCenterZ || 0.0);
    blockMesh.receiveShadow = true;
    blockMesh.castShadow = true;
    group.add(blockMesh);

    // 2. Đảo cây hình bình hành (Mid-Row Parallelogram Islands) & Đảo mũi tàu bo vỉa đỏ (Red-Curbed Nose Islands)
    DIAGONAL_BLOCKS.forEach((block) => {
      // 2a. Hai đảo cây hình bình hành vát 36° nằm xen giữa 3 cụm ô đỗ trong mỗi dãy
      MID_ISLAND_SPINE_X.forEach((spineX) => {
        group.add(this._createParallelogramIsland(spineX, MID_ISLAND_WIDTH_X, block));
      });

      // 2b. Hai đảo mũi tàu bo vỉa sơn ĐỎ ở đầu Tây (-33.60m) và đầu Đông (+33.60m) của mỗi dãy
      group.add(this._createRedCurbedNoseIsland('west', block));
      group.add(this._createRedCurbedNoseIsland('east', block));
    });

    // 3. Quảng trường Dịch vụ, EV & Đi bộ mặt tiền phía Nam (nằm giữa Cổng Vào Tây X=-45.5 và Cổng Ra Đông X=+45.5)
    group.add(this._createSouthCentralPromenade());

    // 4. Các dải đảo cỏ cảnh quan bao quanh biên Bắc, Tây và Đông
    group.add(this._createPerimeterLandscapedStrips());

    return group;
  }

  /**
   * Tạo Đảo Cây Hình Bình Hành (Parallelogram Planter Island) vát đúng góc 36° song song với vạch chuồng xe.
   * Note: trong Shape 2D trước khi rotateX(PI/2), trục Y của Shape ánh xạ thẳng vào trục +Z của World!
   */
  _createParallelogramIsland(spineX, widthX, block) {
    const group = new THREE.Group();
    const { spineZ, zMin, zMax, slantSign } = block;
    const curbH = 0.20;
    const padX = 0.22; // Khoảng lùi nhẹ khỏi vạch sơn trắng
    const padZ = 0.16;

    const z1 = zMin + padZ;
    const z2 = zMax - padZ;
    const hw = widthX / 2 - padX;

    const shift1 = (z1 - spineZ) * slantSign * DIAGONAL_TAN;
    const shift2 = (z2 - spineZ) * slantSign * DIAGONAL_TAN;

    const shape = new THREE.Shape();
    shape.moveTo(spineX - hw + shift1, z1);
    shape.lineTo(spineX + hw + shift1, z1);
    shape.lineTo(spineX + hw + shift2, z2);
    shape.lineTo(spineX - hw + shift2, z2);
    shape.closePath();

    const curbGeo = new THREE.ExtrudeGeometry(shape, {
      depth: curbH,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.03
    });
    curbGeo.rotateX(Math.PI / 2);

    const curbMesh = new THREE.Mesh(curbGeo, this.curbMat);
    curbMesh.position.y = curbH;
    curbMesh.castShadow = true;
    curbMesh.receiveShadow = true;
    group.add(curbMesh);

    // Lõi thảm cỏ hình bình hành bên trong bo vỉa
    const inset = 0.24;
    const gz1 = z1 + inset;
    const gz2 = z2 - inset;
    const ghw = hw - inset;
    const gShift1 = (gz1 - spineZ) * slantSign * DIAGONAL_TAN;
    const gShift2 = (gz2 - spineZ) * slantSign * DIAGONAL_TAN;

    const grassShape = new THREE.Shape();
    grassShape.moveTo(spineX - ghw + gShift1, gz1);
    grassShape.lineTo(spineX + ghw + gShift1, gz1);
    grassShape.lineTo(spineX + ghw + gShift2, gz2);
    grassShape.lineTo(spineX - ghw + gShift2, gz2);
    grassShape.closePath();

    const grassGeo = new THREE.ShapeGeometry(grassShape);
    grassGeo.rotateX(Math.PI / 2);
    const grassMesh = new THREE.Mesh(grassGeo, this.islandGrassMat);
    grassMesh.position.y = curbH + 0.032;
    grassMesh.receiveShadow = true;
    group.add(grassMesh);

    return group;
  }

  /**
   * Tạo Đảo Mũi Tàu Vát Chéo Bo Vỉa Sơn ĐỎ (Red-Curbed Angled Nose Island) ở hai đầu mỗi dãy:
   * - Cạnh trong vát chéo 36° ôm sát ô đỗ đầu tiên (Ô 01) hoặc ô cuối cùng (Ô 18).
   * - Đầu mũi hướng ra đại lộ được bo tròn và sơn màu ĐỎ cảnh báo giao thông đúng như ảnh chụp thực tế.
   */
  _createRedCurbedNoseIsland(side, block) {
    const group = new THREE.Group();
    const isWest = side === 'west';
    const { spineZ, zMin, zMax, slantSign } = block;
    const curbH = 0.22;
    const padZ = 0.16;

    const z1 = zMin + padZ;
    const z2 = zMax - padZ;
    const shift1 = (z1 - spineZ) * slantSign * DIAGONAL_TAN;
    const shift2 = (z2 - spineZ) * slantSign * DIAGONAL_TAN;

    const innerSpineX = isWest ? -(ROW_OUTER_SPINE_X + 0.22) : (ROW_OUTER_SPINE_X + 0.22);
    const xInner1 = innerSpineX + shift1;
    const xInner2 = innerSpineX + shift2;

    // Đỉnh mũi tàu vươn ra phía đại lộ (X = ±39.0m), bo góc mượt
    const outerX = isWest ? -39.0 : 39.0;
    const r = 1.15;

    const buildNoseShape = (inset = 0) => {
      const s = new THREE.Shape();
      const sgn = isWest ? -1 : 1;
      const xi1 = xInner1 + sgn * inset;
      const xi2 = xInner2 + sgn * inset;
      const xo = outerX - sgn * inset;
      const y1 = z1 + inset;
      const y2 = z2 - inset;
      const rc = Math.max(0.25, r - inset * 0.6);

      if (isWest) {
        s.moveTo(xi1, y1);
        s.lineTo(xo + rc, y1);
        s.quadraticCurveTo(xo, y1, xo, y1 + rc);
        s.lineTo(xo, y2 - rc);
        s.quadraticCurveTo(xo, y2, xo + rc, y2);
        s.lineTo(xi2, y2);
        s.closePath();
      } else {
        s.moveTo(xi1, y1);
        s.lineTo(xo - rc, y1);
        s.quadraticCurveTo(xo, y1, xo, y1 + rc);
        s.lineTo(xo, y2 - rc);
        s.quadraticCurveTo(xo, y2, xo - rc, y2);
        s.lineTo(xi2, y2);
        s.closePath();
      }
      return s;
    };

    const outerShape = buildNoseShape(0);
    const curbGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: curbH,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.03
    });
    curbGeo.rotateX(Math.PI / 2);

    const curbMesh = new THREE.Mesh(curbGeo, this.redCurbMat);
    curbMesh.position.y = curbH;
    curbMesh.castShadow = true;
    curbMesh.receiveShadow = true;
    group.add(curbMesh);

    const grassShape = buildNoseShape(0.28);
    const grassGeo = new THREE.ShapeGeometry(grassShape);
    grassGeo.rotateX(Math.PI / 2);
    const grassMesh = new THREE.Mesh(grassGeo, this.islandGrassMat);
    grassMesh.position.y = curbH + 0.032;
    grassMesh.receiveShadow = true;
    group.add(grassMesh);

    return group;
  }

  /**
   * Quảng trường Dịch vụ, Trạm sạc EV & Lối đi bộ trung tâm phía Nam
   * (Nằm tại X từ -38.8m đến +38.8m, Z từ +25.0m đến +43.0m, ngăn cách Cổng Vào Tây và Cổng Ra Đông)
   */
  _createSouthCentralPromenade() {
    const group = new THREE.Group();
    group.name = 'south_central_amenity_promenade';

    const w = 77.6; // X: -38.8 to +38.8
    const d = 17.6; // Z: +25.0 to +42.6
    const centerZ = 33.8;
    const curbH = 0.18;

    // 1. Khối nền đá granite bo viền quảng trường
    const baseGeo = new THREE.BoxGeometry(w, curbH, d);
    const baseMesh = new THREE.Mesh(baseGeo, this.graniteCurbMat);
    baseMesh.position.set(0, curbH / 2, centerZ);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    group.add(baseMesh);

    // 2. Mặt lát gạch đỏ đan xen (Interlocking Sidewalk Pavers)
    const paverGeo = new THREE.PlaneGeometry(w - 0.5, d - 0.5);
    paverGeo.rotateX(-Math.PI / 2);
    const paverMat = this.sidewalkPaverMat.clone();
    paverMat.map = this.sidewalkPaverTex.clone();
    paverMat.map.repeat.set(22, 5);
    paverMat.map.needsUpdate = true;
    const paverMesh = new THREE.Mesh(paverGeo, paverMat);
    paverMesh.position.set(0, curbH + 0.008, centerZ);
    paverMesh.receiveShadow = true;
    group.add(paverMesh);

    // 3. Dải gạch xúc giác màu vàng (Tactile Warning Strip) chạy dọc lối đi bộ mặt tiền (Z = 28.0m)
    const tactileGeo = new THREE.PlaneGeometry(w - 2.0, 0.48);
    tactileGeo.rotateX(-Math.PI / 2);
    const tactileMat = this.tactileYellowMat.clone();
    tactileMat.map = this.tactileYellowTex.clone();
    tactileMat.map.repeat.set(60, 1);
    tactileMat.map.needsUpdate = true;
    const tactileMesh = new THREE.Mesh(tactileGeo, tactileMat);
    tactileMesh.position.set(0, curbH + 0.015, 28.2);
    tactileMesh.receiveShadow = true;
    group.add(tactileMesh);

    // 4. Các bồn cỏ xanh tiểu cảnh đối xứng trên Quảng trường phía Nam (xen giữa 2 khu ghế ngồi mái che ở X = ±19.5m)
    const grassBeds = [
      { x: -32.5, z: 35.8, w: 9.5,  d: 9.2 }, // Thảm cỏ phía Tây cạnh Chỗ Nghỉ Tây (X = -19.5)
      { x: 0.0,   z: 35.8, w: 15.0, d: 9.2 }, // Thảm cỏ trung tâm
      { x: 32.5,  z: 35.8, w: 9.5,  d: 9.2 }  // Thảm cỏ phía Đông cạnh Chỗ Nghỉ Đông (X = +19.5)
    ];

    grassBeds.forEach((bed) => {
      const bCurbGeo = new THREE.BoxGeometry(bed.w + 0.3, 0.08, bed.d + 0.3);
      const bCurb = new THREE.Mesh(bCurbGeo, this.curbMat);
      bCurb.position.set(bed.x, curbH + 0.04, bed.z);
      group.add(bCurb);

      const bGrassGeo = new THREE.PlaneGeometry(bed.w, bed.d);
      bGrassGeo.rotateX(-Math.PI / 2);
      const bGrass = new THREE.Mesh(bGrassGeo, this.islandGrassMat);
      bGrass.position.set(bed.x, curbH + 0.085, bed.z);
      bGrass.receiveShadow = true;
      group.add(bGrass);
    });

    return group;
  }

  /**
   * Dải bồn cỏ cảnh quan dọc hàng rào Bắc, Tây và Đông (không đặt slot dọc viền để khác biệt hoàn toàn với bãi cũ)
   */
  _createPerimeterLandscapedStrips() {
    const group = new THREE.Group();
    group.name = 'perimeter_landscaped_strips';

    const strips = [
      // Bồn cỏ chạy dài sát hàng rào phía Bắc sau Tòa Nhà Xưởng (Z = -72.5m)
      { x: 0.0, z: -72.5, w: 96.0, d: 2.0 },
      // Bồn cỏ dọc biên Tây (X = -54.0m, phía ngoài các nhà nghỉ chân và đại lộ Tây)
      { x: -54.0, z: -15.5, w: 2.4, d: 112.0 },
      // Bồn cỏ dọc biên Đông (X = +54.0m, phía ngoài các nhà nghỉ chân và đại lộ Đông)
      { x: 54.0, z: -15.5, w: 2.4, d: 112.0 }
    ];

    strips.forEach((st) => {
      const curbGeo = new THREE.BoxGeometry(st.w, 0.20, st.d);
      const curbMesh = new THREE.Mesh(curbGeo, this.curbMat);
      curbMesh.position.set(st.x, 0.10, st.z);
      curbMesh.castShadow = true;
      curbMesh.receiveShadow = true;
      group.add(curbMesh);

      const grassGeo = new THREE.PlaneGeometry(st.w - 0.36, st.d - 0.36);
      grassGeo.rotateX(-Math.PI / 2);
      const grassMesh = new THREE.Mesh(grassGeo, this.islandGrassMat);
      grassMesh.position.set(st.x, 0.205, st.z);
      grassMesh.receiveShadow = true;
      group.add(grassMesh);
    });

    return group;
  }
}
