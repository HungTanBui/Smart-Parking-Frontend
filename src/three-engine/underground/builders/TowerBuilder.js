import * as THREE from 'three';
import { UG_DIMENSIONS as D } from '../data/undergroundConfig.js';

/**
 * TowerBuilder - Tòa văn phòng phía trên tầng hầm: sảnh kính cao 6 m có mái đón,
 * 5 tầng văn phòng mặt dựng kính (dải sàn + đố kính đứng), tầng kỹ thuật và biển tên trên mái.
 */
export class TowerBuilder {
  constructor({ materials, signs }) {
    this.m = materials;
    this.signs = signs;
  }

  build() {
    const t = D.tower;
    const group = new THREE.Group();
    group.name = 'office_tower';
    const cx = (t.minX + t.maxX) / 2, cz = (t.minZ + t.maxZ) / 2;
    const w = t.maxX - t.minX, d = t.maxZ - t.minZ;
    const upperH = t.floors * t.floorHeight;
    const topY = t.lobbyHeight + upperH;

    // 1. Sảnh: kính lùi vào 1 m, hàng cột trắng quanh chu vi
    group.add(this._box(w - 2, t.lobbyHeight, d - 2, this.m.towerGlass, cx, t.lobbyHeight / 2, cz));
    const colGeo = new THREE.BoxGeometry(0.7, t.lobbyHeight, 0.7);
    const cols = [];
    for (let x = t.minX + 0.35; x <= t.maxX - 0.3; x += 5) cols.push([x, t.minZ + 0.35], [x, t.maxZ - 0.35]);
    for (let z = t.minZ + 5.35; z < t.maxZ - 1; z += 5) cols.push([t.minX + 0.35, z], [t.maxX - 0.35, z]);
    const colMesh = new THREE.InstancedMesh(colGeo, this.m.towerFrame, cols.length);
    const dummy = new THREE.Object3D();
    cols.forEach(([x, z], i) => {
      dummy.position.set(x, t.lobbyHeight / 2, z);
      dummy.updateMatrix();
      colMesh.setMatrixAt(i, dummy.matrix);
    });
    colMesh.castShadow = true;
    group.add(colMesh);

    // Mái đón + bậc tam cấp + cửa xoay ở mặt Nam
    const canopy = this._box(10, 0.45, 5, this.m.towerFrame, cx, 4.6, t.maxZ + 2.5);
    group.add(canopy);
    [-4.4, 4.4].forEach((x) => group.add(this._box(0.35, 4.4, 0.35, this.m.darkMetal, cx + x, 2.2, t.maxZ + 4.6)));
    group.add(this._box(8, 0.15, 3, this.m.curb, cx, 0.375, t.maxZ + 1.5));
    const door = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 24, 1, true), this.m.towerGlass);
    door.position.set(cx, 1.3, t.maxZ - 0.6);
    group.add(door);
    const nameTex = this.signs.textTexture({ lines: [{ text: 'SPACEIN TOWER', size: 110, color: '#0f172a' }], bg: null, width: 1024, height: 160 });
    const name = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.25), new THREE.MeshBasicMaterial({ map: nameTex, transparent: true }));
    name.position.set(cx, 4.6, t.maxZ + 5.06);
    group.add(name);

    // 2. Thân tháp: khối kính + dải sàn mỗi tầng + đố kính đứng
    group.add(this._box(w - 0.4, upperH, d - 0.4, this.m.towerGlass, cx, t.lobbyHeight + upperH / 2, cz));
    // Dải sàn trên cùng (i = floors) bỏ đi: tường chắn mái đã phủ đúng chỗ đó, để chồng lên nhau sẽ nhấp nháy
    for (let i = 0; i < t.floors; i++) {
      const y = t.lobbyHeight + i * t.floorHeight;
      const band = this._box(w + 0.2, i === 0 ? 0.9 : 0.55, d + 0.2, i === 0 ? this.m.towerFrame : this.m.towerSpandrel, cx, y, cz);
      band.castShadow = true;
      group.add(band);
    }
    const mullionGeo = new THREE.BoxGeometry(0.16, upperH, 0.28);
    const mPos = [];
    for (let x = t.minX; x <= t.maxX + 0.01; x += 1.6) mPos.push([x, t.minZ - 0.05, 0], [x, t.maxZ + 0.05, 0]);
    for (let z = t.minZ + 1.6; z < t.maxZ - 0.5; z += 1.6) mPos.push([t.minX - 0.05, z, Math.PI / 2], [t.maxX + 0.05, z, Math.PI / 2]);
    const mullions = new THREE.InstancedMesh(mullionGeo, this.m.towerFrame, mPos.length);
    mPos.forEach(([x, z, r], i) => {
      dummy.position.set(x, t.lobbyHeight + upperH / 2, z);
      dummy.rotation.set(0, r, 0);
      dummy.updateMatrix();
      mullions.setMatrixAt(i, dummy.matrix);
    });
    group.add(mullions);

    // 3. Mái: tường chắn mái, tầng kỹ thuật, ăng-ten, biển tên phát sáng
    // Tường chắn mái rộng hơn dải sàn / đố kính một chút để không trùng mặt với chúng
    group.add(this._box(w + 0.6, 1.2, d + 0.6, this.m.towerFrame, cx, topY + 0.6, cz));
    group.add(this._box(w - 2, 0.2, d - 2, this.m.slabEdge, cx, topY + 0.3, cz));
    const plant = this._box(10, 4, 5, this.m.towerSpandrel, cx, topY + 2.2, t.minZ + 3.5);
    plant.castShadow = true;
    group.add(plant);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 9, 8), this.m.darkMetal);
    mast.position.set(cx + 4, topY + 8.5, t.minZ + 3.5);
    group.add(mast);
    const logoTex = this.signs.textTexture({ lines: [{ text: 'SPACEIN', size: 150 }], bg: '#0f766e', width: 768, height: 200 });
    const logo = this.signs.lightBox(8, 2.1, logoTex, { doubleSided: false });
    // Mặt sau biển (dày 0.14) cách mặt phòng kỹ thuật 3 cm để không cắm vào tường (tránh nhấp nháy)
    logo.position.set(cx, topY + 2.4, t.minZ + 6.0 + 0.07 + 0.03);
    group.add(logo);

    group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return group;
  }

  _box(w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    return mesh;
  }
}
