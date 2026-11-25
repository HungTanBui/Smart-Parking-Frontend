import * as THREE from 'three';
import { SlotBuilder } from '../../building/builders/SlotBuilder.js';
import { UG_DIMENSIONS as D } from '../data/undergroundConfig.js';

/**
 * UndergroundSlotBuilder - Kế thừa SlotBuilder dùng chung, chỉ vẽ lại mũi tên sơn trên làn xe
 * theo vòng lưu thông 1 chiều của hầm (theo chiều kim đồng hồ khi nhìn từ trên xuống).
 */
export class UndergroundSlotBuilder extends SlotBuilder {
  /**
   * Mũi tên trên làn xe (tọa độ cục bộ của tầng). Geometry mũi tên gốc chỉ về -Z (Bắc) khi rotY = 0;
   * mũi tên rẽ phải = mũi tên rẽ trái lật gương (scale.x = -1).
   */
  _createAisleMarkings() {
    const group = new THREE.Group();
    group.name = 'underground_aisle_markings';
    const mat = this.whiteOutlineMat;
    const add = (geo, x, z, rotY, mirror = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, 0.065, z);
      m.rotation.y = rotY;
      m.scale.set(mirror ? -1.25 : 1.25, 1.25, 1.25);
      group.add(m);
    };
    const straight = (x, z, rotY) => add(this.straightArrowGeo, x, z, rotY);
    const turnRight = (x, z, rotY) => add(this.turnLeftArrowGeo, x, z, rotY, true);

    const EAST = -Math.PI / 2, WEST = Math.PI / 2, NORTH = 0, SOUTH = Math.PI;
    const a = D.aisles;

    // Làn Bắc đi Đông → rẽ phải xuống làn Đông
    [-24, -8, 10].forEach((x) => straight(x, a.north + 1.4, EAST));
    turnRight(a.east - 1.2, a.north + 1.2, EAST);
    // Làn Đông đi Nam → rẽ phải sang làn Nam
    straight(a.east - 1.4, -13, SOUTH);
    turnRight(a.east - 1.2, a.south - 1.2, SOUTH);
    // Làn Nam đi Tây → rẽ phải lên làn Tây
    [16, -4, -16].forEach((x) => straight(x, a.south - 1.4, WEST));
    turnRight(a.west + 1.2, a.south - 1.2, WEST);
    // Làn Tây đi Bắc → rẽ phải sang làn Bắc
    [2, -12].forEach((z) => straight(a.west + 1.4, z, NORTH));
    turnRight(a.west + 1.2, a.north + 1.2, NORTH);
    // Làn giữa đi Tây, làn cắt ngang cạnh chân ramp đi Bắc
    [24, 12, -8, -24].forEach((x) => straight(x, a.middle - 1.4, WEST));
    straight(a.cross - 1.2, 9.6, NORTH);

    return group;
  }

  /** Ô ở miệng ramp ngoài trời của B1: mũi tên vào/ra (gọi riêng cho B1). */
  buildPortalArrows() {
    const group = new THREE.Group();
    group.name = 'portal_arrows';
    const add = (x, z, rotY) => {
      const m = new THREE.Mesh(this.straightArrowGeo, this.whiteOutlineMat);
      m.position.set(x, 0.065, z);
      m.rotation.y = rotY;
      m.scale.setScalar(1.25);
      group.add(m);
    };
    add(D.outerRamps.entrance.centerX - 1.2, 16.2, 0);
    add(D.outerRamps.exit.centerX + 1.2, 16.2, Math.PI);
    return group;
  }
}
