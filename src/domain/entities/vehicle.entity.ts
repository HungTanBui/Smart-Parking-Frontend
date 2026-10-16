export type VehicleType = 'unspecify' | 'gas/oil' | 'hybrid' | 'ev' | 'diesel';

export const ENGINE_TYPE_OPTIONS: {
  value: VehicleType;
  label: string;
  icon: string;
  desc: string;
}[] = [
    { value: 'ev', label: 'Điện (EV)', icon: 'electric_car', desc: 'Động cơ thuần điện, ưu tiên trụ sạc' },
    { value: 'gas/oil', label: 'Xăng (Gasoline)', icon: 'local_gas_station', desc: 'Động cơ đốt trong chạy xăng' },
    { value: 'diesel', label: 'Dầu (Diesel)', icon: 'oil_barrel', desc: 'Động cơ dầu Diesel' },
    { value: 'hybrid', label: 'Hybrid', icon: 'eco', desc: 'Lai Xăng - Điện' },
    { value: 'unspecify', label: 'Không xác định', icon: 'help_outline', desc: 'Tùy chọn khác' },
  ];

export function getVehicleTypeLabel(type?: VehicleType | string): string {
  switch (type?.toLowerCase()) {
    case 'ev':
    case 'electric':
    case 'điện':
      return 'Điện';
    case 'gas/oil':
    case 'gasoline':
    case 'xăng':
      return 'Xăng';
    case 'diesel':
    case 'dầu':
      return 'Diesel';
    case 'hybrid':
      return 'Hybrid';
    case 'unspecify':
    default:
      return 'Không xác định';
  }
}

export type VehicleStatus = 'parked' | 'reserved' | 'available';

export interface ActiveParkingSession {
  lotId: string;
  lotName: string;
  slotCode: string;
  zone: string;
  floor: string;
  entryTime: string;
  durationFormatted: string;
  durationMinutes: number;
  currentFee: number;
  gateLpr: string;
  securityNote: string;
  coordinates?: { lat: number; lng: number };
}

export interface ActiveReservation {
  reservationId: string;
  lotId: string;
  lotName: string;
  slotCode: string;
  scheduledTime: string;
  holdExpiresAt: string;
}

export interface SharedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: 'active' | 'pending';
  permissions: string;
  avatarInitials: string;
  invitedAt: string;
}

export interface ParkingHistoryItem {
  id: string;
  lotName: string;
  floorZone: string;
  timeRange: string;
  duration: string;
  fee: number;
  paymentMethod: string;
  paymentStatus: string;
  hasVatInvoice: boolean;
  date: string;
}

export interface Vehicle {
  id: string; // GUID from backend
  vehicleCode?: string; // E.g. "veh-51h-12345"
  licensePlate: string; // E.g. "51H-123.45"
  normalizedPlate: string; // E.g. "51H12345"
  provinceCode: string; // E.g. "51"
  provinceName: string; // E.g. "TP. Hồ Chí Minh"
  vehicleType?: string; // E.g. "Car"
  brand: string; // E.g. "VinFast"
  model: string; // E.g. "VF 8"
  vehicleBrand?: string;
  vehicleModel?: string;
  nickname?: string; // E.g. "Xe gia đình" (maps to customName)
  customName?: string; // Matching backend dataset
  color?: string; // E.g. "Đen Obsidian" (maps to vehicleColor)
  vehicleColor?: string; // Matching backend dataset
  type?: VehicleType; // "ev" | "gas/oil" | "hybrid" | "diesel" | "unspecify"
  typeLabel?: string; // E.g. "Điện", "Xăng", "Diesel", "Hybrid"
  isPrimary: boolean;
  isShared: boolean; // true if accessRole !== 'Owner'
  accessRole?: 'Owner' | 'Shared' | string;
  sharedBy?: string;
  registrationDate: string; // e.g. "16/10/2026"
  createdAt?: string; // ISO datetime
  updatedAt?: string | null;
  rfidTag: string; // E.g. "SP-VN-88492"
  hasImage?: boolean;
  imageUrl?: string | null; // E.g. "/api/vehicles/3fa85f64-5717-4562-b3fc-2c963f66afa6/image"
  odoKm: number;
  totalParks: number;
  totalSpent: number;
  insuranceTier: string;
  ePassSynced: boolean;
  autoPayment: boolean;
  status: VehicleStatus;
  activeParking?: ActiveParkingSession;
  activeReservation?: ActiveReservation;
  sharedUsers: SharedUser[];
  parkingHistory: ParkingHistoryItem[];
  registrationCertificateUrl?: string;
  ownershipStatus: 'verified' | 'pending_review' | 'unverified';
}

export interface ProvinceInfo {
  code: string;
  name: string;
}

export const VIETNAMESE_PROVINCES: Record<string, string> = {
  '11': 'Cao Bằng',
  '12': 'Lạng Sơn',
  '14': 'Quảng Ninh',
  '15': 'Hải Phòng',
  '16': 'Hải Phòng',
  '17': 'Thái Bình',
  '18': 'Nam Định',
  '19': 'Phú Thọ',
  '20': 'Thái Nguyên',
  '21': 'Yên Bái',
  '22': 'Tuyên Quang',
  '23': 'Hà Giang',
  '24': 'Lào Cai',
  '25': 'Lai Châu',
  '26': 'Sơn La',
  '27': 'Điện Biên',
  '28': 'Hòa Bình',
  '29': 'Hà Nội',
  '30': 'Hà Nội',
  '31': 'Hà Nội',
  '32': 'Hà Nội',
  '33': 'Hà Nội',
  '34': 'Hải Dương',
  '35': 'Ninh Bình',
  '36': 'Thanh Hóa',
  '37': 'Nghệ An',
  '38': 'Hà Tĩnh',
  '43': 'Đà Nẵng',
  '47': 'Đắk Lắk',
  '48': 'Đắk Nông',
  '49': 'Lâm Đồng',
  '50': 'TP. Hồ Chí Minh',
  '51': 'TP. Hồ Chí Minh',
  '52': 'TP. Hồ Chí Minh',
  '53': 'TP. Hồ Chí Minh',
  '54': 'TP. Hồ Chí Minh',
  '55': 'TP. Hồ Chí Minh',
  '56': 'TP. Hồ Chí Minh',
  '57': 'TP. Hồ Chí Minh',
  '58': 'TP. Hồ Chí Minh',
  '59': 'TP. Hồ Chí Minh',
  '60': 'Đồng Nai',
  '61': 'Bình Dương',
  '62': 'Long An',
  '63': 'Tiền Giang',
  '64': 'Vĩnh Long',
  '65': 'Cần Thơ',
  '66': 'Đồng Tháp',
  '67': 'An Giang',
  '68': 'Kiên Giang',
  '69': 'Cà Mau',
  '70': 'Tây Ninh',
  '71': 'Bến Tre',
  '72': 'Bà Rịa - Vũng Tàu',
  '73': 'Quảng Bình',
  '74': 'Quảng Trị',
  '75': 'Thừa Thiên Huế',
  '76': 'Quảng Ngãi',
  '77': 'Bình Định',
  '78': 'Phú Yên',
  '79': 'Khánh Hòa',
  '81': 'Gia Lai',
  '82': 'Kon Tum',
  '83': 'Sóc Trăng',
  '84': 'Trà Vinh',
  '85': 'Ninh Thuận',
  '86': 'Bình Thuận',
  '88': 'Vĩnh Phúc',
  '89': 'Hưng Yên',
  '90': 'Hà Nam',
  '92': 'Quảng Nam',
  '93': 'Bình Phước',
  '94': 'Bạc Liêu',
  '95': 'Hậu Giang',
  '97': 'Bắc Kạn',
  '98': 'Bắc Giang',
  '99': 'Bắc Ninh',
};

/**
 * Converts Vietnamese diacritic letters to base Latin uppercase letters.
 * Handles cases where user is using Telex/VNI IME (e.g. 'dd' -> 'Đ' -> 'D', 'aa' -> 'Â' -> 'A').
 */
export function removeVietnameseTones(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Normalizes a license plate according to BR-VEH-02 & Circular 79/2024/TT-BCA
 * Example: "51H - 123.45" -> "51H12345"
 */
export function normalizePlate(plate: string): string {
  return removeVietnameseTones(plate).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Formats a raw license plate string to standard display format:
 * - Ô tô (5 số): 51H12345 -> 51H-123.45
 * - Ô tô (4 số): 29A1234 -> 29A-1234
 * - Ô tô (sê-ri 2 chữ): 29LD12345 -> 29LD-123.45
 * - Xe máy (5 số): 66F187656 -> 66-F1 876.56 (khớp chính xác 2 dòng trên phôi biển mô tô)
 * - Xe máy (4 số): 66F11234 -> 66-F1 1234
 * - Xe máy điện: 29MD187656 -> 29-MD1 876.56
 */
export function formatPlateDisplay(input: string): string {
  if (!input) return '';

  // Helper to format 4-digit or 5-digit number suffix
  const formatSuffix = (suffix: string): string => {
    if (!suffix) return '';
    if (suffix.length <= 4) return suffix; // e.g. 1123 or 1234
    // 5 digits: 3 + dot + 2 (e.g. 876.56 or 123.45)
    return `${suffix.slice(0, 3)}.${suffix.slice(3, 5)}`;
  };

  const rawClean = removeVietnameseTones(input).trim().toUpperCase();

  // 1. Motorbike pattern with explicit separator (hyphen or space)
  // Handles: "12-A6 1123", "12-A6-1123", "12A6-1123", "66-F1 876.56", "29-MD1 876.56"
  const bikeSepMatch = rawClean.match(/^(\d{2})\s*[-]?\s*([A-Z]{1,2}\d)\s*[- ]\s*([0-9.]+)/);
  if (bikeSepMatch) {
    const p = bikeSepMatch[1];
    const s = bikeSepMatch[2];
    const digits = bikeSepMatch[3].replace(/\D/g, '').slice(0, 5);
    return digits ? `${p}-${s} ${formatSuffix(digits)}` : `${p}-${s}`;
  }

  // 2. Car pattern with explicit separator
  // Handles: "51H-123.45", "51H-12345", "29LD-123.45", "12A-456.78"
  const carSepMatch = rawClean.match(/^(\d{2})([A-Z]{1,2})\s*[- ]\s*([0-9.]+)/);
  if (carSepMatch) {
    const p = carSepMatch[1];
    const s = carSepMatch[2];
    const digits = carSepMatch[3].replace(/\D/g, '').slice(0, 5);
    return digits ? `${p}${s}-${formatSuffix(digits)}` : `${p}${s}`;
  }

  const clean = normalizePlate(input);
  if (clean.length <= 3) return clean;

  const province = clean.slice(0, 2);
  const rest = clean.slice(2);

  // Unformatted string rules:
  // Case 1: Electric motorbike - 2 letters + 1 digit (e.g. 29MD187656 -> 29-MD1 876.56)
  if (/^[A-Z]{2}\d\d{4,5}$/.test(rest)) {
    const series = rest.slice(0, 3);
    const suffix = rest.slice(3);
    const formattedNum = formatSuffix(suffix);
    return formattedNum ? `${province}-${series} ${formattedNum}` : `${province}-${series}`;
  }

  // Case 2: 5-digit motorbike - 1 letter + 1 digit + 5 digits (e.g. 66F187656 -> 66-F1 876.56)
  if (/^[A-Z]\d\d{5}$/.test(rest)) {
    const series = rest.slice(0, 2);
    const suffix = rest.slice(2);
    return `${province}-${series} ${formatSuffix(suffix)}`;
  }

  // Case 3: 2-letter car plate (e.g. 29LD12345 -> 29LD-123.45, 51KT12345 -> 51KT-123.45)
  if (/^[A-Z]{2}\d{4,5}$/.test(rest)) {
    const series = rest.slice(0, 2);
    const suffix = rest.slice(2);
    return `${province}${series}-${formatSuffix(suffix)}`;
  }

  // Case 4: Standard 5-digit car plate (e.g. 51H12345 -> 51H-123.45)
  // 1 letter + 5 digits
  if (/^[A-Z]\d{5}$/.test(rest)) {
    const series = rest.slice(0, 1);
    const suffix = rest.slice(1);
    return `${province}${series}-${formatSuffix(suffix)}`;
  }

  // Case 5: 4-digit motorbike (e.g. 66F11234 -> 66-F1 1234)
  if (/^[A-Z]\d\d{4}$/.test(rest)) {
    const series = rest.slice(0, 2);
    const suffix = rest.slice(2);
    return `${province}-${series} ${formatSuffix(suffix)}`;
  }

  // Case 6: 4-digit car plate (e.g. 29A1234 -> 29A-1234)
  if (/^[A-Z]\d{4}$/.test(rest)) {
    const series = rest.slice(0, 1);
    const suffix = rest.slice(1);
    return `${province}${series}-${suffix}`;
  }

  // Fallback default: car format
  const series = rest.replace(/\d+$/, '');
  const suffix = rest.slice(series.length);
  const formattedNum = formatSuffix(suffix);
  return formattedNum ? `${province}${series}-${formattedNum}` : `${province}${series}`;
}

/**
 * Validates a Vietnamese license plate format according to Circular 24/2023/TT-BCA & Circular 79/2024/TT-BCA
 * Supports both cars and motorbikes (including 66-F1 876.56, 12-A6 1123)
 */
export function validateVietnamesePlate(plate: string): {
  isValid: boolean;
  message?: string;
  province?: string;
  vehicleCategory?: 'car' | 'motorbike';
} {
  const normalized = normalizePlate(plate);
  if (normalized.length < 6 || normalized.length > 10) {
    return { isValid: false, message: 'Độ dài biển số không hợp lệ (cần từ 6 - 10 ký tự)' };
  }

  const provinceCode = normalized.slice(0, 2);
  const provinceName = VIETNAMESE_PROVINCES[provinceCode];
  if (!provinceName) {
    return { isValid: false, message: `Mã tỉnh ${provinceCode} không tồn tại trong danh mục Bộ Công An` };
  }

  // Regex pattern for Vietnam plates:
  // - Ô tô: 2 số tỉnh + 1-2 chữ cái + 4-5 số (VD: 51H-123.45, 29A-1234, 29LD-123.45)
  // - Xe máy: 2 số tỉnh + 1 chữ cái + 1 số (hoặc 2 chữ cái như MD/AA) + 4-5 số (VD: 12-A6 1123, 66-F1 876.56, 29-MD1 876.56)
  const plateRegex = /^\d{2}([A-Z]{1,2}\d?|[A-Z]\d)[0-9]{4,5}$/;
  if (!plateRegex.test(normalized)) {
    return { isValid: false, message: 'Định dạng sê-ri biển số không đúng chuẩn (VD: 51H-123.45 hoặc 12-A6 1123)' };
  }

  const rawClean = removeVietnameseTones(plate).trim().toUpperCase();
  const restNorm = normalized.slice(2);

  // If plate has explicit series with digit (e.g. 12-A6 1123 or 12A6-1123 or 66-F1 876.56)
  let isMotorbike = /^\d{2}\s*[-]?\s*[A-Z]{1,2}\d/.test(rawClean);
  if (!isMotorbike) {
    isMotorbike = /^[A-Z]\d/.test(restNorm) || /^[A-Z]{2}\d/.test(restNorm);
  }

  return {
    isValid: true,
    province: provinceName,
    vehicleCategory: isMotorbike ? 'motorbike' : 'car'
  };
}

export interface PlateSegments {
  province: string; // e.g. "51", "66", "29", "12"
  series: string;   // e.g. "H", "A6", "F1", "LD", "MD1"
  numbers: string;  // e.g. "123.45", "1123", "876.56"
}

/**
 * Splits any license plate string (car or motorbike) into standard 3 segments:
 * [province, series, numbers]
 * Handles: "12-A6 1123", "66-F1 876.56", "51H-123.45", "29LD-123.45", "29A1234"
 */
export function parsePlateSegments(plate: string): PlateSegments {
  if (!plate) return { province: '', series: '', numbers: '' };

  const rawClean = removeVietnameseTones(plate).trim().toUpperCase();

  // 1. Motorbike with separator: e.g. "12-A6 1123", "12-A6-1123", "12A6-1123"
  const bikeMatch = rawClean.match(/^(\d{2})\s*[-]?\s*([A-Z]{1,2}\d)\s*[- ]\s*([0-9.]+)/);
  if (bikeMatch) {
    const province = bikeMatch[1];
    const series = bikeMatch[2];
    const digits = bikeMatch[3].replace(/\D/g, '').slice(0, 5);
    const numbers = digits.length === 5 ? `${digits.slice(0, 3)}.${digits.slice(3, 5)}` : digits;
    return { province, series, numbers };
  }

  // 2. Car with separator: e.g. "51H-123.45", "29LD-123.45", "12A-456.78"
  const carMatch = rawClean.match(/^(\d{2})([A-Z]{1,2})\s*[- ]\s*([0-9.]+)/);
  if (carMatch) {
    const province = carMatch[1];
    const series = carMatch[2];
    const digits = carMatch[3].replace(/\D/g, '').slice(0, 5);
    const numbers = digits.length === 5 ? `${digits.slice(0, 3)}.${digits.slice(3, 5)}` : digits;
    return { province, series, numbers };
  }

  // 3. Fallback to normalized unformatted string
  const clean = normalizePlate(plate);
  const province = clean.slice(0, 2);
  const rest = clean.slice(2);

  if (!rest) {
    return { province, series: '', numbers: '' };
  }

  let seriesLength = 1;
  if (/^[A-Z]{2}\d/.test(rest)) {
    seriesLength = 3;
  } else if (/^[A-Z]\d/.test(rest)) {
    seriesLength = 2;
  } else if (/^[A-Z]{2}/.test(rest)) {
    seriesLength = 2;
  }

  const series = rest.slice(0, seriesLength);
  const rawNumbers = rest.slice(seriesLength);

  let numbers = rawNumbers;
  if (rawNumbers.length === 5) {
    numbers = `${rawNumbers.slice(0, 3)}.${rawNumbers.slice(3, 5)}`;
  }

  return { province, series, numbers };
}

/**
 * Combines [province, series, numbers] into fullstring plate with strict segment preservation:
 * e.g. ("12", "A6", "1123") -> "12-A6 1123" (NOT "12A-611.23")
 * e.g. ("66", "F1", "87656") -> "66-F1 876.56"
 * e.g. ("51", "H", "12345") -> "51H-123.45"
 * e.g. ("29", "A", "1234") -> "29A-1234"
 */
export function combinePlateSegments(segments: { province: string; series: string; numbers: string }): string {
  const p = segments.province.replace(/\D/g, '').slice(0, 2);
  const s = removeVietnameseTones(segments.series).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  const rawNum = segments.numbers.replace(/\D/g, '').slice(0, 5);

  if (!p && !s && !rawNum) return '';

  const formatSuffix = (digits: string): string => {
    if (!digits) return '';
    if (digits.length <= 4) return digits; // 4 digits: e.g. 1123
    return `${digits.slice(0, 3)}.${digits.slice(3, 5)}`; // 5 digits: e.g. 123.45
  };

  const formattedNum = formatSuffix(rawNum);

  // If series contains a number (e.g. 'A6', 'F1', 'MD1'), it is definitely a motorbike series
  const isMotorbikeSeries = /\d/.test(s);

  if (isMotorbikeSeries) {
    if (!formattedNum) return s ? `${p}-${s}` : p;
    return `${p}-${s} ${formattedNum}`;
  } else {
    if (!formattedNum) return `${p}${s}`;
    return `${p}${s}-${formattedNum}`;
  }
}

/**
 * Returns human-friendly Vietnamese label for vehicle category:
 * 'Car' -> 'Ô tô'
 * 'Motorbike' -> 'Xe máy'
 */
export function getVehicleCategoryLabel(vehicleType?: string, licensePlate?: string): string {
  // If license plate is a motorbike plate (e.g. "12-A6 1123", "66-F1 876.56")
  if (licensePlate) {
    const check = validateVietnamesePlate(licensePlate);
    if (check.isValid && check.vehicleCategory === 'motorbike') {
      return 'Xe máy';
    }
  }

  if (vehicleType) {
    const vt = vehicleType.toLowerCase();
    if (vt === 'motorbike' || vt === 'motorcycle' || vt === 'xe máy' || vt === 'xe_máy' || vt === 'mô tô') {
      return 'Xe máy';
    }
    if (vt === 'car' || vt === 'oto' || vt === 'ô tô' || vt === 'ô_tô') {
      return 'Ô tô';
    }
    if (vt === 'truck' || vt === 'xe tải') return 'Xe tải';
    if (vt === 'van' || vt === 'xe khách') return 'Xe khách';
  }

  return 'Ô tô';
}

