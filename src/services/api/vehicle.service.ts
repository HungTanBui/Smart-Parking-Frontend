import { 
  Vehicle, 
  VehicleType, 
  normalizePlate, 
  formatPlateDisplay, 
  validateVietnamesePlate, 
  VIETNAMESE_PROVINCES 
} from '@/domain/entities/vehicle.entity';

// Default mock vehicles matching concept screen
const DEFAULT_VEHICLES: Vehicle[] = [
  {
    id: 'veh-51h-12345',
    licensePlate: '51H-123.45',
    normalizedPlate: '51H12345',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    brand: 'VinFast',
    model: 'VF 8',
    nickname: 'Xe gia đình',
    color: 'Đen Obsidian',
    type: 'ev',
    typeLabel: 'Thuần Điện',
    isPrimary: true,
    isShared: false,
    registrationDate: '12/03/2023',
    rfidTag: 'SP-VN-88492',
    imageUrl: 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?q=80&w=1200&auto=format&fit=crop',
    odoKm: 18420,
    totalParks: 142,
    totalSpent: 4850000,
    insuranceTier: 'Toàn diện (PVI)',
    ePassSynced: true,
    status: 'parked',
    ownershipStatus: 'verified',
    activeParking: {
      lotId: 'lot-nguyen-hue',
      lotName: 'TTTM Nguyễn Huệ Plaza',
      slotCode: 'B1-A-012',
      zone: 'Khu vực A (Ưu tiên xe điện EV)',
      floor: 'Tầng Hầm B1',
      entryTime: '11:15 • Nay',
      durationFormatted: '1h 45m',
      durationMinutes: 105,
      currentFee: 40000,
      gateLpr: 'Camera LPR-02',
      securityNote: 'Bãi đỗ có bảo vệ giám sát 24/7 & camera an ninh',
      coordinates: { lat: 10.7742, lng: 106.7028 },
    },
    sharedUsers: [
      {
        id: 'user-shared-1',
        name: 'Nguyễn Anh Tuấn',
        email: 'anhtuan.nguyen@email.vn',
        phone: '0988 123 456',
        status: 'active',
        permissions: 'Cấp toàn quyền mở cổng & thanh toán',
        avatarInitials: 'AT',
        invitedAt: '15/01/2024',
      },
      {
        id: 'user-shared-2',
        name: 'Lê Hoàng',
        email: 'hoangle.88@gmail.com',
        phone: '0912 999 888',
        status: 'pending',
        permissions: 'Chỉ quyền vào/ra bãi',
        avatarInitials: 'LH',
        invitedAt: 'Lời mời gửi lúc 09:30',
      },
    ],
    parkingHistory: [
      {
        id: 'TX-20240510-01',
        lotName: 'Tòa nhà Landmark 81 • Hầm B2',
        floorZone: 'Hầm B2 - Ô C04',
        timeRange: '10/05/2024 • 08:30 - 12:45',
        duration: '4h 15m',
        fee: 75000,
        paymentMethod: 'Ví SPV',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: true,
        date: '10/05/2024',
      },
      {
        id: 'TX-20240508-02',
        lotName: 'Bãi xe Nhà hát Thành phố',
        floorZone: 'Khu ngoài trời - Ô A12',
        timeRange: '08/05/2024 • 19:10 - 22:00',
        duration: '2h 50m',
        fee: 50000,
        paymentMethod: 'MoMo',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: true,
        date: '08/05/2024',
      },
      {
        id: 'TX-20240502-03',
        lotName: 'Sân bay Tân Sơn Nhất - Ga Quốc Nội',
        floorZone: 'Nhà để xe TCP - Tầng 3',
        timeRange: '02/05/2024 • 06:00 - 18:30',
        duration: '12h 30m',
        fee: 180000,
        paymentMethod: 'VETC Auto',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: true,
        date: '02/05/2024',
      },
    ],
  },
  {
    id: 'veh-51k-92811',
    licensePlate: '51K-928.11',
    normalizedPlate: '51K92811',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    brand: 'Mazda',
    model: 'CX-5',
    nickname: 'Xe đi làm',
    color: 'Đỏ Pha Lê',
    type: 'gasoline',
    typeLabel: 'Xăng Tự Động',
    isPrimary: false,
    isShared: false,
    registrationDate: '05/08/2023',
    rfidTag: 'SP-VN-19042',
    imageUrl: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=1200&auto=format&fit=crop',
    odoKm: 9800,
    totalParks: 58,
    totalSpent: 1950000,
    insuranceTier: 'Bảo Việt AutoCare',
    ePassSynced: true,
    status: 'reserved',
    ownershipStatus: 'verified',
    activeReservation: {
      reservationId: 'RES-883921',
      lotId: 'lot-bitexco',
      lotName: 'Bitexco Garage',
      slotCode: 'A-024',
      scheduledTime: '14:00 hôm nay',
      holdExpiresAt: '14:15 hôm nay',
    },
    sharedUsers: [],
    parkingHistory: [
      {
        id: 'TX-20240420-01',
        lotName: 'Bitexco Financial Tower',
        floorZone: 'Hầm B1 - Ô B08',
        timeRange: '20/04/2024 • 09:00 - 17:30',
        duration: '8h 30m',
        fee: 120000,
        paymentMethod: 'Ví SPV',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: true,
        date: '20/04/2024',
      },
    ],
  },
  {
    id: 'veh-30a-67890',
    licensePlate: '30A-678.90',
    normalizedPlate: '30A67890',
    provinceCode: '30',
    provinceName: 'Hà Nội',
    brand: 'Hyundai',
    model: 'Tucson',
    nickname: 'Xe gia đình mượn',
    color: 'Trắng Polar',
    type: 'gasoline',
    typeLabel: 'Xăng Tự Động',
    isPrimary: false,
    isShared: true,
    sharedBy: 'Trần B*** (0903***789)',
    registrationDate: '10/11/2022',
    rfidTag: 'SP-VN-55219',
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=1200&auto=format&fit=crop',
    odoKm: 34100,
    totalParks: 24,
    totalSpent: 820000,
    insuranceTier: 'Bảo Minh',
    ePassSynced: false,
    status: 'available',
    ownershipStatus: 'verified',
    sharedUsers: [],
    parkingHistory: [
      {
        id: 'TX-20240315-01',
        lotName: 'Keangnam Landmark 72',
        floorZone: 'Hầm B3 - Ô D11',
        timeRange: '15/03/2024 • 14:00 - 16:30',
        duration: '2h 30m',
        fee: 45000,
        paymentMethod: 'MoMo',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: false,
        date: '15/03/2024',
      },
    ],
  },
];

// Generate 10 vehicles for limit scenario (BR-VEH-01)
export function generateMaxLimitVehicles(): Vehicle[] {
  const brandList = ['Toyota Camry', 'Honda CR-V', 'Kia Carnival', 'Porsche Macan', 'BMW 330i', 'Mercedes C300', 'VinFast VF 9'];
  const colors = ['Trắng Ngọc Trai', 'Xám Xi Măng', 'Xanh Cavansite', 'Bạc Diamond', 'Đen Ánh Kim', 'Đỏ Ruby', 'Vàng Cát'];

  const extraVehicles: Vehicle[] = brandList.map((bm, index) => {
    const num = 1000 + index * 111;
    const plate = `51L-${num.toString().slice(0, 3)}.${num.toString().slice(3)}0`;
    const [b, ...mParts] = bm.split(' ');
    return {
      id: `veh-extra-${index}`,
      licensePlate: plate,
      normalizedPlate: normalizePlate(plate),
      provinceCode: '51',
      provinceName: 'TP. Hồ Chí Minh',
      brand: b,
      model: mParts.join(' '),
      nickname: `Xe ${index + 4}`,
      color: colors[index % colors.length],
      type: (index % 2 === 0 ? 'gasoline' : 'ev') as VehicleType,
      typeLabel: index % 2 === 0 ? 'Xăng Tự Động' : 'Thuần Điện',
      isPrimary: false,
      isShared: false,
      registrationDate: '01/01/2024',
      rfidTag: `SP-VN-${40000 + index}`,
      imageUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?q=80&w=1200&auto=format&fit=crop',
      odoKm: 5000 + index * 1200,
      totalParks: 12 + index * 3,
      totalSpent: 450000 + index * 100000,
      insuranceTier: 'Toàn diện',
      ePassSynced: true,
      status: 'available',
      ownershipStatus: 'verified',
      sharedUsers: [],
      parkingHistory: [],
    };
  });

  return [...DEFAULT_VEHICLES, ...extraVehicles];
}

export interface RegisterVehicleDto {
  licensePlate: string;
  brand: string;
  model: string;
  nickname?: string;
  color?: string;
  type: VehicleType;
  registrationCertificate?: File | null;
  ePassSynced?: boolean;
}

export const vehicleService = {
  getDefaultVehicles(): Vehicle[] {
    return JSON.parse(JSON.stringify(DEFAULT_VEHICLES));
  },

  getMaxLimitVehicles(): Vehicle[] {
    return generateMaxLimitVehicles();
  },

  /**
   * Validates and registers a new vehicle
   * Implements BR-VEH-01, BR-VEH-02, LC-04, OR-USER-07
   */
  async registerVehicle(
    currentList: Vehicle[],
    dto: RegisterVehicleDto
  ): Promise<{ success: boolean; vehicle?: Vehicle; conflict?: boolean; error?: string }> {
    // 1. Check max limit (BR-VEH-01: Max 10 vehicles)
    const personalVehicles = currentList.filter(v => !v.isShared);
    if (personalVehicles.length >= 10) {
      return {
        success: false,
        error: 'Tài khoản cá nhân đã đạt giới hạn tối đa 10 xe (Quy định BR-VEH-01). Vui lòng gỡ bớt xe hoặc liên hệ bộ phận hỗ trợ doanh nghiệp.',
      };
    }

    // 2. Validate Vietnamese license plate format (LC-04)
    const plateValidation = validateVietnamesePlate(dto.licensePlate);
    if (!plateValidation.isValid) {
      return {
        success: false,
        error: plateValidation.message || 'Biển số không hợp lệ theo quy định Thông tư 79/2024/TT-BCA.',
      };
    }

    const norm = normalizePlate(dto.licensePlate);

    // 3. Check duplicate in user's active vehicle list (BR-VEH-02)
    const alreadyExistsInAccount = currentList.some(v => v.normalizedPlate === norm);
    if (alreadyExistsInAccount) {
      return {
        success: false,
        error: `Biển số ${formatPlateDisplay(dto.licensePlate)} đã có trong danh mục phương tiện của bạn.`,
      };
    }

    // 4. Simulate conflict check with other accounts (OR-USER-07)
    // If license plate contains "928" or conflict simulated pattern
    if (norm.includes('928') || norm.includes('88888')) {
      return {
        success: false,
        conflict: true,
        error: `Biển số ${formatPlateDisplay(dto.licensePlate)} hiện đang được liên kết với một tài khoản người dùng khác (Nguyễn T***).`,
      };
    }

    // 5. Create new vehicle entity
    const provinceCode = norm.slice(0, 2);
    const provinceName = VIETNAMESE_PROVINCES[provinceCode] || 'Việt Nam';
    const formattedPlate = formatPlateDisplay(dto.licensePlate);
    const rfidCode = `SP-VN-${Math.floor(10000 + Math.random() * 89999)}`;

    const newVehicle: Vehicle = {
      id: `veh-${Date.now()}`,
      licensePlate: formattedPlate,
      normalizedPlate: norm,
      provinceCode,
      provinceName,
      brand: dto.brand.trim() || 'VinFast',
      model: dto.model.trim() || 'VF 7',
      nickname: dto.nickname?.trim() || 'Xe mới thêm',
      color: dto.color?.trim() || 'Trắng Ngọc Trai',
      type: dto.type || 'ev',
      typeLabel: dto.type === 'ev' ? 'Thuần Điện' : dto.type === 'hybrid' ? 'Hybrid Xăng-Điện' : 'Xăng Tự Động',
      isPrimary: currentList.length === 0,
      isShared: false,
      registrationDate: new Date().toLocaleDateString('vi-VN'),
      rfidTag: rfidCode,
      imageUrl: dto.type === 'ev'
        ? 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?q=80&w=1200&auto=format&fit=crop'
        : 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=1200&auto=format&fit=crop',
      odoKm: 0,
      totalParks: 0,
      totalSpent: 0,
      insuranceTier: 'Đang cập nhật',
      ePassSynced: dto.ePassSynced ?? true,
      status: 'available',
      ownershipStatus: dto.registrationCertificate ? 'pending_review' : 'unverified',
      sharedUsers: [],
      parkingHistory: [],
    };

    return {
      success: true,
      vehicle: newVehicle,
    };
  },

  /**
   * Checks if vehicle can be removed (OR-USER-08)
   * Cannot be deleted if has open parking session or active reservation/subscription
   */
  canDeleteVehicle(vehicle: Vehicle): { canDelete: boolean; reason?: string } {
    if (vehicle.status === 'parked' || vehicle.activeParking) {
      return {
        canDelete: false,
        reason: `Phương tiện ${vehicle.licensePlate} đang có phiên đỗ xe diễn ra tại ${vehicle.activeParking?.lotName || 'Bãi đỗ'}. Vui lòng thanh toán và hoàn tất phiên đỗ trước khi xóa.`,
      };
    }

    if (vehicle.status === 'reserved' || vehicle.activeReservation) {
      return {
        canDelete: false,
        reason: `Phương tiện ${vehicle.licensePlate} đang có lịch đặt chỗ trước tại ${vehicle.activeReservation?.lotName || 'Bãi đỗ'}. Vui lòng hủy đặt chỗ trước khi xóa.`,
      };
    }

    if (vehicle.isShared) {
      return {
        canDelete: false,
        reason: `Đây là xe được chia sẻ từ ${vehicle.sharedBy || 'chủ sở hữu'}. Bạn không có quyền xóa xe này, hãy liên hệ chủ xe để gỡ quyền.`,
      };
    }

    return { canDelete: true };
  },

  /**
   * Checkout parking session (Payment & barrier open)
   */
  checkoutParking(vehicle: Vehicle): Vehicle {
    const updated = { ...vehicle };
    if (updated.activeParking) {
      const historyItem = {
        id: `TX-${Date.now()}`,
        lotName: updated.activeParking.lotName,
        floorZone: `${updated.activeParking.floor} - ${updated.activeParking.slotCode}`,
        timeRange: `${updated.activeParking.entryTime} - Vừa xong`,
        duration: updated.activeParking.durationFormatted,
        fee: updated.activeParking.currentFee,
        paymentMethod: 'Ví SPV',
        paymentStatus: 'Đã thanh toán',
        hasVatInvoice: true,
        date: new Date().toLocaleDateString('vi-VN'),
      };
      updated.parkingHistory = [historyItem, ...(updated.parkingHistory || [])];
      updated.totalParks = (updated.totalParks || 0) + 1;
      updated.totalSpent = (updated.totalSpent || 0) + updated.activeParking.currentFee;
      delete updated.activeParking;
      updated.status = 'available';
    }
    return updated;
  },
};
