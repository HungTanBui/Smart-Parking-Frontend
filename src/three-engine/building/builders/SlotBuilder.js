import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * SlotBuilder - High performance InstancedMesh parking bays, permanent white perimeter boundary frames,
 * concrete wheel-stops, and raycast-ready interactive status pads.
 */
export class SlotBuilder {
  constructor(materials) {
    this.materials = materials;
    this.colorMap = {
      available: new THREE.Color('#10b981'), // Green
      occupied: new THREE.Color('#ef4444'),  // Red
      reserved: new THREE.Color('#f59e0b'),  // Amber
      maintenance: new THREE.Color('#94a3b8'), // Silver/Slate Gray bảo trì rõ nét
      ev: new THREE.Color('#3b82f6'),        // Blue (Sạc EV đồng bộ legend)
      hover: new THREE.Color('#ffffff'),     // Bright White
      selected: new THREE.Color('#3b82f6')   // Vivid Blue
    };

    // 2. Vạch kẻ ô đỗ xe: 0xf0eee8, mảnh, hơi mờ
    this.whiteOutlineMat = new THREE.MeshBasicMaterial({
      color: this.materials.whiteMarking ? this.materials.whiteMarking.color : 0xf0eee8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });

    this.stallFrameGeo = this._createStallFrameGeometry(2.7, 5.2, 0.10);
    this.straightArrowGeo = this._createStraightArrowGeometry(0.26, 0.98, 0.66, 0.63);
    this.turnLeftArrowGeo = this._createTurnLeftArrowGeometry(1.3, 0.26, 0.66, 0.59);
    this.padMeshes = [];
    this.statusColorsVisible = false;
  }

  /**
   * Constructs an open U-shaped white stall boundary (side stripes + back stripe, NO front stripe)
   * Avoids turning parking bays into closed boxes ("kẻ ô") and matches outdoor parking lot standard.
   */
  _createStallFrameGeometry(width = 2.7, length = 5.2, lineWidth = 0.10) {
    const halfW = width / 2;
    const halfL = length / 2;

    // 1. Left stripe (divider line between stalls)
    const leftGeo = new THREE.PlaneGeometry(lineWidth, length);
    leftGeo.rotateX(-Math.PI / 2);
    leftGeo.translate(-halfW + lineWidth / 2, 0, 0);

    // 2. Right stripe (divider line between stalls)
    const rightGeo = new THREE.PlaneGeometry(lineWidth, length);
    rightGeo.rotateX(-Math.PI / 2);
    rightGeo.translate(halfW - lineWidth / 2, 0, 0);

    // 3. Back curb stripe (back limit line)
    const backGeo = new THREE.PlaneGeometry(width, lineWidth);
    backGeo.rotateX(-Math.PI / 2);
    backGeo.translate(0, 0, -halfL + lineWidth / 2);

    // NOTE: Bỏ front entrance stripe (NO front stripe) để tạo ô đỗ xe chữ U mở, không bị đóng hộp kín ("kẻ ô")
    return BufferGeometryUtils.mergeGeometries([leftGeo, rightGeo, backGeo]);
  }

  /**
   * Constructs straight directional pavement arrow geometry (centered, lay flat)
   */
  _createStraightArrowGeometry(shaftW = 0.38, shaftL = 1.4, headW = 0.95, headL = 0.9) {
    const shape = new THREE.Shape();
    const halfShaft = shaftW / 2;
    const halfHead = headW / 2;
    const totalL = shaftL + headL;
    const halfL = totalL / 2;

    shape.moveTo(-halfShaft, -halfL);
    shape.lineTo(halfShaft, -halfL);
    shape.lineTo(halfShaft, -halfL + shaftL);
    shape.lineTo(halfHead, -halfL + shaftL);
    shape.lineTo(0, halfL);
    shape.lineTo(-halfHead, -halfL + shaftL);
    shape.lineTo(-halfShaft, -halfL + shaftL);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  /**
   * Constructs 90-degree curved left-turn pavement arrow geometry (centered, lay flat)
   */
  _createTurnLeftArrowGeometry(radius = 1.3, shaftW = 0.38, headW = 0.95, headL = 0.85) {
    const shape = new THREE.Shape();
    const halfShaft = shaftW / 2;
    const halfHead = headW / 2;
    const rIn = radius - halfShaft;
    const rOut = radius + halfShaft;

    // Start at bottom of the curve: heading North (+Y)
    shape.moveTo(-halfShaft, -0.8);
    shape.lineTo(halfShaft, -0.8);
    shape.lineTo(halfShaft, 0);

    // Outer curve: arc around (-radius, 0) from angle 0 to angle PI/2
    shape.absarc(-radius, 0, rOut, 0, Math.PI / 2, false);

    // Arrowhead at top left (-radius, rOut) pointing West (-X)
    shape.lineTo(-radius, radius + halfHead);
    shape.lineTo(-radius - headL, radius);
    shape.lineTo(-radius, radius - halfHead);

    // Inner curve: arc around (-radius, 0) from angle PI/2 back to 0
    shape.absarc(-radius, 0, rIn, Math.PI / 2, 0, true);

    shape.lineTo(-halfShaft, 0);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.center();
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  /**
   * Builds the interactive slot pads, permanent white outline frames, and wheel stops
   */
  buildSlots(slots) {
    const count = slots.length;
    const group = new THREE.Group();
    group.name = 'slots_system';

    // 1. Permanent White Perimeter Outline Frame (InstancedMesh - 1 instance per slot)
    const outlineInstancedMesh = new THREE.InstancedMesh(this.stallFrameGeo, this.whiteOutlineMat, count);
    outlineInstancedMesh.name = 'slots_white_outlines';
    outlineInstancedMesh.receiveShadow = false;

    // 2. Interactive Slot Status Base Pad (Inside the white outline)
    const padGeo = new THREE.PlaneGeometry(2.36, 4.8);
    padGeo.rotateX(-Math.PI / 2); // Lay flat on floor

    const padMat = new THREE.MeshStandardMaterial({
      transparent: true,
      opacity: 0.35,
      roughness: 0.3,
      metalness: 0.1,
      depthWrite: false
    });

    const padInstancedMesh = new THREE.InstancedMesh(padGeo, padMat, count);
    padInstancedMesh.name = 'slots_interactive_mesh';
    padInstancedMesh.receiveShadow = false;
    padInstancedMesh.userData = { floorSlots: slots };
    this.padMeshes.push(padInstancedMesh);
    padInstancedMesh.material.opacity = this.statusColorsVisible ? 0.35 : 0;

    // 3. Concrete Wheel Stops (instanced curbs at back of each slot)
    const curbGeo = new THREE.BoxGeometry(1.8, 0.15, 0.22);
    const curbMat = this.materials.concreteWall;
    const curbInstancedMesh = new THREE.InstancedMesh(curbGeo, curbMat, count);
    curbInstancedMesh.castShadow = true;
    curbInstancedMesh.receiveShadow = true;

    // Matrix helpers
    const dummy = new THREE.Object3D();

    slots.forEach((slot, idx) => {
      // Store reference to pad mesh and instance index
      slot.instanceId = idx;
      slot.padMesh = padInstancedMesh;

      // 1. Permanent White Perimeter Outline Frame (elevated at Y = 0.06 to stay above slab)
      dummy.position.set(slot.position.x, 0.06, slot.position.z);
      dummy.rotation.set(0, slot.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      outlineInstancedMesh.setMatrixAt(idx, dummy.matrix);

      // 2. Status Pad (at Y = 0.04)
      dummy.position.set(slot.position.x, 0.04, slot.position.z);
      dummy.rotation.set(0, slot.rotationY, 0);
      dummy.updateMatrix();
      padInstancedMesh.setMatrixAt(idx, dummy.matrix);

      // Color based on status
      const col = (slot.isEV || slot.type === 'ev' || slot.slotType === 'ev' || slot.slotType === 3) && slot.status === 'available'
        ? this.colorMap.ev 
        : (this.colorMap[slot.status] || this.colorMap.available);
      padInstancedMesh.setColorAt(idx, col);

      // 3. Concrete Wheel Stop (at back of stall using vector rotation)
      const curbLocal = new THREE.Vector3(0, 0.08, -2.1);
      curbLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotationY);
      dummy.position.set(
        slot.position.x + curbLocal.x,
        0.08,
        slot.position.z + curbLocal.z
      );
      dummy.rotation.set(0, slot.rotationY, 0);
      dummy.updateMatrix();
      curbInstancedMesh.setMatrixAt(idx, dummy.matrix);
    });

    outlineInstancedMesh.instanceMatrix.needsUpdate = true;
    padInstancedMesh.instanceMatrix.needsUpdate = true;
    if (padInstancedMesh.instanceColor) padInstancedMesh.instanceColor.needsUpdate = true;
    curbInstancedMesh.instanceMatrix.needsUpdate = true;

    // Add outline frame, pad, and curbs to floor group
    group.add(outlineInstancedMesh);
    group.add(padInstancedMesh);
    group.add(curbInstancedMesh);

    // 4. Painted White Driving Aisle Markings & Directional Arrows
    const floorIndex = (slots.length > 0 && slots[0].floorIndex !== undefined) ? slots[0].floorIndex : 0;
    const markingsGroup = this._createAisleMarkings(floorIndex);
    group.add(markingsGroup);

    return {
      group,
      outlineMesh: outlineInstancedMesh,
      padMesh: padInstancedMesh,
      curbMesh: curbInstancedMesh
    };
  }

  /**
   * Generates painted white double dashed center median line
   * and high-visibility directional pavement arrows for circulation.
   */
  _createAisleMarkings(floorIndex = 0) {
    const group = new THREE.Group();
    group.name = 'pavement_aisle_markings';

    const lineMat = this.whiteOutlineMat;
    const geometries = [];

    // 1. Dashed lines along the center median between the two rows of stalls (z = -0.15 and z = +0.15)
    const createDashedLine = (x1, x2, zPos) => {
      const segLen = 1.6;
      const gap = 1.15;
      const count = Math.floor(Math.abs(x2 - x1) / (segLen + gap));
      const step = (x2 - x1) / count;

      for (let i = 0; i < count; i++) {
        const cx = x1 + (i + 0.5) * step;
        const dashGeo = new THREE.PlaneGeometry(segLen, 0.12);
        dashGeo.rotateX(-Math.PI / 2);
        dashGeo.translate(cx, 0.06, zPos);
        geometries.push(dashGeo);
      }
    };

    createDashedLine(-30.0, 30.0, -0.15);
    createDashedLine(-30.0, 30.0, 0.15);

    // 2. High-Visibility Directional Pavement Arrows (Mũi tên chỉ hướng đi trên mặt sàn)
    const addStraightArrow = (x, z, rotY) => {
      const g = this.straightArrowGeo.clone();
      if (rotY !== 0) g.rotateY(rotY);
      g.translate(x, 0.06, z);
      geometries.push(g);
    };

    const addTurnArrow = (x, z, rotY) => {
      const g = this.turnLeftArrowGeo.clone();
      if (rotY !== 0) g.rotateY(rotY);
      g.translate(x, 0.06, z);
      geometries.push(g);
    };

    // A. LÀN XE BẮC (North Aisle, z ≈ -10.3) — Hướng đi về phía Tây (Westbound ←)
    addStraightArrow(20.0, -10.3, Math.PI / 2);
    addStraightArrow(2.0,  -10.3, Math.PI / 2);
    addStraightArrow(-16.0, -10.3, Math.PI / 2);
    // Góc Tây Bắc: Mũi tên rẽ trái (từ Tây sang Nam ↓)
    addTurnArrow(-31.5, -10.3, Math.PI / 2);

    // B. LÀN XE TÂY (West Aisle, x ≈ -32.5) — Hướng đi về phía Nam (Southbound ↓)
    addStraightArrow(-32.5, -1.0, Math.PI);
    // Góc Tây Nam: Mũi tên rẽ trái (từ Nam sang Đông →)
    addTurnArrow(-32.0, 9.4, Math.PI);
    // Tại các tầng dưới (G, 1, 2): Lối rẽ tiếp tục đi về phía Nam vào cổng dốc ramp phía Tây
    if (floorIndex < 3) {
      addStraightArrow(-33.5, 12.5, Math.PI);
    }

    // C. LÀN XE NAM (South Aisle, z ≈ +9.4) — Hướng đi về phía Đông (Eastbound →)
    addStraightArrow(-16.0, 9.4, -Math.PI / 2);
    addStraightArrow(2.0,   9.4, -Math.PI / 2);
    addStraightArrow(18.0,  9.4, -Math.PI / 2);
    // Góc Đông Nam: Mũi tên rẽ trái (từ Đông sang Bắc ↑)
    addTurnArrow(31.5, 9.4, -Math.PI / 2);

    // D. LÀN XE ĐÔNG (East Aisle, x ≈ +31.5) — Hướng đi về phía Bắc (Northbound ↑)
    addStraightArrow(31.5, 14.5, 0); // Lối xe vào từ ramp lên sàn
    addStraightArrow(31.5, 1.0, 0);
    // Góc Đông Bắc: Mũi tên rẽ trái (từ Bắc sang Tây ←)
    addTurnArrow(31.5, -10.0, 0);

    if (geometries.length > 0) {
      const mergedGeo = BufferGeometryUtils.mergeGeometries(geometries, false);
      const mesh = new THREE.Mesh(mergedGeo, lineMat);
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      group.add(mesh);
    }

    return group;
  }

  /**
   * Updates color of a slot instance dynamically (luôn giữ màu trạng thái status của ô đỗ)
   */
  updateSlotColor(padMesh, instanceId, status) {
    if (!padMesh) return;
    const col = this.colorMap[status] || this.colorMap.available;

    padMesh.setColorAt(instanceId, col);
    if (padMesh.instanceColor) {
      padMesh.instanceColor.needsUpdate = true;
    }
  }

  /**
   * Toggles visibility of the status color base pads across all floors
   */
  setStatusColorsVisible(visible) {
    this.statusColorsVisible = visible;
    this.padMeshes.forEach((mesh) => {
      mesh.material.opacity = visible ? 0.35 : 0;
      mesh.material.needsUpdate = true;
    });
  }
}
