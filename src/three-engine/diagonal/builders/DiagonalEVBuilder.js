import * as THREE from 'three';
import { EVChargingStationBuilder } from '../../outdoor/builders/EVChargingStationBuilder.js';
import { ROW_SPINE_SLOT_X, MID_ISLAND_SPINE_X } from '../data/diagonalLotConfig.js';

/**
 * DiagonalEVBuilder - Khu trạm sạc nhanh xe điện DC đặt dọc vỉa hè Quảng trường Mặt tiền phía Nam
 * phục vụ toàn bộ 18 ô đỗ xe điện xếp chéo sát vỉa hè (EV01..EV18).
 * Bảng hiệu EV ZONE sử dụng mẫu Totem Pylon kiến trúc tối giản, đồng bộ với toàn hệ thống bãi xe.
 */
export class DiagonalEVBuilder extends EVChargingStationBuilder {
  buildEVChargingZone() {
    const group = new THREE.Group();
    group.name = 'diagonal_ev_fast_charging_zone';

    // Toàn bộ 18 ô đỗ chéo dọc vỉa hè Quảng trường Mặt tiền (EV01..EV18)
    // Trục spine của dãy này nằm ở Z = 24.8m, các trụ sạc đặt trên gờ vỉa hè Quảng trường tại Z = 25.55m
    const evSpineXList = ROW_SPINE_SLOT_X;

    evSpineXList.forEach((spineX, idx) => {
      const isCharging = idx % 3 !== 1;
      const station = this._createChargerPedestal(isCharging);
      station.position.set(spineX, 0.18, 25.55);
      // Mặt trụ sạc hướng về phía Bắc (-Z) lệch theo góc đỗ chéo của các ô EV (vát sang trái)
      station.rotation.y = -(Math.PI / 2 + 0.35);
      group.add(station);
    });

    // 2 Bảng Totem Khu Sạc Xe Điện tối giản đặt tại 2 Đảo cây hình bình hành giữa các cụm EV
    MID_ISLAND_SPINE_X.forEach((totemX) => {
      const totem = this._createEVZoneTotem();
      totem.position.set(totemX, 0.20, 26.2);
      totem.rotation.y = Math.PI;
      group.add(totem);
    });

    return group;
  }
}
