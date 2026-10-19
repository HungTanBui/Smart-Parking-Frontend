import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * LandscapeBuilder - Curbs, Grass Medians, Planter Islands, Low-poly Trees, and Street Lamps
 * Matches User Reference Photos 1 & 3:
 * - Green medians running down the center of each parking bay with concrete curbs
 * - Semicircular / rounded planter islands at the ends of rows with shade trees
 * - Modern dual-head / single-head street light poles
 * - Perimeter boundary hedges & security fence
 */
export class LandscapeBuilder {
  constructor(materials) {
    this.materials = materials;
    this._initMaterials();
  }

  _initMaterials() {
    const grassTex = TextureGenerator.createGrassTexture(512, 512);
    grassTex.repeat.set(8, 2);

    this.grassMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorGrass || 0x2e6024,
      map: grassTex,
      roughness: 0.78,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5
    });

    this.curbMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCurb || 0xd1d5db,
      roughness: 0.65,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 1.5
    });

    this.treeTrunkMat = new THREE.MeshStandardMaterial({
      color: 0x4a3728,
      roughness: 0.85,
      metalness: 0.02
    });

    this.treeFoliageMat = new THREE.MeshStandardMaterial({
      color: 0x2d6a2e,
      roughness: 0.68,
      metalness: 0.06
    });

    this.treeFoliageMat2 = new THREE.MeshStandardMaterial({
      color: 0x3d7e35,
      roughness: 0.72,
      metalness: 0.04
    });

    this.fenceMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.45,
      metalness: 0.65
    });
  }

  /**
   * Builds all landscaping elements for the outdoor lot
   * @param {Object} lotConfig
   */
  buildLandscape(lotConfig) {
    const group = new THREE.Group();
    group.name = 'outdoor_landscape_system';

    const { zones, dimensions } = lotConfig;

    // 1. Center grass median & curbs under each zone's T-canopy
    zones.forEach((zone) => {
      const medianGroup = this._createZoneMedian(zone);
      group.add(medianGroup);

      // 2. End-cap planter islands with shade trees (West & East ends of each double row)
      const westEndIsland = this._createEndCapIsland(-18.4, zone.zCenter, 'W');
      group.add(westEndIsland);

      const eastEndIsland = this._createEndCapIsland(18.4, zone.zCenter, 'E');
      group.add(eastEndIsland);
    });

    // 3. Perimeter fence and boundary green hedge
    const perimeterGroup = this._createPerimeterEnclosure(dimensions.width, dimensions.depth);
    group.add(perimeterGroup);

    // 4. Street light poles along perimeter driving aisles
    const streetLampsGroup = this._createStreetLamps();
    group.add(streetLampsGroup);

    return group;
  }

  /**
   * Grass median with concrete curb border down the center spine of a zone
   */
  _createZoneMedian(zone) {
    const group = new THREE.Group();
    const lenX = zone.canopyLength; // 34m
    const widthZ = 1.6; // 1.6m median width
    const curbH = 0.16;

    // A. Concrete Curb Border (Box with height 0.16)
    const curbGeo = new THREE.BoxGeometry(lenX, curbH, widthZ);
    const curb = new THREE.Mesh(curbGeo, this.curbMat);
    curb.position.set(0, curbH / 2, zone.zCenter);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);

    // B. Grass filling top surface
    const grassGeo = new THREE.PlaneGeometry(lenX - 0.2, widthZ - 0.2);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(grassGeo, this.grassMat);
    grass.position.set(0, curbH + 0.01, zone.zCenter);
    grass.receiveShadow = true;
    group.add(grass);

    return group;
  }

  /**
   * Planter island at the end of each double-bay row with grass, shrubs, and a tree
   * Matches Photo 1 & Photo 3
   */
  _createEndCapIsland(x, z, side = 'W') {
    const group = new THREE.Group();
    const radius = 2.2;
    const curbH = 0.22;

    // Semicircular / rounded planter curb
    const islandGeo = new THREE.CylinderGeometry(radius, radius, curbH, 16);
    const island = new THREE.Mesh(islandGeo, this.curbMat);
    island.position.set(x, curbH / 2, z);
    island.castShadow = true;
    island.receiveShadow = true;
    group.add(island);

    // Top grass circle
    const grassGeo = new THREE.CircleGeometry(radius - 0.2, 16);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(grassGeo, this.grassMat);
    grass.position.set(x, curbH + 0.01, z);
    grass.receiveShadow = true;
    group.add(grass);

    // Manicured shade tree (Photo 1)
    const tree = this._createTree(1.8 + Math.random() * 0.4);
    tree.position.set(x, curbH, z);
    group.add(tree);

    return group;
  }

  /**
   * Procedural low-poly shade tree (trunk + layered foliage clusters)
   */
  _createTree(scale = 2.0) {
    const group = new THREE.Group();

    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.12 * scale, 0.18 * scale, 1.8 * scale, 8);
    const trunk = new THREE.Mesh(trunkGeo, this.treeTrunkMat);
    trunk.position.set(0, 0.9 * scale, 0);
    trunk.castShadow = true;
    group.add(trunk);

    // Layered foliage spheres
    const foliageMat = Math.random() > 0.5 ? this.treeFoliageMat : this.treeFoliageMat2;

    // Main canopy crown
    const crownGeo = new THREE.DodecahedronGeometry(1.2 * scale, 1);
    const crown = new THREE.Mesh(crownGeo, foliageMat);
    crown.position.set(0, 2.3 * scale, 0);
    crown.castShadow = true;
    group.add(crown);

    // Secondary sub-clusters for natural canopy silhouette
    const subGeo = new THREE.DodecahedronGeometry(0.85 * scale, 1);

    const sub1 = new THREE.Mesh(subGeo, foliageMat);
    sub1.position.set(0.45 * scale, 2.7 * scale, 0.2 * scale);
    sub1.castShadow = true;
    group.add(sub1);

    const sub2 = new THREE.Mesh(subGeo, foliageMat);
    sub2.position.set(-0.4 * scale, 2.1 * scale, -0.3 * scale);
    sub2.castShadow = true;
    group.add(sub2);

    return group;
  }

  /**
   * Street light poles along perimeter drive lanes
   */
  _createStreetLamps() {
    const group = new THREE.Group();
    group.name = 'outdoor_street_lamps';

    // Position street lamps along the perimeter aisles
    const lampCoords = [
      // West perimeter aisle (X = -22.5)
      { x: -22.5, z: -38.0 },
      { x: -22.5, z: -19.0 },
      { x: -22.5, z: 0.0 },
      { x: -22.5, z: 19.0 },
      { x: -22.5, z: 38.0 },

      // East perimeter aisle (X = 22.5)
      { x: 22.5, z: -38.0 },
      { x: 22.5, z: -19.0 },
      { x: 22.5, z: 0.0 },
      { x: 22.5, z: 19.0 },
      { x: 22.5, z: 38.0 },

      // North perimeter road (Z = -44.0)
      { x: -10.0, z: -44.0 },
      { x: 10.0, z: -44.0 }
    ];

    lampCoords.forEach((coord) => {
      const lamp = this.createLampPost(6.4);
      lamp.position.set(coord.x, 0, coord.z);
      group.add(lamp);
    });

    return group;
  }

  createLampPost(height = 6.4) {
    const group = new THREE.Group();
    group.name = 'outdoor_dual_curved_lamp';

    const poleMat = new THREE.MeshStandardMaterial({
      color: COLORS.lampPost || 0xd4d8dd,
      metalness: 0.85,
      roughness: 0.22
    });

    const emitterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff6e6,
      emissiveIntensity: 0.2,
      roughness: 0.05
    });

    // 1. Base Plate & Collar
    const basePlateGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.035, 16);
    const basePlate = new THREE.Mesh(basePlateGeo, poleMat);
    basePlate.position.y = 0.018;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    group.add(basePlate);

    const baseCollarGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.12, 16);
    const baseCollar = new THREE.Mesh(baseCollarGeo, poleMat);
    baseCollar.position.y = 0.07;
    baseCollar.castShadow = true;
    group.add(baseCollar);

    // 2. Tapered Mast
    const mastH = height - 1.1;
    const poleGeo = new THREE.CylinderGeometry(0.048, 0.075, mastH, 16);
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    poleMesh.position.y = mastH / 2 + 0.12;
    poleMesh.castShadow = true;
    group.add(poleMesh);

    // Junction
    const junctionY = mastH + 0.12;
    const junctionGeo = new THREE.CylinderGeometry(0.052, 0.048, 0.10, 16);
    const junction = new THREE.Mesh(junctionGeo, poleMat);
    junction.position.y = junctionY + 0.05;
    junction.castShadow = true;
    group.add(junction);

    // 3. Twin Curved Arms
    [-1, 1].forEach((dir) => {
      const p0 = new THREE.Vector3(0, junctionY + 0.08, dir * 0.02);
      const p1 = new THREE.Vector3(0, junctionY + 0.38, dir * 0.16);
      const p2 = new THREE.Vector3(0, junctionY + 0.72, dir * 0.48);
      const p3 = new THREE.Vector3(0, junctionY + 0.96, dir * 0.90);
      const p4 = new THREE.Vector3(0, junctionY + 1.02, dir * 1.30);
      const p5 = new THREE.Vector3(0, junctionY + 0.95, dir * 1.55);

      const armCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4, p5]);
      const armGeo = new THREE.TubeGeometry(armCurve, 28, 0.028, 12, false);
      const armMesh = new THREE.Mesh(armGeo, poleMat);
      armMesh.castShadow = true;
      group.add(armMesh);

      // 4. Head
      const headGroup = new THREE.Group();
      headGroup.position.set(0, junctionY + 0.94, dir * 1.58);
      headGroup.rotation.x = dir * 0.09;

      const bodyW = 0.18;
      const bodyH = 0.065;
      const bodyL = 0.48;
      const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyL);
      const bodyMesh = new THREE.Mesh(bodyGeo, poleMat);
      bodyMesh.position.set(0, 0, dir * (bodyL / 2));
      bodyMesh.castShadow = true;
      headGroup.add(bodyMesh);

      const topDomeGeo = new THREE.CylinderGeometry(bodyW * 0.42, bodyW * 0.5, bodyL, 12);
      topDomeGeo.rotateX(Math.PI / 2);
      const topDome = new THREE.Mesh(topDomeGeo, poleMat);
      topDome.position.set(0, bodyH * 0.4, dir * (bodyL / 2));
      topDome.castShadow = true;
      headGroup.add(topDome);

      const noseGeo = new THREE.SphereGeometry(bodyW / 2, 12, 12);
      noseGeo.scale(1, 0.6, 1.2);
      const nose = new THREE.Mesh(noseGeo, poleMat);
      nose.position.set(0, 0, dir * (bodyL + 0.02));
      nose.castShadow = true;
      headGroup.add(nose);

      const collarGeo = new THREE.CylinderGeometry(0.038, 0.046, 0.12, 12);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, poleMat);
      collar.position.set(0, 0, -dir * 0.04);
      headGroup.add(collar);

      const lensW = bodyW * 0.78;
      const lensL = bodyL * 0.76;
      const lensGeo = new THREE.PlaneGeometry(lensW, lensL);
      lensGeo.rotateX(Math.PI / 2);
      const lensMesh = new THREE.Mesh(lensGeo, emitterMat);
      lensMesh.position.set(0, -bodyH / 2 - 0.002, dir * (bodyL / 2));
      headGroup.add(lensMesh);

      group.add(headGroup);
    });

    return group;
  }

  /**
   * Perimeter boundary hedges and perimeter security railing
   */
  _createPerimeterEnclosure(lotW, lotD) {
    const group = new THREE.Group();
    const halfW = lotW / 2; // 33m
    const minZ = -48;
    const maxZ = 56;
    const depth = maxZ - minZ; // 104m
    const centerZ = (minZ + maxZ) / 2; // 4m

    // Green hedge strip along North, West, East edges
    const hedgeMat = this.treeFoliageMat;
    const hedgeH = 1.35;
    const hedgeW = 1.0;

    // North hedge
    const northHedgeGeo = new THREE.BoxGeometry(lotW + 2, hedgeH, hedgeW);
    const northHedge = new THREE.Mesh(northHedgeGeo, hedgeMat);
    northHedge.position.set(0, hedgeH / 2, minZ);
    northHedge.castShadow = true;
    group.add(northHedge);

    // West hedge
    const westHedgeGeo = new THREE.BoxGeometry(hedgeW, hedgeH, depth);
    const westHedge = new THREE.Mesh(westHedgeGeo, hedgeMat);
    westHedge.position.set(-halfW, hedgeH / 2, centerZ);
    westHedge.castShadow = true;
    group.add(westHedge);

    // East hedge
    const eastHedgeGeo = new THREE.BoxGeometry(hedgeW, hedgeH, depth);
    const eastHedge = new THREE.Mesh(eastHedgeGeo, hedgeMat);
    eastHedge.position.set(halfW, hedgeH / 2, centerZ);
    eastHedge.castShadow = true;
    group.add(eastHedge);

    return group;
  }
}
