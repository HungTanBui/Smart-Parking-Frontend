export interface ParkingSlotApiDto {
  id: string;
  slotCode: string;
  lotId?: string;
  floorId: string;
  zoneId: string;
  zoneCode: string;
  zoneName: string;
  slotNumber: number;
  status: number | string; // 0: Available, 1: Reserved, 2: Occupied, 3: Maintenance, 4: Unavailable (or string enum)
  slotType: number | string;
  isNearElevator: boolean;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationY: number;
  row?: number | null;
  col?: number | null;
  orientation?: string | null;
  width?: number;
  height?: number;
  pendingStatus?: number | string | null;
  pendingStatusReason?: string | null;
  sensorId?: string | null;
  cameraId?: string | null;
  isVip?: boolean;
  isHandicap?: boolean;
  physicalRow?: string | null;
  currentPlateNumber?: string | null;
  reservedByUserId?: string | null;
  reservedUntil?: string | null;
  lastStatusChangedAt: string;
}

export type SlotStatusType = 'available' | 'reserved' | 'occupied' | 'maintenance' | 'unavailable';
export type SlotTypeFormat = 'car' | 'vip' | 'handicap' | 'ev' | 'subscription';

export const STATUS_ENUM_TO_STRING: Record<number | string, SlotStatusType> = {
  0: 'available',
  1: 'reserved',
  2: 'occupied',
  3: 'maintenance',
  4: 'unavailable',
  Available: 'available',
  available: 'available',
  Reserved: 'reserved',
  reserved: 'reserved',
  Occupied: 'occupied',
  occupied: 'occupied',
  Maintenance: 'maintenance',
  maintenance: 'maintenance',
  Unavailable: 'unavailable',
  unavailable: 'unavailable',
};

export const SLOT_TYPE_TO_STRING: Record<number | string, SlotTypeFormat> = {
  0: 'car',
  1: 'vip',
  2: 'handicap',
  3: 'ev',
  4: 'subscription',
  Standard: 'car',
  standard: 'car',
  VIP: 'vip',
  vip: 'vip',
  Handicap: 'handicap',
  handicap: 'handicap',
  EV: 'ev',
  ev: 'ev',
  SubscriptionOnly: 'subscription',
  subscriptiononly: 'subscription',
};

export function normalizeSlotStatus(status: number | string | undefined | null): SlotStatusType {
  if (status === undefined || status === null) return 'available';
  if (typeof status === 'number' || typeof status === 'string') {
    return STATUS_ENUM_TO_STRING[status] || (typeof status === 'string' ? STATUS_ENUM_TO_STRING[status.toLowerCase()] : undefined) || 'available';
  }
  return 'available';
}

export function normalizeSlotType(type: number | string | undefined | null): SlotTypeFormat {
  if (type === undefined || type === null) return 'car';
  if (typeof type === 'number' || typeof type === 'string') {
    return SLOT_TYPE_TO_STRING[type] || (typeof type === 'string' ? SLOT_TYPE_TO_STRING[type.toLowerCase()] : undefined) || 'car';
  }
  return 'car';
}

const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';

export interface ParkingFloorSummaryDto {
  floorNumber: number;
  name: string;
  totalSlots: number;
  availableSlots: number;
}

export interface ParkingFacilityInfoDto {
  id: string;
  code: string;
  name: string;
  address: string;
  totalFloors: number;
  totalCapacity: number;
  availableSlots: number;
  occupiedSlots: number;
  reservedSlots: number;
  maintenanceSlots: number;
  width: number;
  depth: number;
  floorHeight: number;
  floors: ParkingFloorSummaryDto[];
  imageUrl?: string;
  rating?: number;
  reviewCount?: number;
}

export class ParkingSpotService {
  static async getSlots(floorNumber?: number | null, lotId?: string | null): Promise<ParkingSlotApiDto[]> {
    try {
      let url: string;
      if (lotId) {
        const params = new URLSearchParams();
        if (floorNumber !== undefined && floorNumber !== null) {
          params.append('floor', floorNumber.toString());
        }
        params.append('lotId', lotId);
        url = `${PARKING_API_URL}/slots?${params.toString()}`;
      } else if (floorNumber !== undefined && floorNumber !== null) {
        url = `${PARKING_API_URL}/slots/floor-number/${floorNumber}`;
      } else {
        url = `${PARKING_API_URL}/slots`;
      }
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      return json.data || [];
    } catch (err) {
      console.warn('[ParkingSpotService] Lỗi khi tải dữ liệu từ Parking API:', err);
      return [];
    }
  }

  static async getFacilityInfo(lotId?: string | null): Promise<ParkingFacilityInfoDto | null> {
    try {
      const qs = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
      const url = `${PARKING_API_URL}/slots/facility-info${qs}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      return json.data || null;
    } catch (err) {
      console.warn('[ParkingSpotService] Lỗi khi tải thông tin bãi đỗ xe:', err);
      return null;
    }
  }

  static async updateSlotStatus(
    slotCode: string,
    status: number | string,
    plateNumber?: string,
    options?: {
      lotId?: string;
      reservedByUserId?: string | null;
      reservedUntil?: string | null;
      reason?: string;
    }
  ) {
    let url = `${PARKING_API_URL}/slots/${slotCode}/status`;
    if (options?.lotId) {
      url += `?lotId=${encodeURIComponent(options.lotId)}`;
    }
    const body: Record<string, any> = { status, plateNumber };
    if (options?.reservedByUserId !== undefined) body.reservedByUserId = options.reservedByUserId;
    if (options?.reservedUntil !== undefined) body.reservedUntil = options.reservedUntil;
    if (options?.reason !== undefined) body.reason = options.reason;

    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  }
}
