// Kiểu dữ liệu + hàm định dạng cho trang quản lý bãi đỗ (Admin/Manager).
// Khớp hợp đồng API /api/v1/parking-lots (PARKING_LOT_API_CONTRACT.md): enum trả về dạng CHUỖI,
// thời điểm là UTC (có "Z"), giờ mở cửa / giờ qua đêm là giờ Việt Nam "HH:mm", tiền là số nguyên VND.

export type LotStatus = 'Open' | 'Closed' | 'Maintenance';
export type LotAmenity = 'EvCharging' | 'AccessibleSlots' | 'Security24h' | 'Camera';
export type SlotStatusName = 'Available' | 'Reserved' | 'Occupied' | 'Maintenance';
export type SlotTypeName = 'Standard' | 'VIP' | 'Handicap' | 'EV' | 'SubscriptionOnly';

export interface LotSlotStats {
  total: number;
  available: number;
  reserved: number;
  occupied: number;
  maintenance: number;
  occupancyRate: number;
}

export interface ManagedParkingLot {
  id: string;
  code: string;
  name: string;
  address: string;
  description: string | null;
  latitude: number;
  longitude: number;
  entranceLatitude: number | null;
  entranceLongitude: number | null;
  status: LotStatus;
  statusReason: string | null;
  isActive: boolean;
  is24Hours: boolean;
  openTime: string | null;
  closeTime: string | null;
  contactPhone: string | null;
  heightLimitMeters: number | null;
  isCovered: boolean;
  amenities: LotAmenity[];
  searchRadiusMeters: number;
  supportedVehicleTypes: string[];
  totalFloors: number;
  slots: LotSlotStats;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** Body POST/PUT bãi đỗ. `code` chỉ dùng khi tạo (bỏ trống → backend tự sinh từ tên). */
export interface LotFormValues {
  code?: string | null;
  name: string;
  address: string;
  description?: string | null;
  latitude: number | null;
  longitude: number | null;
  entranceLatitude?: number | null;
  entranceLongitude?: number | null;
  is24Hours: boolean;
  openTime?: string | null;
  closeTime?: string | null;
  contactPhone?: string | null;
  heightLimitMeters?: number | null;
  isCovered: boolean;
  amenities: LotAmenity[];
  searchRadiusMeters?: number | null;
}

export interface LotListQuery {
  search?: string;
  status?: LotStatus | '';
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
}

export interface LotFloor {
  id: string;
  parkingLotId: string;
  floorNumber: number;
  name: string;
  shortName: string;
  slotPrefix: string;
  elevation: number;
  isRooftop: boolean;
  zoneCount: number;
  slotCount: number;
}

export interface LotZone {
  id: string;
  parkingLotId: string;
  floorId: string;
  zoneCode: string;
  zoneName: string;
  description: string | null;
  slotCount: number;
}

export interface LotSlot {
  id: string;
  parkingLotId: string;
  floorId: string;
  zoneId: string;
  zoneCode: string;
  slotCode: string;
  slotNumber: number;
  status: SlotStatusName;
  slotType: SlotTypeName;
  isNearElevator: boolean;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationY: number;
  lastStatusChangedAt: string;
}

export interface FloorFormValues {
  floorNumber: number | null;
  name: string;
  shortName?: string | null;
  slotPrefix?: string | null;
  elevation?: number | null;
  isRooftop: boolean;
}

export interface ZoneFormValues {
  zoneCode?: string;
  zoneName: string;
  description?: string | null;
}

export interface BulkSlotsValues {
  count: number;
  startNumber?: number | null;
  slotType: SlotTypeName;
}

export interface BulkSlotsResult {
  slots: LotSlot[];
  totalCapacity: number;
}

export interface SlotFormValues {
  slotType: SlotTypeName;
  isNearElevator: boolean;
}

export interface LotPricing {
  id: string;
  parkingLotId: string;
  version: number;
  effectiveFrom: string;
  isCurrent: boolean;
  isScheduled: boolean;
  currency: string;
  graceMinutes: number;
  roundingMinutes: number;
  firstBlockMinutes: number;
  firstBlockPrice: number;
  hourlyPrice: number;
  extendedBlockMinutes: number;
  extendedBlockPrice: number;
  overnightFee: number;
  overnightStart: string;
  overnightEnd: string;
  monthlyFee: number;
  maxDynamicMultiplier: number;
  createdAt: string;
  createdBy: string | null;
}

/** Body PUT bảng giá: tạo phiên bản mới. effectiveFrom = ISO UTC, null = áp dụng ngay. */
export interface PricingFormValues {
  effectiveFrom: string | null;
  graceMinutes: number | null;
  roundingMinutes: number | null;
  firstBlockMinutes: number | null;
  firstBlockPrice: number | null;
  hourlyPrice: number | null;
  extendedBlockMinutes: number | null;
  extendedBlockPrice: number | null;
  overnightFee: number | null;
  overnightStart: string;
  overnightEnd: string;
  monthlyFee: number | null;
  maxDynamicMultiplier: number | null;
}

// ── Nhãn tiếng Việt ─────────────────────────────────────────────────────

export const LOT_STATUS_LABELS: Record<LotStatus, string> = {
  Open: 'Mở cửa',
  Closed: 'Đóng cửa',
  Maintenance: 'Bảo trì',
};

export const LOT_STATUS_STYLES: Record<LotStatus, string> = {
  Open: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
  Closed: 'bg-red-500/10 text-red-500 border-red-500/30',
  Maintenance: 'bg-amber-500/10 text-amber-500 border-amber-500/30',
};

export const AMENITY_LABELS: Record<LotAmenity, string> = {
  EvCharging: 'Sạc xe điện',
  AccessibleSlots: 'Chỗ cho người khuyết tật',
  Security24h: 'Bảo vệ 24/7',
  Camera: 'Camera giám sát',
};

export const SLOT_TYPE_LABELS: Record<SlotTypeName, string> = {
  Standard: 'Tiêu chuẩn',
  VIP: 'VIP',
  Handicap: 'Người khuyết tật',
  EV: 'Sạc điện (EV)',
  SubscriptionOnly: 'Thuê bao tháng',
};

export const SLOT_STATUS_LABELS: Record<SlotStatusName, string> = {
  Available: 'Còn trống',
  Reserved: 'Đã đặt trước',
  Occupied: 'Đang đỗ',
  Maintenance: 'Bảo trì',
};

/** Màu trạng thái ô giống bản đồ 2D/3D (biến CSS --status-*). */
export const SLOT_STATUS_COLORS: Record<SlotStatusName, string> = {
  Available: 'var(--status-avail)',
  Reserved: 'var(--status-res)',
  Occupied: 'var(--status-occ)',
  Maintenance: 'var(--status-maint)',
};

// ── Định dạng ───────────────────────────────────────────────────────────

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** 30000 → "30.000 ₫" */
export const formatVnd = (amount: number | null | undefined): string =>
  amount == null ? '—' : `${Math.round(amount).toLocaleString('vi-VN')} ₫`;

/** 90 → "90 phút"; 720 → "720 phút (12 giờ)" */
export const formatMinutes = (minutes: number | null | undefined): string => {
  if (minutes == null) return '—';
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes} phút (${minutes / 60} giờ)`;
  return `${minutes} phút`;
};

/** ISO UTC → "19/10/2026 20:30" theo giờ Việt Nam (UTC+7). */
export const formatVnDateTime = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
};

/** ISO UTC → "19/10/2026" theo giờ Việt Nam. */
export const formatVnDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { timeZone: VN_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
};

/**
 * Giá trị ô <input type="datetime-local"> ("2026-10-20T08:00") hiểu là GIỜ VIỆT NAM → ISO UTC.
 * Không phụ thuộc múi giờ của máy người dùng.
 */
export const vnLocalInputToUtcIso = (value: string): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - VN_OFFSET_MS).toISOString();
};

/** Date → giá trị cho <input type="datetime-local"> theo giờ Việt Nam. */
export const toVnLocalInputValue = (date: Date): string => {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  return vn.toISOString().slice(0, 16);
};

export const formatPercent = (value: number | null | undefined): string =>
  value == null ? '—' : `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

export const formatOpeningHours = (lot: Pick<ManagedParkingLot, 'is24Hours' | 'openTime' | 'closeTime'>): string =>
  lot.is24Hours ? 'Mở cửa 24/7' : `${lot.openTime ?? '--:--'} – ${lot.closeTime ?? '--:--'}`;

export const floorLabel = (floorNumber: number): string =>
  floorNumber === 0 ? 'Tầng trệt' : floorNumber < 0 ? `Tầng hầm ${-floorNumber}` : `Tầng ${floorNumber}`;
