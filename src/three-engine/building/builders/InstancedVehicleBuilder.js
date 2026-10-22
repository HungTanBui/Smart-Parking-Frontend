import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const CAR_Y = 0.05; // xe đặt cao hơn mặt sàn 5 cm (giống cách đặt xe cũ)

/**
 * InstancedVehicleBuilder - Vẽ xe đỗ bằng InstancedMesh để bật/tắt xe không bị giật (dùng cho mọi bãi).
 *
 * - Lấy đúng model sedan của VehicleBuilder (cùng hình dáng, cùng vật liệu), gộp các mảnh theo vật liệu
 *   → mỗi nhóm ô chỉ còn ~8 draw call thay vì ~30 draw call cho mỗi chiếc xe.
 * - Màu sơn từng xe gán qua instanceColor (vật liệu sơn gốc màu trắng) → vẫn giữ được nhiều màu xe.
 * - Mỗi ô giữ sẵn 1 instance (ẩn bằng scale 0): cho xe vào / ra chỉ cần đổi ma trận, không tạo mesh mới.
 * - extras: mảnh đi kèm mỗi xe (vd. chặn bánh) tính trong hệ tọa độ của xe, vẽ chung dạng instanced.
 */
export class InstancedVehicleBuilder {
  constructor(vehicleBuilder) {
    const proto = vehicleBuilder.createVehicle({ type: 'sedan', color: '#ffffff' });
    const bodyMaterial = vehicleBuilder.getPaintMaterial('#ffffff');
    proto.updateMatrixWorld(true);

    const byMaterial = new Map();
    proto.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
      byMaterial.get(o.material).push(InstancedVehicleBuilder._bake(o.geometry, o.matrixWorld));
    });

    this.parts = [...byMaterial].map(([material, geos]) => {
      const geometry = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      return { geometry, material, isBody: material === bodyMaterial };
    });
  }

  /** Đưa geometry về hệ tọa độ của xe, bỏ index/uv để gộp được mọi loại geometry (vật liệu xe không dùng texture). */
  static _bake(geometry, matrix) {
    let geo = geometry.clone();
    if (matrix) geo.applyMatrix4(matrix);
    if (geo.index) geo = geo.toNonIndexed();
    Object.keys(geo.attributes).forEach((name) => {
      if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    });
    return geo;
  }

  /**
   * Tạo xe cho một nhóm ô (một tầng / cả bãi). Ô có status 'occupied' thì hiện xe.
   * @param {Array} slots
   * @param {{ name?: string, defaultColor?: string, castShadow?: boolean,
   *           extras?: Array<{ geometry: THREE.BufferGeometry, material: THREE.Material, offset?: THREE.Vector3 }> }} opts
   * @returns {{ group: THREE.Group, setParked: (slotId: string, parked: boolean, vehicle?: object) => void }}
   */
  build(slots, { name = 'parked_vehicles', defaultColor = '#f5f5f5', castShadow = false, extras = [] } = {}) {
    const group = new THREE.Group();
    group.name = name;
    const count = Math.max(slots.length, 1);

    const extraParts = extras.map(({ geometry, material, offset }) => {
      const geo = geometry.clone();
      if (offset) geo.translate(offset.x, offset.y, offset.z);
      return { geometry: geo, material, isBody: false, isExtra: true };
    });

    const meshes = [...this.parts, ...extraParts].map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, count);
      mesh.frustumCulled = false; // ma trận thay đổi khi cho xe vào / ra
      mesh.castShadow = castShadow && !part.isExtra;
      mesh.receiveShadow = !!part.isExtra;
      mesh.userData.isBody = part.isBody;
      group.add(mesh);
      return mesh;
    });
    const bodyMeshes = meshes.filter((m) => m.userData.isBody);

    const parkedMatrix = [];
    const indexOf = new Map();
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    slots.forEach((slot, i) => {
      dummy.position.set(slot.position.x, CAR_Y, slot.position.z);
      dummy.rotation.set(0, slot.rotationY || 0, 0);
      dummy.updateMatrix();
      parkedMatrix[i] = dummy.matrix.clone();
      indexOf.set(slot.id, i);
      const m = slot.status === 'occupied' ? parkedMatrix[i] : HIDDEN;
      meshes.forEach((mesh) => mesh.setMatrixAt(i, m));
      color.set(slot.vehicle?.color || defaultColor);
      bodyMeshes.forEach((mesh) => mesh.setColorAt(i, color));
    });
    meshes.forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    const setParked = (slotId, parked, vehicle = null) => {
      const i = indexOf.get(slotId);
      if (i === undefined) return;
      const m = parked ? parkedMatrix[i] : HIDDEN;
      meshes.forEach((mesh) => {
        mesh.setMatrixAt(i, m);
        mesh.instanceMatrix.needsUpdate = true;
      });
      if (parked && vehicle?.color) {
        color.set(vehicle.color);
        bodyMeshes.forEach((mesh) => {
          mesh.setColorAt(i, color);
          mesh.instanceColor.needsUpdate = true;
        });
      }
    };

    return { group, setParked };
  }
}

/**
 * Vẽ thử 1 khung có xe ngay lúc mở bãi (biên dịch shader sơn / kính, đẩy geometry lên GPU)
 * để lần đầu bấm hiện xe không bị khựng. Các nhóm xe được ẩn lại ngay sau đó.
 */
export function prewarmVehicles(renderer, scene, camera, vehicleGroups) {
  vehicleGroups.forEach((g) => { g.visible = true; });
  renderer.render(scene, camera);
  vehicleGroups.forEach((g) => { g.visible = false; });
}
