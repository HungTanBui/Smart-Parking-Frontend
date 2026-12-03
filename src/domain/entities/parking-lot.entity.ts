import { ParkingFloor, ParkingZone } from './zone-floor.entity';

// Trạng thái vận hành của Bãi xe (ParkingLotStatus)
export type ParkingLotStatus = 'Open' | 'Closed' | 'Maintenance';

// Tiện ích bãi xe (LotAmenities)
export type LotAmenity = 'EvCharging' | 'AccessibleSlots' | 'Security24h' | 'Camera';

// Loại phương tiện được hỗ trợ (SupportedVehicleTypes): hệ thống chỉ hỗ trợ ô tô (OR-LOT-10)
export type SupportedVehicleType = 'Car';

// Thống kê phân bổ ô đỗ trực thời gian thực (LotSlotCounts)
export interface LotSlotCounts {
  total: number;
  available: number;
  reserved: number;
  occupied: number;
  maintenance: number;
  unavailable?: number;
  occupancyRate: number; // Tỉ lệ % lấp đầy ((occupied + reserved) * 100 / total)
}

// Bãi đỗ xe (ParkingLot)
// Đồng bộ hoàn chỉnh với Entity Framework: SmartParking.Parking.Domain.Entities.ParkingLot
export interface ParkingLot {
  id: string;
  code: string; // URL-safe slug unique (VD: "bai-xe-nguyen-hue", "LOT-CENTRAL-01")
  name: string; // Tên cơ sở bãi xe
  address: string; // Địa chỉ vật lý
  description?: string | null; // Mô tả cơ sở
  latitude: number; // WGS84 Vĩ độ (-90..90)
  longitude: number; // WGS84 Kinh độ (-180..180)
  entranceLatitude?: number | null; // Tọa độ cổng vào
  entranceLongitude?: number | null; // Tọa độ cổng vào
  status: ParkingLotStatus | string; // 'Open' | 'Closed' | 'Maintenance'
  statusReason?: string | null; // Lý do chuyển đổi trạng thái
  isActive: boolean; // Soft-deactivation (false ẩn khỏi truy vấn công khai)
  is24Hours: boolean; // Mở 24/7 (nếu false cần openTime và closeTime)
  openTime?: string | null; // 'HH:mm'
  closeTime?: string | null; // 'HH:mm'
  contactPhone?: string | null; // Số điện thoại liên hệ
  heightLimitMeters?: number | null; // Chiều cao giới hạn (m)
  isCovered: boolean; // Có mái che / bãi trong nhà
  amenities?: LotAmenity[] | string[] | number; // Danh sách tiện ích
  searchRadiusMeters?: number; // Bán kính tìm kiếm (m, mặc định 1000)
  supportedVehicleTypes?: SupportedVehicleType[] | string[] | number; // Loại phương tiện
  totalFloors: number; // Tổng số tầng
  totalCapacity: number; // Tổng công suất ô đỗ
  penaltySlotCount?: number;
  availablePenaltySlotCount?: number;
  width: number; // Chiều rộng 3D (m) - trục X (mặc định 86f)
  depth: number; // Chiều sâu 3D (m) - trục Z (mặc định 42f)
  floorHeight: number; // Chiều cao mỗi tầng (m) - trục Y (mặc định 3.8f)
  slots?: LotSlotCounts; // Thống kê phân bổ ô đỗ
  createdAt?: string; // ISO UTC
  createdBy?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
  managerId?: string | null; // Chủ bãi (Manager) — chỉ trả cho Admin và chính Manager đó

  // US-3.2: Trường bổ sung cho Lọc & Sắp xếp
  hourlyPrice?: number | null; // Giá theo giờ hiện hành (VND)
  distanceMeters?: number | null; // Khoảng cách tới vị trí người dùng (mét)
  distanceText?: string | null; // Chuỗi hiển thị khoảng cách thân thiện (VD: "450 m", "1.2 km")
  hasEvCharging?: boolean; // Bãi có hỗ trợ trạm sạc xe điện EV hay không

  // Hỗ trợ tương thích ngược cho giao diện & dữ liệu nạp
  gps?: {
    latitude: number;
    longitude: number;
  };
  layoutUrl?: string; // Đường dẫn tải file layout JSON riêng biệt
  floors?: ParkingFloor[];
  zones?: ParkingZone[];
}

export type ParkingLotDto = ParkingLot;

export interface CreateParkingLotRequest {
  code?: string;
  name: string;
  address: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  entranceLatitude?: number | null;
  entranceLongitude?: number | null;
  is24Hours?: boolean;
  openTime?: string | null;
  closeTime?: string | null;
  contactPhone?: string | null;
  heightLimitMeters?: number | null;
  isCovered?: boolean;
  amenities?: LotAmenity[] | string[];
  searchRadiusMeters?: number;
  supportedVehicleTypes?: SupportedVehicleType[] | string[];
  totalFloors?: number;
  totalCapacity?: number;
  width?: number;
  depth?: number;
  floorHeight?: number;
}

export interface UpdateParkingLotRequest {
  name: string;
  address: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  entranceLatitude?: number | null;
  entranceLongitude?: number | null;
  is24Hours?: boolean;
  openTime?: string | null;
  closeTime?: string | null;
  contactPhone?: string | null;
  heightLimitMeters?: number | null;
  isCovered?: boolean;
  amenities?: LotAmenity[] | string[];
  searchRadiusMeters?: number;
  supportedVehicleTypes?: SupportedVehicleType[] | string[];
}

export interface ChangeParkingLotStatusRequest {
  status: ParkingLotStatus;
  reason?: string | null;
}

export interface ParkingLotListResponse {
  items: ParkingLotDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
