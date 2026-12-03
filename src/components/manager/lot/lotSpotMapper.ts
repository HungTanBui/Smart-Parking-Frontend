import type { LayoutGridSpot } from '@/domain/entities';
import { DIAGONAL_2D_SLOTS } from '@/components/lot-detail/diagonal2dSlots';
// @ts-ignore
import { generateBuildingSlots } from '@/three-engine/building/data/buildingConfig.js';
// @ts-ignore
import { generateOutdoorSlots } from '@/three-engine/outdoor/data/outdoorLotConfig.js';
// @ts-ignore
import { generateUndergroundSlots } from '@/three-engine/underground/data/undergroundConfig.js';
import { normalizeSlotStatus, normalizeSlotType } from '@/services/api/parking-spot.service';
import { normalizeBookingSlotCode } from '@/services/api/booking.service';
import type { LotLayoutKind } from '@/utils/lotLayoutKind';

export interface SpotCounts {
  total: number;
  available: number;
  occupied: number;
  reserved: number;
  maintenance: number;
  unavailable: number;
  penalty: number;
}

/** Xác định trạng thái đỗ xe thực tế của ô đỗ ('free' | 'occupied' | 'registered'). */
export const resolveSpotOccupancy = (
  spot: Pick<LayoutGridSpot, 'lotStatus' | 'status'>
): 'free' | 'occupied' | 'registered' => {
  if (spot.lotStatus === 'occupied' || spot.status === 'occupied') return 'occupied';
  if (spot.lotStatus === 'registered' || spot.status === 'reserved') return 'registered';
  return 'free';
};

/** Xác định chế độ vận hành của ô đỗ ('available' | 'unavailable'). */
export const resolveSpotOperationalState = (
  spot: Pick<LayoutGridSpot, 'lotState' | 'status'>
): 'available' | 'unavailable' => {
  if (
    spot.lotState === 'maintenance' ||
    spot.lotState === 'unavailable' ||
    spot.status === 'maintenance' ||
    spot.status === 'unavailable'
  ) {
    return 'unavailable';
  }
  return 'available';
};

/** Chuẩn hóa trạng thái Khóa an toàn (PendingStatus) từ API hoặc SignalR sang 'unavailable' | null. */
export const resolvePendingSlotState = (
  pendingStatus: number | string | null | undefined
): LayoutGridSpot['pendingState'] => {
  if (pendingStatus === null || pendingStatus === undefined || pendingStatus === '') {
    return null;
  }
  const normalized = normalizeSlotStatus(pendingStatus);
  return normalized === 'maintenance' || normalized === 'unavailable' ? 'unavailable' : null;
};

/** Tính tổng hợp số lượng ô đỗ theo 4 trạng thái hiển thị trên mặt bằng. */
export const computeSpotCounts = (spots: LayoutGridSpot[]): SpotCounts => {
  let available = 0;
  let occupied = 0;
  let reserved = 0;
  let unavailable = 0;
  let penalty = 0;

  for (const s of spots) {
    const occupancy = resolveSpotOccupancy(s);
    const opState = resolveSpotOperationalState(s);

    if (s.isPenaltySlot || s.isPenaltyZone) penalty += 1;

    if (occupancy === 'occupied') occupied += 1;
    else if (occupancy === 'registered') reserved += 1;
    else if (opState === 'available') available += 1;

    if (
      (opState === 'unavailable' && occupancy === 'free') ||
      s.pendingState === 'maintenance' ||
      s.pendingState === 'unavailable'
    ) {
      unavailable += 1;
    }
  }

  return {
    total: spots.length,
    available,
    occupied,
    reserved,
    maintenance: 0,
    unavailable,
    penalty,
  };
};

/** Tạo bảng tra cứu ô đỗ chuẩn từ mô hình Digital Twin để đồng bộ vị trí kiến trúc 2D/3D. */
export const buildCanonicalSlotMap = (lotKind: LotLayoutKind): Map<string, any> => {
  try {
    if (lotKind === 'diagonal') {
      const map = new Map<string, any>();
      DIAGONAL_2D_SLOTS.forEach((slot) => {
        map.set(slot.id, slot);
        map.set(slot.code, slot);
      });
      return map;
    }

    if (lotKind === 'underground') {
      const slots = generateUndergroundSlots();
      const map = new Map<string, any>();
      slots.forEach((s: any) => {
        map.set(s.id, s);
        const clean = normalizeBookingSlotCode(s.id);
        if (clean) map.set(clean, s);
      });
      return map;
    }

    if (lotKind === 'outdoor') {
      const rawSlots = generateOutdoorSlots();
      const map = new Map<string, any>();
      rawSlots.forEach((slot: any) => {
        let x = slot.position.x;
        let z = slot.position.z;

        if (slot.zoneCode === 'L') {
          z = -35.8;
        } else if (z < 0) {
          z = z + 5.6;
        } else {
          z = z - 5.6;
        }

        if (slot.zoneCode === 'L') {
          // Keep L row X
        } else if (['K', 'EV'].includes(slot.zoneCode)) {
          x = -43.85;
        } else if (['F', 'E'].includes(slot.zoneCode)) {
          x = 43.85;
        } else if (['J', 'A'].includes(slot.zoneCode)) {
          x = slot.col <= 10 ? -30.79 : -25.19;
        } else if (['I', 'B'].includes(slot.zoneCode)) {
          x = slot.col <= 10 ? -12.13 : -6.53;
        } else if (['H', 'C'].includes(slot.zoneCode)) {
          x = slot.col <= 10 ? 6.53 : 12.13;
        } else if (['G', 'D'].includes(slot.zoneCode)) {
          x = slot.col <= 10 ? 25.19 : 30.79;
        }

        const calibrated = {
          ...slot,
          position: { ...slot.position, x, z },
          width: slot.zoneCode === 'L' ? 2.35 : 4.75,
          length: slot.zoneCode === 'L' ? 4.75 : 2.35,
          rotationY: 0,
        };
        map.set(slot.id, calibrated);
        map.set(slot.code, calibrated);
        map.set(`${slot.zoneCode}${slot.col}`, calibrated);
        map.set(`${slot.zoneCode}${String(slot.col).padStart(2, '0')}`, calibrated);
      });
      return map;
    }

    const slots = generateBuildingSlots();
    const map = new Map<string, any>();
    slots.forEach((s: any) => {
      map.set(s.id, s);
    });
    return map;
  } catch {
    return new Map<string, any>();
  }
};

interface SpotDefaults {
  id: string;
  code: string;
  zoneCode?: string;
  zoneName?: string;
  row?: number;
  col?: number;
  isEV?: boolean;
  width?: number;
  length?: number;
  orientation?: 'horizontal' | 'vertical';
}

const toLayoutSpot = (
  rs: any | undefined,
  canonicalSlot: any | undefined,
  index: number,
  activeFloorIndex: number,
  defaults?: SpotDefaults
): LayoutGridSpot => {
  const slotCode = rs?.slotCode || defaults?.code || canonicalSlot?.id || `S-${index + 1}`;
  const posX = canonicalSlot?.position?.x ?? rs?.positionX ?? 0;
  const posY =
    canonicalSlot?.worldY ??
    (typeof rs?.positionY === 'number' && rs.positionY !== 0 ? rs.positionY : activeFloorIndex * 3.8);
  const posZ = canonicalSlot?.position?.z ?? rs?.positionZ ?? 0;
  const rotY =
    canonicalSlot?.rotationY ?? (typeof rs?.rotationY === 'number' && rs.rotationY !== 0 ? rs.rotationY : 0);

  const resolvedType = rs ? normalizeSlotType(rs.slotType) : normalizeSlotType(canonicalSlot?.slotType);
  const typeStr: LayoutGridSpot['type'] =
    resolvedType === 'ev' || defaults?.isEV || canonicalSlot?.zoneCode === 'EV' ? 'ev' : 'car';

  const statusStr: LayoutGridSpot['status'] = rs
    ? normalizeSlotStatus(rs.status)
    : normalizeSlotStatus(canonicalSlot?.status);

  const spotLotStatus: LayoutGridSpot['lotStatus'] =
    statusStr === 'occupied' ? 'occupied' : statusStr === 'reserved' ? 'registered' : 'free';
  const spotLotState: LayoutGridSpot['lotState'] =
    statusStr === 'maintenance' || statusStr === 'unavailable' ? 'unavailable' : 'available';
  const pendingState: LayoutGridSpot['pendingState'] = resolvePendingSlotState(rs?.pendingStatus);

  return {
    id: rs?.id || defaults?.id || slotCode,
    code: slotCode,
    row: rs?.row ?? defaults?.row ?? canonicalSlot?.row ?? Math.floor(index / 20) * 2 + 1,
    col: rs?.col ?? defaults?.col ?? canonicalSlot?.col ?? (index % 20) + 1,
    type: typeStr,
    status: statusStr === 'maintenance' ? 'unavailable' : statusStr,
    lotStatus: spotLotStatus,
    lotState: spotLotState,
    pendingState,
    slotNumber: rs?.slotNumber || defaults?.col || canonicalSlot?.col || index + 1,
    zoneCode:
      rs?.zoneCode ||
      defaults?.zoneCode ||
      canonicalSlot?.zoneCode ||
      canonicalSlot?.rowCode ||
      slotCode.split('-')[1]?.charAt(0) ||
      'A',
    zoneName: rs?.zoneName || defaults?.zoneName || canonicalSlot?.zoneName || canonicalSlot?.rowName,
    physicalRow: rs?.physicalRow || canonicalSlot?.physicalRow || undefined,
    position: { x: posX, y: posY, z: posZ },
    positionX: posX,
    positionY: posY,
    positionZ: posZ,
    rotationY: rotY,
    width: defaults?.width ?? rs?.width ?? canonicalSlot?.width ?? 2.5,
    height: defaults?.length ?? rs?.height ?? canonicalSlot?.length ?? 5.0,
    plateNumber: rs?.currentPlateNumber || canonicalSlot?.vehicle?.plate || undefined,
    isNearElevator: rs?.isNearElevator ?? canonicalSlot?.isNearElevator ?? false,
    isPenaltySlot: rs?.isPenaltySlot ?? false,
    isPenaltyZone: rs?.isPenaltyZone ?? false,
    sensorId: rs?.sensorId || `SNS-${slotCode}`,
    cameraId: rs?.cameraId || undefined,
    orientation:
      defaults?.orientation ||
      (rs?.orientation as 'horizontal' | 'vertical' | undefined) ||
      (canonicalSlot?.physicalRow === 'W' || canonicalSlot?.physicalRow === 'E' ? 'horizontal' : 'vertical'),
  };
};

const buildRealSlotLookup = (items: any[]): Map<string, any> => {
  const realSlotMap = new Map<string, any>();
  items.forEach((rs, idx) => {
    if (rs.slotCode) {
      realSlotMap.set(rs.slotCode, rs);
      realSlotMap.set(rs.slotCode.replace('-', ''), rs);
      realSlotMap.set(normalizeBookingSlotCode(rs.slotCode), rs);
    }
    if (rs.id) realSlotMap.set(rs.id, rs);
    realSlotMap.set(`idx-${idx}`, rs);
  });
  return realSlotMap;
};

/** Hợp nhất danh sách ô đỗ từ backend với dữ liệu mặt bằng chuẩn theo từng loại bãi. */
export const mapBackendSlotsToLayoutSpots = ({
  lotKind,
  realSlots,
  canonicalSlotMap,
  activeFloorIndex,
  floorNum,
}: {
  lotKind: LotLayoutKind;
  realSlots: any[] | null | undefined;
  canonicalSlotMap: Map<string, any>;
  activeFloorIndex: number;
  floorNum: number | null;
}): LayoutGridSpot[] => {
  if (lotKind === 'outdoor') {
    const rawSlots = generateOutdoorSlots();
    const realSlotMap = realSlots?.length ? buildRealSlotLookup(realSlots) : new Map<string, any>();
    const usePositionalFallback = (realSlots?.length ?? 0) === rawSlots.length;
    return rawSlots.map((slot: any, index: number) => {
      const canonicalSlot = canonicalSlotMap.get(slot.id) || slot;
      const rs =
        realSlotMap.get(slot.id) ||
        realSlotMap.get(slot.code) ||
        realSlotMap.get(`${slot.zoneCode}${slot.col}`) ||
        realSlotMap.get(`${slot.zoneCode}${String(slot.col).padStart(2, '0')}`) ||
        (usePositionalFallback ? realSlotMap.get(`idx-${index}`) : undefined);
      return toLayoutSpot(rs, canonicalSlot, index, activeFloorIndex, {
        id: slot.id,
        code: slot.id,
        zoneCode: slot.zoneCode,
        zoneName: slot.zoneName,
        row: slot.row || 1,
        col: slot.col,
        isEV: slot.zoneCode === 'EV',
        width: canonicalSlot.width || (slot.zoneCode === 'L' ? 2.35 : 4.75),
        length: canonicalSlot.length || (slot.zoneCode === 'L' ? 4.75 : 2.35),
        orientation: slot.zoneCode === 'L' ? 'vertical' : 'horizontal',
      });
    });
  }

  if (lotKind === 'diagonal') {
    const realSlotMap = realSlots?.length ? buildRealSlotLookup(realSlots) : new Map<string, any>();
    const usePositionalFallback = (realSlots?.length ?? 0) === DIAGONAL_2D_SLOTS.length;
    return DIAGONAL_2D_SLOTS.map((slot, index) => {
      const norm = normalizeBookingSlotCode(slot.id);
      const rs =
        realSlotMap.get(slot.id) ||
        realSlotMap.get(slot.code) ||
        realSlotMap.get(norm) ||
        (usePositionalFallback ? realSlotMap.get(`idx-${index}`) : undefined);
      return toLayoutSpot(rs, slot, index, activeFloorIndex, {
        id: slot.id,
        code: slot.id,
        zoneCode: slot.zoneCode,
        zoneName: slot.zoneName,
        row: slot.row,
        col: slot.col,
        isEV: slot.isEV,
        width: 3.9,
        length: 5.5,
        orientation: 'vertical',
      });
    });
  }

  if (lotKind === 'underground' && (!realSlots || realSlots.length === 0)) {
    const floorIdx = floorNum ?? 0;
    const uSlots = generateUndergroundSlots().filter((s: any) => s.floorIndex === floorIdx);
    return uSlots.map((slot: any, index: number) =>
      toLayoutSpot(undefined, slot, index, activeFloorIndex, {
        id: slot.id,
        code: slot.id,
        zoneCode: slot.zoneCode || slot.rowCode,
        zoneName: slot.zoneName || slot.rowName,
        row: slot.row,
        col: slot.col,
        isEV: slot.isEV,
        width: slot.width || 2.7,
        length: slot.length || 5.2,
      })
    );
  }

  if (realSlots && realSlots.length > 0) {
    return realSlots.map((slot, index) => {
      const canonicalSlot =
        canonicalSlotMap.get(slot.slotCode) ||
        canonicalSlotMap.get(normalizeBookingSlotCode(slot.slotCode)) ||
        canonicalSlotMap.get(slot.id);
      return toLayoutSpot(slot, canonicalSlot, index, activeFloorIndex);
    });
  }

  return [];
};
