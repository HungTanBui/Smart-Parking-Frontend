// Tầng & Khu vực đỗ xe (ParkingFloor & ParkingZone)
// Đồng bộ với Entity Framework Schema: SmartParking.Parking

/**
 * Thực thể Tầng đỗ xe (ParkingFloor)
 * Đại diện cho từng tầng trong tòa nhà bãi xe (Hầm B1/B2/B3, Trệt G, Lầu 1..N, Sân thượng)
 */
export interface ParkingFloor {
  id: string;
  parkingLotId?: string;
  floorNumber: number; // -10..200: 0 = Trệt/G, 1 = Lầu 1, -1 = Hầm B1, 3 = Sân thượng
  name: string; // Tên hiển thị đầy đủ (VD: "Tầng G (Tầng trệt)")
  shortName: string; // Tên viết tắt hiển thị trên tab (VD: "G", "F1", "F2", "Rooftop")
  slotPrefix: string; // Tiền tố mã ô đỗ (bất biến, VD: "G", "1", "2", "B1")
  elevation: number; // Độ cao theo phương Y trong không gian 3D (m, VD: 0.0, 3.8, 7.6, -3.8)
  isRooftop: boolean; // Có phải sân thượng không có mái che không
  isActive?: boolean;
  zoneCount?: number; // Số lượng khu vực trong tầng
  slotCount?: number; // Số lượng ô đỗ trong tầng

  // Tương thích ngược
  totalSlots?: number;
  availableSlots?: number;
  occupiedSlots?: number;
}

export type FloorDto = ParkingFloor;

export interface CreateFloorRequest {
  floorNumber: number;
  name: string;
  shortName?: string;
  slotPrefix?: string;
  elevation?: number;
  isRooftop?: boolean;
}

export interface UpdateFloorRequest {
  floorNumber: number;
  name: string;
  shortName: string;
  elevation: number;
  isRooftop: boolean;
}

/**
 * Thực thể Khu vực ô đỗ (ParkingZone)
 * Phân chia ô đỗ theo từng khu/lô trong một tầng (Khu A, Khu B, Khu EV sạc điện...)
 */
export interface ParkingZone {
  id: string;
  parkingLotId?: string;
  floorId: string;
  zoneCode: string; // Ký tự mã khu bất biến (VD: "A", "B", "C"...)
  zoneName: string; // Tên hiển thị (VD: "Khu A")
  description?: string | null;
  isActive?: boolean;
  slotCount?: number;

  // Tương thích ngược
  totalSlots?: number;
}

export type ZoneDto = ParkingZone;

export interface CreateZoneRequest {
  zoneCode: string;
  zoneName: string;
  description?: string | null;
}

export interface UpdateZoneRequest {
  zoneName: string;
  description?: string | null;
}

/**
 * Interface tổng hợp hỗ trợ tương thích ngược (ZoneFloor)
 */
export interface ZoneFloor extends Partial<ParkingFloor> {
  id: string;
  name: string;
  floorNumber: number;
}
