// Ô đỗ xe (ParkingSlot / ParkingSpot)
// Đồng bộ với Entity Framework: SmartParking.Parking.Domain.Entities.ParkingSlot

export type SlotStatusString = 'Available' | 'Reserved' | 'Occupied' | 'Maintenance' | 'Unavailable' | 'available' | 'reserved' | 'occupied' | 'maintenance' | 'unavailable';
export type SlotTypeString = 'Standard' | 'VIP' | 'Handicap' | 'EV' | 'SubscriptionOnly' | 'Motorbike' | 'standard' | 'vip' | 'handicap' | 'ev' | 'motorbike';

export type SlotStatus = SlotStatusString;
export type SlotType = SlotTypeString;

// DTO Ô đỗ xe từ API quản lý cấu trúc (/api/v1/parking-lots/{lotId}/zones/{zoneId}/slots)
export interface ManagedSlotDto {
  id: string;
  parkingLotId: string;
  floorId: string;
  zoneId: string;
  zoneCode?: string;
  zoneName?: string;
  slotCode: string; // VD: "G-A01"
  slotNumber: number;
  status: SlotStatusString | number;
  pendingStatus?: SlotStatusString | number | null; // Khóa an toàn (Safety Switch)
  slotType: SlotTypeString | number;
  isNearElevator: boolean;
  row?: number;
  col?: number;
  orientation?: 'vertical' | 'horizontal';
  width?: number;
  height?: number;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationY: number;
  currentPlateNumber?: string | null;
  reservedByUserId?: string | null;
  reservedUntil?: string | null;
  lastStatusChangedAt?: string;
}

// Thực thể vị trí ô đỗ hỗ trợ mô hình 3D Digital Twin & giao diện
export interface ParkingSpot {
  id?: string;
  spotId: string; // Mã ID duy nhất hoặc SlotCode (VD: "G-A01")
  slotCode?: string; // Định dạng {SlotPrefix}-{ZoneCode}{SlotNumber:D2}
  lotId?: string;
  parkingLotId?: string;
  floorId: string;
  zoneId?: string;
  zoneCode?: string;
  zoneName?: string;
  slotNumber?: number;
  status: SlotStatusString | number;
  slotType?: SlotTypeString | number;
  isNearElevator?: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  rotationY?: number;
  currentPlateNumber?: string | null;
  reservedByUserId?: string | null;
  reservedUntil?: string | null;
  lastStatusChangedAt?: string;
}

export interface BulkCreateSlotsRequest {
  count: number; // 1..200
  startNumber?: number; // Số bắt đầu (nếu bỏ trống, hệ thống tự động tiếp tục)
  slotType?: SlotTypeString; // Mặc định Standard
}

export interface BulkCreateSlotsResult {
  slots: ManagedSlotDto[];
  totalCapacity: number;
}

export interface UpdateSlotRequest {
  slotType?: SlotTypeString;
  isNearElevator?: boolean;
  row?: number | null;
  col?: number | null;
  orientation?: 'vertical' | 'horizontal' | null;
  width?: number | null;
  height?: number | null;
  positionX?: number | null;
  positionY?: number | null;
  positionZ?: number | null;
  rotationY?: number | null;
}

export interface BatchUpdateSlotsRequest {
  slotIds: string[];
  slotType?: SlotTypeString;
  status?: SlotStatusString;
  applySafetySwitch?: boolean; // Mặc định true
}

export interface BatchUpdateSlotsResult {
  updatedCount: number;
  safetySwitchArmedCount: number;
  slots: ManagedSlotDto[];
}

export interface SaveFloorLayoutRequest {
  slots: Array<{
    id: string;
    slotType?: SlotTypeString;
    isNearElevator?: boolean;
    row?: number | null;
    col?: number | null;
    orientation?: 'vertical' | 'horizontal' | null;
    width?: number | null;
    height?: number | null;
    positionX?: number | null;
    positionY?: number | null;
    positionZ?: number | null;
    rotationY?: number | null;
  }>;
}
