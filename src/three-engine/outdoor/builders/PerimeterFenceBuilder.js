import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * PerimeterFenceBuilder - High-Security Campus Perimeter Fence
 * Encloses the entire outdoor solar campus facility with:
 * - Square dark steel posts with pyramid caps spaced every 3m
 * - Concrete foundation curb along base
 * - Dual horizontal structural rails (top & bottom)
 * - Welded wire security mesh infill panels
 */
export class PerimeterFenceBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Dark structural steel for posts and rails
    this.postMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.55
    });

    // 2. Concrete footing curb
    this.footingMat = new THREE.MeshStandardMaterial({
      color: 0x788290,
      roughness: 0.78,
      metalness: 0.05
    });

    // 3. Welded wire security mesh panel
    const wireTex = TextureGenerator.createWireFenceTexture(256, 256);
    wireTex.repeat.set(3, 2);
    this.meshMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wireTex,
      transparent: true,
      opacity: 0.82,
      roughness: 0.45,
      metalness: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const postW = 0.08;
    const fenceHeight = 2.1;
    this.postGeo = new THREE.BoxGeometry(postW, fenceHeight, postW);
    this.capGeo = new THREE.ConeGeometry(postW * 0.75, 0.06, 4);
    this.capGeo.rotateY(Math.PI / 4);
  }

  /**
   * Builds the complete perimeter fence around the campus
   */
  buildPerimeterFence() {
    const group = new THREE.Group();
    group.name = 'campus_perimeter_fence_system';

    const fenceSegments = [
      // 1. North perimeter (behind North parking row)
      { p1: { x: -49.5, z: -53.5 }, p2: { x: 49.5, z: -53.5 } },

      // 2. West perimeter (outer West boundary)
      { p1: { x: -49.5, z: -53.5 }, p2: { x: -49.5, z: 48.0 } },

      // 3. East perimeter (outer East boundary)
      { p1: { x: 49.5, z: -53.5 }, p2: { x: 49.5, z: 48.0 } },

      // 4. South-West wing (meeting West gate sidewalk)
      { p1: { x: -49.5, z: 48.0 }, p2: { x: -13.5, z: 48.0 } },

      // 5. South-East wing (meeting East gate sidewalk)
      { p1: { x: 13.5, z: 48.0 }, p2: { x: 49.5, z: 48.0 } }
    ];

    fenceSegments.forEach((seg, idx) => {
      const segGroup = this._createFenceSegment(seg.p1, seg.p2);
      segGroup.name = `fence_segment_${idx + 1}`;
      group.add(segGroup);
    });

    return group;
  }

  /**
   * Constructs a straight fence line from p1 to p2
   */
  _createFenceSegment(p1, p2) {
    const group = new THREE.Group();

    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz); // Rotation angle around Y

    const midX = (p1.x + p2.x) / 2;
    const midZ = (p1.z + p2.z) / 2;

    const fenceHeight = 2.1;
    const footingH = 0.16;
    const footingW = 0.18;
    const postSpacing = 3.0;
    const numPosts = Math.max(2, Math.round(length / postSpacing) + 1);
    const actualStep = length / (numPosts - 1);

    // 1. Continuous Concrete Foundation Footing
    const footingGeo = new THREE.BoxGeometry(footingW, footingH, length);
    const footing = new THREE.Mesh(footingGeo, this.footingMat);
    footing.position.set(midX, footingH / 2, midZ);
    footing.rotation.y = angle;
    footing.receiveShadow = true;
    group.add(footing);

    // 2. Vertical Steel Posts along the segment
    for (let i = 0; i < numPosts; i++) {
      const t = i / (numPosts - 1);
      const px = p1.x + dx * t;
      const pz = p1.z + dz * t;

      const post = new THREE.Mesh(this.postGeo, this.postMat);
      post.position.set(px, fenceHeight / 2 + footingH * 0.5, pz);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(this.capGeo, this.postMat);
      cap.position.set(px, fenceHeight + footingH * 0.5 + 0.03, pz);
      cap.castShadow = false;
      group.add(cap);
    }

    // 3. Top and Bottom Horizontal Rails
    const railW = 0.05;
    const topRailY = fenceHeight + footingH * 0.5 - 0.06;
    const botRailY = footingH + 0.08;

    const topRailGeo = new THREE.BoxGeometry(railW, railW, length);
    const topRail = new THREE.Mesh(topRailGeo, this.postMat);
    topRail.position.set(midX, topRailY, midZ);
    topRail.rotation.y = angle;
    topRail.castShadow = false;
    group.add(topRail);

    const botRailGeo = new THREE.BoxGeometry(railW, railW, length);
    const botRail = new THREE.Mesh(botRailGeo, this.postMat);
    botRail.position.set(midX, botRailY, midZ);
    botRail.rotation.y = angle;
    botRail.castShadow = false;
    group.add(botRail);

    // 4. Welded Wire Mesh Infill Panels
    const meshH = topRailY - botRailY;
    const meshGeo = new THREE.PlaneGeometry(meshH, length);
    // Align plane vertically along fence segment
    meshGeo.rotateZ(-Math.PI / 2);
    meshGeo.rotateY(Math.PI / 2);

    const mesh = new THREE.Mesh(meshGeo, this.meshMat);
    mesh.position.set(midX, botRailY + meshH / 2, midZ);
    mesh.rotation.y = angle;
    group.add(mesh);

    return group;
  }
}
