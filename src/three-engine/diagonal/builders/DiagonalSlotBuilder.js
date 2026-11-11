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
      const { spineZ, zMin, zMax, slantSign, isDouble, northRow, southRow } = block;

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

        // 2. Vạch chéo phân chia các ô đỗ trong cụm
        const northSlantSign = (northRow && northRow.slantSign !== undefined) ? northRow.slantSign : slantSign;
        const southSlantSign = (southRow && southRow.slantSign !== undefined) ? southRow.slantSign : slantSign;

        for (let b = 0; b <= segSlots.length; b++) {
          const boundarySpineX = xStartSpine + b * stepX;
          if (isDouble) {
            // Dãy đôi (Herringbone): hàng Bắc và hàng Nam vát đối xứng gập tại trục xương sống (spineZ)
            group.add(this._createParallelogramDividerStripe(
              boundarySpineX,
              spineZ,
              zMin,
              spineZ,
              northSlantSign,
              lineW
            ));
            group.add(this._createParallelogramDividerStripe(
              boundarySpineX,
              spineZ,
              spineZ,
              zMax,
              southSlantSign,
              lineW
            ));
          } else {
            // Dãy đơn (Zone D hoặc Zone EV)
            group.add(this._createParallelogramDividerStripe(
              boundarySpineX,
              spineZ,
              zMin,
              zMax,
              slantSign,
              lineW
            ));
          }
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
   * Mũi tên phân luồng giao thông một chiều khép kín hoàn chỉnh:
   * 1. Cổng Vào Tây (West Check-in Gate, X = -45.5m): Xe vào bãi, đi thẳng theo Đại lộ Cánh Tây lên phía Bắc (-Z, rotY = 0).
   * 2. Rẽ vào các làn đỗ xe (Aisle 1..4): Xe rẽ phải đi theo hướng Đông (+X, rotY = -Math.PI / 2) để tiếp cận các ô đỗ xe thuận chiều.
   * 3. Khu vực xưởng phía Bắc (North Yard): Luồng xe quay đầu chuyển từ Cánh Tây sang Cánh Đông (+X, rotY = -Math.PI / 2).
   * 4. Đại lộ Cánh Đông (X = +45.5m): Xe từ các làn gom vào đại lộ thoát xe, đi thẳng về phía Nam (+Z, rotY = Math.PI) ra Cổng Ra Đông (East Check-out Gate).
   */
  _createAisleMarkings(_floorIndex = 0) {
    const group = new THREE.Group();
    group.name = 'diagonal_aisle_arrows_and_crosswalks';

    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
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

    // 1. ĐẠI LỘ DẪN LUỒNG CÁNH TÂY (WEST ENTRANCE AVENUE, X = -45.5m):
    // Luồng xe từ Cổng Vào Tây (Check-in) đi thẳng về phía BẮC (-Z, rotY = 0)
    [34.0, 24.0, 8.0, -8.0, -25.0, -41.0].forEach((z) => {
      addArrow(-45.5, z, 0, 1.25);
    });

    // 2. CÁC LÀN ĐỖ XE XƯƠNG CÁ (AISLES 1, 2, 3, 4):
    // Toàn bộ các làn đỗ xe chạy một chiều từ TÂY sang ĐÔNG (+X, rotY = -Math.PI / 2)
    // Xe rẽ phải từ Đại lộ Cánh Tây vào làn, chạy ngang qua các ô đỗ và thoát ra Đại lộ Cánh Đông
    const aisleZList = [
      { z: 16.3, name: 'Aisle 1 (EV & Row A South)' },
      { z: -0.5, name: 'Aisle 2 (Row A North & Row B South)' },
      { z: -17.3, name: 'Aisle 3 (Row B North & Row C South)' },
      { z: -34.1, name: 'Aisle 4 (Row C North & Row D South)' }
    ];

    const aisleArrowX = [-34.0, -22.0, -8.0, 8.0, 22.0, 34.0];

    aisleZList.forEach(({ z }) => {
      aisleArrowX.forEach((x) => addArrow(x, z, -Math.PI / 2, 1.15));
    });

    // 3. KHU VỰC SÂN BÃI / QUAY ĐẦU PHÍA BẮC (NORTH TURNAROUND YARD, Z = -46.5m):
    // Luồng xe đi từ cuối Đại lộ Tây rẽ phải sang phía Đông (+X, rotY = -Math.PI / 2) trước xưởng sửa chữa
    [-32.0, -14.0, 4.0, 22.0].forEach((x) => {
      addArrow(x, -46.5, -Math.PI / 2, 1.20);
    });

    // 4. ĐẠI LỘ THOÁT XE CÁNH ĐÔNG (EAST EXIT AVENUE, X = +45.5m):
    // Toàn bộ xe từ các làn gom vào đại lộ thoát xe và đi thẳng về phía NAM (+Z, rotY = Math.PI) ra Cổng Ra Đông (Check-out)
    [-41.0, -25.0, -8.0, 8.0, 24.0, 34.0].forEach((z) => {
      addArrow(45.5, z, Math.PI, 1.25);
    });

    return group;
  }
}
