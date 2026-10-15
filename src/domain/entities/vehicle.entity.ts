export type VehicleType = 'ev' | 'gasoline' | 'diesel' | 'hybrid' | 'motorbike';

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
  id: string;
  licensePlate: string; // E.g. "51H-123.45"
  normalizedPlate: string; // E.g. "51H12345"
  provinceCode: string; // E.g. "51"
  provinceName: string; // E.g. "TP. Hồ Chí Minh"
  brand: string; // E.g. "VinFast"
  model: string; // E.g. "VF 8"
  nickname: string; // E.g. "Xe gia đình"
  color: string; // E.g. "Đen Obsidian"
  type: VehicleType;
  typeLabel: string; // E.g. "Thuần Điện", "Xăng Tự Động"
  isPrimary: boolean;
  isShared: boolean;
  sharedBy?: string;
  registrationDate: string;
  rfidTag: string; // E.g. "SP-VN-88492"
  imageUrl: string;
  odoKm: number;
  totalParks: number;
  totalSpent: number;
  insuranceTier: string;
  ePassSynced: boolean;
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
 * Normalizes a license plate according to BR-VEH-02 & Circular 79/2024/TT-BCA
 * Example: "51H - 123.45" -> "51H12345"
 */
export function normalizePlate(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Formats a raw license plate string to standard display format:
 * 51H12345 -> 51H-123.45
 * 29A1234 -> 29A-1234
 */
export function formatPlateDisplay(input: string): string {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length <= 3) return clean;
  
  // Detect prefix length (usually 2 numbers + 1 or 2 letters, or 2 numbers + 1 letter + 1 number for motorbikes)
  // Standard cars: 51A, 51H, 29LD, 30F, 51KT
  let prefixEnd = 3;
  if (/^\d{2}[A-Z]{2}/.test(clean)) {
    prefixEnd = 4;
  }

  const prefix = clean.slice(0, prefixEnd);
  const suffix = clean.slice(prefixEnd);

  if (suffix.length <= 3) {
    return `${prefix}-${suffix}`;
  } else if (suffix.length === 4) {
    // E.g. 29A-1234
    return `${prefix}-${suffix}`;
  } else {
    // E.g. 51H-123.45 (5 digits: 3 + dot + 2)
    return `${prefix}-${suffix.slice(0, 3)}.${suffix.slice(3, 5)}`;
  }
}

/**
 * Validates a Vietnamese license plate format according to Circular 79/2024/TT-BCA
 */
export function validateVietnamesePlate(plate: string): { isValid: boolean; message?: string; province?: string } {
  const normalized = normalizePlate(plate);
  if (normalized.length < 6 || normalized.length > 9) {
    return { isValid: false, message: 'Độ dài biển số không hợp lệ (cần từ 6 - 9 ký tự)' };
  }

  const provinceCode = normalized.slice(0, 2);
  const provinceName = VIETNAMESE_PROVINCES[provinceCode];
  if (!provinceName) {
    return { isValid: false, message: `Mã tỉnh ${provinceCode} không tồn tại trong danh mục Bộ Công An` };
  }

  // Regex pattern for Vietnam plates:
  // 2 digits (province) + 1-2 letters (series) + optional 1 digit + 4-5 digits (number)
  const plateRegex = /^\d{2}[A-Z]{1,2}\d?[0-9]{4,5}$/;
  if (!plateRegex.test(normalized)) {
    return { isValid: false, message: 'Định dạng sê-ri biển số không đúng chuẩn (VD: 51H-123.45 hoặc 29A-1234)' };
  }

  return { isValid: true, province: provinceName };
}
