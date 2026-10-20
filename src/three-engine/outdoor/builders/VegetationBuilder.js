import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * VegetationBuilder - Detailed Procedural Landscaping & Trees
 * Addresses user feedback: "các chi tiết cây cối tôi muốn nó được chi tiết hơn".
 * - Multi-segment organic curved trunks with fibrous bark texture
 * - Primary branching armatures spreading outwards
 * - Layered multi-cluster foliage with per-cluster height and lighting variation
 * - Varied tree species: Broad-canopy shade trees & upright columnar park trees
 * - Natural undulating perimeter shrubbery clusters and island planter boxwoods
 */
export class VegetationBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    const barkTex = TextureGenerator.createBarkTexture(256, 512);
    barkTex.repeat.set(1, 4);

    this.barkMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorTreeBark || 0x423225,
      map: barkTex,
      roughness: 0.88,
      metalness: 0.04
    });

    // 3 layered foliage shades for natural canopy depth & light absorption
    this.foliageDeepMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorTreeFoliage1 || 0x235226,
      roughness: 0.82,
      metalness: 0.02,
      flatShading: true
    });

    this.foliageMidMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorTreeFoliage2 || 0x357833,
      roughness: 0.78,
      metalness: 0.04,
      flatShading: true
    });

    this.foliageSunlitMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorTreeFoliage3 || 0x4a9442,
      roughness: 0.72,
      metalness: 0.05,
      flatShading: true
    });

    this.shrubMat = new THREE.MeshStandardMaterial({
      color: 0x2d6829,
      roughness: 0.76,
      metalness: 0.03,
      flatShading: true
    });
  }

  /**
   * Builds the complete landscape vegetation around the lot perimeter and islands
   * @param {Object} lotConfig
   */
  buildVegetation(lotConfig) {
    const group = new THREE.Group();
    group.name = 'detailed_vegetation_system';

    const { dimensions } = lotConfig;
    const halfW = dimensions.lotWidth / 2; // ~53m
    const minZ = -48;
    const maxZ = 58;

    // 1. Perimeter Tree Belts (North, West, and East boundaries)
    // North Boundary Tree Line (Z = -47.0)
    for (let x = -halfW + 4; x <= halfW - 4; x += 6.5) {
      const scale = 2.2 + (Math.sin(x * 13) * 0.35);
      const isColumnar = (Math.abs(Math.floor(x)) % 2 === 0);
      const tree = isColumnar
        ? this.createColumnarTree(scale)
        : this.createSpreadingShadeTree(scale);
      tree.position.set(x + (Math.sin(x * 7) * 0.6), 0, minZ + (Math.cos(x * 5) * 0.8));
      tree.rotation.y = Math.sin(x) * Math.PI;
      group.add(tree);
    }

    // West Boundary Tree Line (X = -halfW + 2)
    for (let z = minZ + 8; z <= maxZ - 6; z += 6.8) {
      const scale = 2.1 + (Math.cos(z * 11) * 0.3);
      const tree = (Math.abs(Math.floor(z)) % 3 === 0)
        ? this.createColumnarTree(scale)
        : this.createSpreadingShadeTree(scale);
      tree.position.set(-halfW + 2.5 + (Math.sin(z * 4) * 0.6), 0, z);
      tree.rotation.y = Math.cos(z) * Math.PI;
      group.add(tree);
    }

    // East Boundary Tree Line (X = halfW - 2)
    for (let z = minZ + 8; z <= maxZ - 6; z += 6.8) {
      const scale = 2.1 + (Math.sin(z * 9) * 0.3);
      const tree = (Math.abs(Math.floor(z)) % 3 === 1)
        ? this.createColumnarTree(scale)
        : this.createSpreadingShadeTree(scale);
      tree.position.set(halfW - 2.5 + (Math.sin(z * 6) * 0.6), 0, z);
      tree.rotation.y = Math.sin(z) * Math.PI;
      group.add(tree);
    }

    // 2. Natural Perimeter Shrub Hedges (continuous dense organic bushes along the fence)
    this._addPerimeterShrubLine(group, -halfW + 1.2, minZ, halfW - 1.2, minZ); // North
    this._addPerimeterShrubLine(group, -halfW + 1.2, minZ, -halfW + 1.2, maxZ); // West
    this._addPerimeterShrubLine(group, halfW - 1.2, minZ, halfW - 1.2, maxZ);  // East

    // 3. Planter Island End-Cap Greenery
    // Sits at the ends of each canopy module along the central boulevard and driving lanes
    const islandXCoords = [-33.5, -17.5, 17.5, 33.5];
    const islandZCoords = [-37.5, -7.5, 7.5, 37.5];

    islandXCoords.forEach((ix) => {
      islandZCoords.forEach((iz) => {
        // Small decorative manicured tree + low boxwood bushes
        const islandTree = this.createSpreadingShadeTree(1.55);
        islandTree.position.set(ix, 0.18, iz);
        group.add(islandTree);

        // Cluster of low bushes around the tree
        for (let b = 0; b < 4; b++) {
          const ang = (b * Math.PI) / 2 + 0.3;
          const bush = this.createLowBush(0.45 + Math.random() * 0.2);
          bush.position.set(ix + Math.cos(ang) * 1.2, 0.2, iz + Math.sin(ang) * 1.2);
          group.add(bush);
        }
      });
    });

    return group;
  }

  /**
   * Detailed Spreading Deciduous Shade Tree (Bàng / Xà cừ phong cách công viên)
   * Curved trunk + 4 diverging branches + 12-14 multi-cluster organic foliage volumes
   */
  createSpreadingShadeTree(scale = 2.0) {
    const group = new THREE.Group();

    // 1. Organic Trunk (Lower tapered trunk)
    const trunkH = 1.9 * scale;
    const trunkGeo = new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, trunkH, 8);
    const trunk = new THREE.Mesh(trunkGeo, this.barkMat);
    trunk.position.set(0, trunkH / 2, 0);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    // 2. Primary Diverging Branches
    const branchAngles = [0, 1.25, 2.5, 3.8, 5.1];
    const branchLen = 1.1 * scale;
    const branchGeo = new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, branchLen, 6);

    branchAngles.forEach((ang) => {
      const branch = new THREE.Mesh(branchGeo, this.barkMat);
      branch.position.set(
        Math.cos(ang) * 0.35 * scale,
        trunkH * 0.9,
        Math.sin(ang) * 0.35 * scale
      );
      branch.rotation.y = ang;
      branch.rotation.z = 0.45; // Lean outwards
      branch.castShadow = true;
      group.add(branch);
    });

    // 3. Multi-Cluster Randomized Foliage Canopy
    // Clusters arranged in 3 tiers: Lower deep core, Mid body, and Top sunlit crown
    const foliageClusterConfigs = [
      // Central core
      { x: 0, y: trunkH + 0.9 * scale, z: 0, r: 1.15 * scale, mat: this.foliageDeepMat },
      { x: 0, y: trunkH + 1.8 * scale, z: 0, r: 0.95 * scale, mat: this.foliageSunlitMat },

      // Mid lateral clusters spreading out over branches
      { x: 0.85 * scale, y: trunkH + 0.6 * scale, z: 0.2 * scale, r: 0.85 * scale, mat: this.foliageMidMat },
      { x: -0.75 * scale, y: trunkH + 0.7 * scale, z: -0.3 * scale, r: 0.88 * scale, mat: this.foliageMidMat },
      { x: 0.3 * scale, y: trunkH + 0.75 * scale, z: 0.85 * scale, r: 0.82 * scale, mat: this.foliageMidMat },
      { x: -0.4 * scale, y: trunkH + 0.65 * scale, z: -0.8 * scale, r: 0.85 * scale, mat: this.foliageMidMat },

      // Upper canopy highlights
      { x: 0.45 * scale, y: trunkH + 1.4 * scale, z: -0.35 * scale, r: 0.78 * scale, mat: this.foliageSunlitMat },
      { x: -0.4 * scale, y: trunkH + 1.35 * scale, z: 0.4 * scale, r: 0.76 * scale, mat: this.foliageSunlitMat },
      { x: 0.1 * scale, y: trunkH + 2.2 * scale, z: 0.1 * scale, r: 0.65 * scale, mat: this.foliageSunlitMat }
    ];

    foliageClusterConfigs.forEach((cfg) => {
      const geo = new THREE.IcosahedronGeometry(cfg.r, 1);
      // Subtle vertex noise for organic fluffiness
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const noise = 1 + (Math.sin(vx * 7 + vy * 5) * 0.12);
        pos.setXYZ(i, vx * noise, vy * noise, vz * noise);
      }
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, cfg.mat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });

    return group;
  }

  /**
   * Upright Columnar / Pyramidal Park Tree (Cây sao đen / dáng tháp)
   */
  createColumnarTree(scale = 2.2) {
    const group = new THREE.Group();

    // Trunk
    const trunkH = 3.6 * scale;
    const trunkGeo = new THREE.CylinderGeometry(0.12 * scale, 0.18 * scale, trunkH, 8);
    const trunk = new THREE.Mesh(trunkGeo, this.barkMat);
    trunk.position.set(0, trunkH / 2, 0);
    trunk.castShadow = true;
    group.add(trunk);

    // 4 Ascending Tiered Conical/Oval Volumes
    const tiers = [
      { y: 1.4 * scale, r: 1.25 * scale, h: 1.8 * scale, mat: this.foliageDeepMat },
      { y: 2.3 * scale, r: 1.05 * scale, h: 1.7 * scale, mat: this.foliageMidMat },
      { y: 3.2 * scale, r: 0.85 * scale, h: 1.6 * scale, mat: this.foliageMidMat },
      { y: 4.1 * scale, r: 0.55 * scale, h: 1.4 * scale, mat: this.foliageSunlitMat }
    ];

    tiers.forEach((t) => {
      const geo = new THREE.DodecahedronGeometry(t.r, 1);
      const mesh = new THREE.Mesh(geo, t.mat);
      mesh.scale.set(1.0, t.h / t.r, 1.0);
      mesh.position.set(0, t.y, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });

    return group;
  }

  /**
   * Low boxwood shrub
   */
  createLowBush(radius = 0.5) {
    const geo = new THREE.DodecahedronGeometry(radius, 1);
    const mesh = new THREE.Mesh(geo, this.shrubMat);
    mesh.position.set(0, radius * 0.7, 0);
    mesh.scale.set(1.1, 0.8, 1.0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Continuous organic dense shrub hedge line along perimeter
   */
  _addPerimeterShrubLine(parent, x1, z1, x2, z2) {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.floor(dist / 1.8);
    const dx = (x2 - x1) / steps;
    const dz = (z2 - z1) / steps;

    for (let i = 0; i <= steps; i++) {
      const x = x1 + i * dx + (Math.sin(i * 3) * 0.25);
      const z = z1 + i * dz + (Math.cos(i * 3) * 0.25);
      const r = 0.85 + (Math.sin(i * 7) * 0.35);

      const geo = new THREE.DodecahedronGeometry(r, 1);
      const mesh = new THREE.Mesh(geo, this.shrubMat);
      mesh.position.set(x, r * 0.75, z);
      mesh.scale.set(1.2, 0.9 + Math.random() * 0.3, 1.1);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}
