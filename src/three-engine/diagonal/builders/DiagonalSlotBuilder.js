import * as THREE from 'three';
import { SlotBuilder } from '../../building/builders/SlotBuilder.js';
import {
  DIAGONAL_BLOCKS,
  DIAGONAL_TAN,
  ROW_DEPTH_Z,
  ROW_SPINE_SLOT_X
} from '../data/diagonalLotConfig.js';

/**
 * DiagonalSlotBuilder - Dựng 144 ô đỗ xe hình bình hành (Parallelogram Stalls 36°),
 * vạch chia chuồng thẳng hàng tuyệt đối theo trục xương sống, cục chặn bánh bê tông,
 * mũi tên phân luồng một chiều xen kẽ và vạch đi bộ Zebra dẫn về Quảng trường mặt tiền.
 */
export class DiagonalSlotBuilder extends SlotBuilder {
  constructor(materials) {
    super(materials);

    // Vạch kẻ ô đỗ xe màu trắng sáng rõ nét trên nền bê tông/nhựa đường
    this.whiteOutlineMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });
  }

  /**
   * Override buildSlots để dựng vạch kẻ ô đỗ hình bình hành (không bị răng cưa ở mép làn đường)
   * và đặt cục chặn bánh bê tông vừa khít bên trong hình bình hành.
   */
  buildSlots(slots) {
    const count = slots.length;
    const group = new THREE.Group();
    group.name = 'diagonal_parallelogram_slots_system';

    // 1. Vạch kẻ chuồng xe hình bình hành (Parallelogram White Divider Stripes + Spine Lines)
    const parallelogramLinesGroup = this._buildParallelogramStallLines();
    group.add(parallelogramLinesGroup);

    // 2. Interactive Slot Status Base Pad (vừa khít bên trong chuồng hình bình hành, phục vụ Raycast & đổi màu)
    const padGeo = new THREE.PlaneGeometry(2.24, 4.10);
    padGeo.rotateX(-Math.PI / 2);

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

    // 3. Cục chặn bánh cao su tối màu (Dark Wheel Stops) xoay theo góc chéo của từng ô
    const curbGeo = new THREE.BoxGeometry(1.48, 0.11, 0.18);
    const curbMat = this.materials.wheelStop || this.materials.concreteWall;
    const curbInstancedMesh = new THREE.InstancedMesh(curbGeo, curbMat, count);
    curbInstancedMesh.castShadow = true;
    curbInstancedMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();

    slots.forEach((slot, idx) => {
      slot.instanceId = idx;
      slot.padMesh = padInstancedMesh;

      // Status Pad (Y = 0.04)
      dummy.position.set(slot.position.x, 0.04, slot.position.z);
      dummy.rotation.set(0, slot.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      padInstancedMesh.setMatrixAt(idx, dummy.matrix);

      const col = slot.isEV && slot.status === 'available'
        ? this.colorMap.ev
        : (this.colorMap[slot.status] || this.colorMap.available);
      padInstancedMesh.setColorAt(idx, col);

      // Dark Wheel Stop (đặt tại local z = -1.95m để nằm gọn trước trục xương sống)
      const curbLocal = new THREE.Vector3(0, 0.06, -1.95);
      curbLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotationY);
      dummy.position.set(
        slot.position.x + curbLocal.x,
        0.06,
        slot.position.z + curbLocal.z
      );
      dummy.rotation.set(0, slot.rotationY, 0);
      dummy.updateMatrix();
      curbInstancedMesh.setMatrixAt(idx, dummy.matrix);
    });

    padInstancedMesh.instanceMatrix.needsUpdate = true;
    if (padInstancedMesh.instanceColor) padInstancedMesh.instanceColor.needsUpdate = true;
    padInstancedMesh.computeBoundingBox();
    padInstancedMesh.computeBoundingSphere();
    curbInstancedMesh.instanceMatrix.needsUpdate = true;
    curbInstancedMesh.computeBoundingBox();
    curbInstancedMesh.computeBoundingSphere();

    group.add(padInstancedMesh);
    group.add(curbInstancedMesh);

    // 4. Mũi tên phân luồng một chiều & vạch qua đường đi bộ
    const markingsGroup = this._createAisleMarkings(0);
    group.add(markingsGroup);

    return {
      group,
      outlineMesh: parallelogramLinesGroup,
      padMesh: padInstancedMesh,
      curbMesh: curbInstancedMesh
    };
  }

  /**
   * Dựng hệ thống vạch kẻ ô đỗ hình bình hành chuẩn xác:
   * - Mỗi cụm 6 ô có 7 vạch chéo song song chạy từ trục spine đến đúng mép làn đường (Z = zMin hoặc zMax).
   * - Vạch trục xương sống (spine line) chạy ngang nối liền đáy các ô đỗ.
   */
  _buildParallelogramStallLines() {
    const group = new THREE.Group();
    group.name = 'parallelogram_white_stripes_group';

    const stepX = 3.30;
    const halfStepX = stepX / 2;
    const lineW = 0.11;

    // 3 Cụm × 6 ô trong mỗi dãy: mỗi cụm có 7 vạch biên (từ mép trái ô đầu đến mép phải ô thứ 6)
    const segments = [
      ROW_SPINE_SLOT_X.slice(0, 6),
      ROW_SPINE_SLOT_X.slice(6, 12),
      ROW_SPINE_SLOT_X.slice(12, 18)
    ];

    DIAGONAL_BLOCKS.forEach((block) => {
      const { spineZ, zMin, zMax, slantSign } = block;

      segments.forEach((segSlots) => {
        const xStartSpine = segSlots[0] - halfStepX;
        const xEndSpine = segSlots[segSlots.length - 1] + halfStepX;

        // 1. Vạch sơn trắng dọc trục xương sống (Spine Line) cho cụm 6 ô này
        const spineLen = xEndSpine - xStartSpine;
        const spineGeo = new THREE.PlaneGeometry(spineLen, lineW);
        spineGeo.rotateX(-Math.PI / 2);
        const spineMesh = new THREE.Mesh(spineGeo, this.whiteOutlineMat);
        spineMesh.position.set((xStartSpine + xEndSpine) / 2, 0.058, spineZ);
        group.add(spineMesh);

        // 2. 7 Vạch chéo song song chia 6 ô đỗ trong cụm (chạy suốt từ zMin đến zMax)
        for (let b = 0; b <= segSlots.length; b++) {
          const boundarySpineX = xStartSpine + b * stepX;
          const stripeMesh = this._createParallelogramDividerStripe(
            boundarySpineX,
            spineZ,
            zMin,
            zMax,
            slantSign,
            lineW
          );
          group.add(stripeMesh);
        }
      });
    });

    return group;
  }

  /**
   * Tạo 1 vạch sơn chéo hình bình hành có 2 đầu cắt ngang phẳng theo trục Z (zMin..zMax),
   * giúp mép ngoài của hàng xe thẳng tắp dọc theo làn đường, không bị thò thụt răng cưa.
   */
  _createParallelogramDividerStripe(spineX, spineZ, zMin, zMax, slantSign, lineW = 0.11) {
    const hw = lineW / 2;
    const xAtZMin = spineX + (zMin - spineZ) * slantSign * DIAGONAL_TAN;
    const xAtZMax = spineX + (zMax - spineZ) * slantSign * DIAGONAL_TAN;

    const positions = new Float32Array([
      xAtZMin - hw, 0.06, zMin,
      xAtZMin + hw, 0.06, zMin,
      xAtZMax + hw, 0.06, zMax,

      xAtZMin - hw, 0.06, zMin,
      xAtZMax + hw, 0.06, zMax,
      xAtZMax - hw, 0.06, zMax
    ]);

    const normals = new Float32Array([
      0, 1, 0,  0, 1, 0,  0, 1, 0,
      0, 1, 0,  0, 1, 0,  0, 1, 0
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    return new THREE.Mesh(geo, this.whiteOutlineMat);
  }

  /**
   * Mũi tên phân luồng giao thông một chiều (West Entrance -> 4 làn xương cá -> East Exit)
   * và vạch kẻ đường đi bộ (Zebra Crosswalk) nối các đảo cây trung tâm về Quảng trường Nam.
   */
  _createAisleMarkings(_floorIndex = 0) {
    const group = new THREE.Group();
    group.name = 'diagonal_aisle_arrows_and_crosswalks';

    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

    const addArrow = (x, z, rotY, scale = 1.15) => {
      const mesh = new THREE.Mesh(this.straightArrowGeo, arrowMat);
      mesh.position.set(x, 0.055, z);
      mesh.rotation.y = rotY;
      mesh.scale.set(scale, 1, scale);
      group.add(mesh);
    };

    const aisleArrowX = [-24.0, 0.0, 24.0];

    // 1. Aisle 4 (Z = -34.1): Làn 1 chiều sang ĐÔNG (+X, rotY = -Math.PI / 2)
    aisleArrowX.forEach((x) => addArrow(x, -34.1, -Math.PI / 2));

    // 2. Aisle 3 (Z = -17.3): Làn 1 chiều sang TÂY (-X, rotY = +Math.PI / 2)
    aisleArrowX.forEach((x) => addArrow(x, -17.3, Math.PI / 2));

    // 3. Aisle 2 (Z = -0.5): Làn 1 chiều sang ĐÔNG (+X, rotY = -Math.PI / 2)
    aisleArrowX.forEach((x) => addArrow(x, -0.5, -Math.PI / 2));

    // 4. Aisle 1 (Z = +16.3): Làn 1 chiều sang TÂY (-X, rotY = +Math.PI / 2)
    aisleArrowX.forEach((x) => addArrow(x, 16.3, Math.PI / 2));

    // 5. Đại lộ dẫn luồng Cánh Tây (X = -45.5): Đi thẳng từ Cổng Vào Tây lên phía Bắc (-Z, rotY = Math.PI)
    [28.0, 10.0, -8.0, -25.0].forEach((z) => {
      addArrow(-45.5, z, Math.PI, 1.25);
    });

    // 6. Đại lộ thoát xe Cánh Đông (X = +45.5): Đi thẳng về phía Nam ra Cổng Ra Đông (+Z, rotY = 0)
    [-25.0, -8.0, 10.0, 28.0].forEach((z) => {
      addArrow(45.5, z, 0, 1.25);
    });

    return group;
  }
}
