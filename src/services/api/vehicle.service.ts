import { 
  Vehicle, 
  VehicleType, 
  getVehicleTypeLabel,
  normalizePlate, 
  formatPlateDisplay, 
  validateVietnamesePlate, 
  VIETNAMESE_PROVINCES 
} from '@/domain/entities/vehicle.entity';
import { vehicleApiClient, ApiError } from './apiClient';

const DEFAULT_VEHICLES: Vehicle[] = [];

export function generateMaxLimitVehicles(): Vehicle[] {
  return [];
}


/**
 * Item structure received from backend for a vehicle
 * GET api/user/vehicle/my-vehicles
 * receive: http status (+ error), [all vehicles tied to user, each vehicle obj consists of: (vehicle id, license plate, engine type, vehicle brand, vehicle model, custom name, vehicle color)]
 */
export interface ApiVehicleItem {
  id?: string;
  vehicleId?: string;
  'vehicle id'?: string;
  licensePlate?: string;
  'license plate'?: string;
  engineType?: VehicleType | string;
  'engine type'?: VehicleType | string;
  vehicleBrand?: string;
  'vehicle brand'?: string;
  vehicleModel?: string;
  'vehicle model'?: string;
  customName?: string;
  'custom name'?: string;
  vehicleColor?: string;
  'vehicle color'?: string;
  [key: string]: any;
}

/**
 * Payload sent to edit vehicle information
 * POST api/user/vehicle/edit/{vehicleid}
 * send: vehicle color, custom name, engine type / vehicle type
 * receive: http status (+ error), vehicle id, license plate, engine type, vehicle brand, vehicle model, custom name, vehicle color
 */
export interface EditVehiclePayload {
  customName?: string;
  vehicleColor?: string;
  engineType?: VehicleType;
  vehicleType?: VehicleType;
}

/**
 * Payload for registering a new car
 * POST api/user/vehicle/add-vehicle
 * send: license plate (*), engine type (otp), vehicle brand (*), vehicle model (*), custom name (opt), vehicle color (otp), auto payment
 * receive: http status (+ error)
 */
export interface AddVehiclePayload {
  licensePlate: string;
  engineType?: VehicleType;
  vehicleBrand: string;
  vehicleModel: string;
  customName?: string;
  vehicleColor?: string;
  autoPayment?: boolean;
}

/**
 * Response from upload vehicle registration certificate
 * POST api/user/vehicle/add-vehicle-certificate
 * receive: http status (+ error), license plate, vehicle brand, vehicle model, vehicle color
 */
export interface CertificateOcrResult {
  licensePlate?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleColor?: string;
}

export interface RegisterVehicleDto extends AddVehiclePayload {
  registrationCertificate?: File | null;
}

/**
 * Maps raw API vehicle object to rich domain Vehicle entity
 */
export function mapApiVehicleToDomain(raw: any, existingVehicle?: Vehicle): Vehicle {
  const id = String(raw.vehicleId || raw['vehicle id'] || raw.id || raw.VehicleId || existingVehicle?.id || `veh-${Date.now()}`);
  const rawPlate = String(raw.licensePlate || raw['license plate'] || raw.plate || raw.Plate || existingVehicle?.licensePlate || '51H-000.00');
  const formattedPlate = formatPlateDisplay(rawPlate);
  const normalized = normalizePlate(rawPlate);
  const provinceCode = normalized.slice(0, 2);
  const provinceName = VIETNAMESE_PROVINCES[provinceCode] || 'Việt Nam';
  const brand = String(raw.vehicleBrand || raw['vehicle brand'] || raw.brand || raw.Brand || existingVehicle?.brand || 'Khác');
  const model = String(raw.vehicleModel || raw['vehicle model'] || raw.model || raw.Model || existingVehicle?.model || 'Tiêu chuẩn');
  
  const rawNickname = raw.customName ?? raw['custom name'] ?? raw.nickname ?? raw.CustomName;
  const nickname = (rawNickname !== undefined && rawNickname !== null && String(rawNickname).trim() !== '')
    ? String(rawNickname).trim()
    : (existingVehicle?.nickname || `${brand} ${model}`);
    
  const rawColor = raw.vehicleColor ?? raw['vehicle color'] ?? raw.color ?? raw.VehicleColor;
  const color = (rawColor !== undefined && rawColor !== null && String(rawColor).trim() !== '')
    ? String(rawColor).trim()
    : (existingVehicle?.color || 'Màu tiêu chuẩn');

  const rawType = String(raw.engineType || raw['engine type'] || raw.type || raw.EngineType || existingVehicle?.type || 'unspecify').toLowerCase();
  let engineType: VehicleType = 'unspecify';
  if (rawType.includes('ev') || rawType.includes('electric') || rawType === 'điện') {
    engineType = 'ev';
  } else if (rawType.includes('hybrid')) {
    engineType = 'hybrid';
  } else if (rawType.includes('gas') || rawType.includes('oil') || rawType.includes('xăng') || rawType.includes('dầu')) {
    engineType = 'gas/oil';
  }

  if (existingVehicle) {
    return {
      ...existingVehicle,
      id,
      licensePlate: formattedPlate,
      normalizedPlate: normalized,
      provinceCode,
      provinceName,
      brand,
      model,
      nickname,
      color,
      type: engineType,
      typeLabel: getVehicleTypeLabel(engineType),
    };
  }

  return {
    id,
    licensePlate: formattedPlate,
    normalizedPlate: normalized,
    provinceCode,
    provinceName,
    brand,
    model,
    nickname,
    color,
    type: engineType,
    typeLabel: getVehicleTypeLabel(engineType),
    isPrimary: false,
    isShared: false,
    registrationDate: new Date().toLocaleDateString('vi-VN'),
    rfidTag: `SP-VN-${Math.floor(10000 + Math.random() * 89999)}`,
    odoKm: 0,
    totalParks: 0,
    totalSpent: 0,
    insuranceTier: 'Đang cập nhật',
    ePassSynced: true,
    autoPayment: true,
    status: 'available',
    ownershipStatus: 'verified',
    sharedUsers: [],
    parkingHistory: [],
  };
}

let _inMemoryVehicles: Vehicle[] = JSON.parse(JSON.stringify(DEFAULT_VEHICLES));

export const vehicleService = {
  getDefaultVehicles(): Vehicle[] {
    return JSON.parse(JSON.stringify(_inMemoryVehicles));
  },

  resetInMemoryVehicles(): void {
    _inMemoryVehicles = JSON.parse(JSON.stringify(DEFAULT_VEHICLES));
  },

  getMaxLimitVehicles(): Vehicle[] {
    return generateMaxLimitVehicles();
  },

  /**
   * Upload vehicle registration certificate picture (back side of VRC, size < 1MB)
   * POST api/user/vehicle/add-vehicle-certificate
   * Send: vehicle registration certificate pictures
   * Receive: http status (+ error), license plate, vehicle brand, vehicle model, vehicle color
   */
  async addVehicleCertificate(file: File): Promise<{
    status: number;
    error?: string;
    data?: CertificateOcrResult;
    isDemoFallback?: boolean;
  }> {
    const formData = new FormData();
    formData.append('certificate', file, file.name);
    formData.append('picture', file, file.name);
    formData.append('pictures', file, file.name);
    formData.append('file', file, file.name);

    try {
      // Call actual backend endpoint
      const response = await vehicleApiClient.post<any>('/user/vehicle/add-vehicle-certificate', formData);
      const raw = response?.data || response || {};

      const licensePlate = raw.licensePlate || raw.LicensePlate || raw.plate || raw.Plate || '';
      const vehicleBrand = raw.vehicleBrand || raw.VehicleBrand || raw.brand || raw.Brand || '';
      const vehicleModel = raw.vehicleModel || raw.VehicleModel || raw.model || raw.Model || '';
      const vehicleColor = raw.vehicleColor || raw.VehicleColor || raw.color || raw.Color || '';

      return {
        status: 200,
        data: {
          licensePlate: licensePlate ? formatPlateDisplay(licensePlate) : undefined,
          vehicleBrand: vehicleBrand || undefined,
          vehicleModel: vehicleModel || undefined,
          vehicleColor: vehicleColor || undefined,
        },
      };
    } catch (err: any) {
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          error: err.message || `Lỗi máy chủ (${err.status})`,
        };
      }

      return {
        status: 500,
        error: err?.message || 'Không thể quét thông tin cà-vẹt xe từ máy chủ.',
      };
    }
  },

  /**
   * Register a new vehicle
   * POST api/user/vehicle/add-vehicle
   * Send: license plate (*), engine type (otp), vehicle brand (*), vehicle model (*), custom name (opt), vehicle color (otp), auto payment
   * Receive: http status (+ error)
   */
  async addVehicle(payload: AddVehiclePayload): Promise<{
    status: number;
    success: boolean;
    error?: string;
    message?: string;
    vehicle?: Vehicle;
  }> {
    // 1. Validation checks
    const plateValidation = validateVietnamesePlate(payload.licensePlate);
    if (!plateValidation.isValid) {
      return {
        status: 400,
        success: false,
        error: plateValidation.message || 'Biển số xe không đúng chuẩn quy định.',
      };
    }

    if (!payload.vehicleBrand?.trim() || !payload.vehicleModel?.trim()) {
      return {
        status: 400,
        success: false,
        error: 'Vui lòng cung cấp đầy đủ Hãng xe và Dòng xe.',
      };
    }

    const norm = normalizePlate(payload.licensePlate);
    const provinceCode = norm.slice(0, 2);
    const provinceName = VIETNAMESE_PROVINCES[provinceCode] || 'Việt Nam';
    const formattedPlate = formatPlateDisplay(payload.licensePlate);
    const rfidCode = `SP-VN-${Math.floor(10000 + Math.random() * 89999)}`;
    const eType: VehicleType = payload.engineType || 'unspecify';

    const localVehicle: Vehicle = {
      id: `veh-${Date.now()}`,
      licensePlate: formattedPlate,
      normalizedPlate: norm,
      provinceCode,
      provinceName,
      brand: payload.vehicleBrand.trim(),
      model: payload.vehicleModel.trim(),
      nickname: payload.customName?.trim() || `Xe ${payload.vehicleBrand} ${payload.vehicleModel}`,
      color: payload.vehicleColor?.trim() || 'Màu tiêu chuẩn',
      type: eType,
      typeLabel: getVehicleTypeLabel(eType),
      isPrimary: false,
      isShared: false,
      registrationDate: new Date().toLocaleDateString('vi-VN'),
      rfidTag: rfidCode,
      odoKm: 0,
      totalParks: 0,
      totalSpent: 0,
      insuranceTier: 'Đang cập nhật',
      ePassSynced: payload.autoPayment ?? true,
      autoPayment: payload.autoPayment ?? true,
      status: 'available',
      ownershipStatus: 'pending_review',
      sharedUsers: [],
      parkingHistory: [],
    };

    try {
      // Call actual backend API
      const res = await vehicleApiClient.post<any>('/user/vehicle/add-vehicle', {
        licensePlate: payload.licensePlate,
        engineType: payload.engineType || 'unspecify',
        vehicleBrand: payload.vehicleBrand,
        vehicleModel: payload.vehicleModel,
        customName: payload.customName || '',
        vehicleColor: payload.vehicleColor || '',
        autoPayment: payload.autoPayment ?? true,
      });

      const raw = res?.data || res;
      const vehicle = mapApiVehicleToDomain(raw?.vehicle || raw || localVehicle);
      _inMemoryVehicles = [vehicle, ..._inMemoryVehicles.filter((v) => v.id !== vehicle.id)];

      return {
        status: 200,
        success: true,
        message: res?.message || 'Thêm phương tiện thành công!',
        vehicle,
      };
    } catch (err: any) {
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          success: false,
          error: err.message || `Lỗi máy chủ (${err.status})`,
        };
      }

      return {
        status: 500,
        success: false,
        error: err?.message || 'Không thể thêm phương tiện do lỗi kết nối máy chủ.',
      };
    }
  },

  /**
   * Get all vehicles tied to user
   * GET api/user/vehicle/my-vehicles
   * receive: http status (+ error), [all vehicles tied to user, each vehicle obj consists of: (vehicle id, license plate, engine type, vehicle brand, vehicle model, custom name, vehicle color)]
   */
  async getMyVehicles(): Promise<{
    status: number;
    error?: string;
    vehicles: Vehicle[];
    rawVehicles?: ApiVehicleItem[];
  }> {
    try {
      const response = await vehicleApiClient.get<any>('/user/vehicle/my-vehicles');
      const raw = response?.data || response;
      const rawList: any[] = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.vehicles)
        ? raw.vehicles
        : Array.isArray(raw?.data)
        ? raw.data
        : [];

      if (rawList && rawList.length > 0) {
        const mapped = rawList.map((item) => {
          const itemVehicleId = String(item.vehicleId || item['vehicle id'] || item.id || item.VehicleId || '');
          const itemPlate = String(item.licensePlate || item['license plate'] || item.plate || item.Plate || '');
          const norm = normalizePlate(itemPlate);

          const existing = _inMemoryVehicles.find(
            (v) => (itemVehicleId && v.id === itemVehicleId) || (norm && v.normalizedPlate === norm)
          );
          return mapApiVehicleToDomain(item, existing);
        });

        _inMemoryVehicles = mapped;
        return {
          status: 200,
          vehicles: mapped,
          rawVehicles: rawList,
        };
      }

      _inMemoryVehicles = [];
      return {
        status: 200,
        vehicles: [],
        rawVehicles: [],
      };
    } catch (err: any) {
      _inMemoryVehicles = [];
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          error: err.message || `Lỗi máy chủ (${err.status})`,
          vehicles: [],
        };
      }

      return {
        status: 500,
        error: err?.message || 'Không thể tải danh sách phương tiện từ máy chủ.',
        vehicles: [],
      };
    }
  },

  /**
   * Modify info of a vehicle
   * POST api/user/vehicle/edit/{vehicleid}
   * send: vehicle color, custom name
   * receive: http status (+ error), vehicle id, license plate, engine type, vehicle brand, vehicle model, custom name, vehicle color
   */
  async editVehicle(
    vehicleId: string,
    payload: EditVehiclePayload
  ): Promise<{
    status: number;
    success: boolean;
    error?: string;
    vehicle?: Vehicle;
  }> {
    const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);
    const nextEngineType = payload.engineType || payload.vehicleType;

    try {
      const requestBody = {
        customName: payload.customName ?? '',
        vehicleColor: payload.vehicleColor ?? '',
        ...(nextEngineType ? { engineType: nextEngineType, vehicleType: nextEngineType } : {}),
        'custom name': payload.customName ?? '',
        'vehicle color': payload.vehicleColor ?? '',
        ...(nextEngineType ? { 'engine type': nextEngineType, 'vehicle type': nextEngineType } : {}),
      };

      const response = await vehicleApiClient.post<any>(
        `/user/vehicle/edit/${encodeURIComponent(vehicleId)}`,
        requestBody
      );

      const raw = response?.data || response;
      const updatedVehicle = mapApiVehicleToDomain(
        raw?.vehicle || raw?.data || raw || {
          id: vehicleId,
          customName: payload.customName,
          vehicleColor: payload.vehicleColor,
          engineType: nextEngineType,
        },
        existing
      );

      // If engineType was explicitly modified, make sure it is reflected on domain vehicle
      if (nextEngineType) {
        updatedVehicle.type = nextEngineType;
        updatedVehicle.typeLabel = getVehicleTypeLabel(nextEngineType);
      }

      // Update in memory cache
      const index = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (index !== -1) {
        _inMemoryVehicles[index] = updatedVehicle;
      } else {
        _inMemoryVehicles.push(updatedVehicle);
      }

      return {
        status: 200,
        success: true,
        vehicle: updatedVehicle,
      };
    } catch (err: any) {
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          success: false,
          error: err.message || `Lỗi máy chủ (${err.status})`,
        };
      }

      return {
        status: 500,
        success: false,
        error: err?.message || 'Không thể cập nhật thông tin phương tiện.',
      };
    }
  },

  /**
   * Remove vehicle
   * POST api/user/vehicle/remove/{vehicleid}
   * receive: http status (+ error)
   */
  async removeVehicle(vehicleId: string): Promise<{
    status: number;
    success: boolean;
    error?: string;
  }> {
    try {
      await vehicleApiClient.post<any>(
        `/user/vehicle/remove/${encodeURIComponent(vehicleId)}`,
        {}
      );

      _inMemoryVehicles = _inMemoryVehicles.filter((v) => v.id !== vehicleId);

      return {
        status: 200,
        success: true,
      };
    } catch (err: any) {
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          success: false,
          error: err.message || `Lỗi máy chủ (${err.status})`,
        };
      }

      return {
        status: 500,
        success: false,
        error: err?.message || 'Không thể gỡ phương tiện khỏi hệ thống.',
      };
    }
  },

  /**
   * Validates and registers a new vehicle in the local collection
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

    // 4. Call addVehicle API
    const result = await this.addVehicle({
      licensePlate: dto.licensePlate,
      engineType: dto.engineType || 'unspecify',
      vehicleBrand: dto.vehicleBrand,
      vehicleModel: dto.vehicleModel,
      customName: dto.customName,
      vehicleColor: dto.vehicleColor,
      autoPayment: dto.autoPayment,
    });

    if (!result.success) {
      const isConflict = result.status === 409 || (result.error && (result.error.includes('tồn tại') || result.error.includes('liên kết') || result.error.includes('xung đột')));
      return {
        success: false,
        conflict: !!isConflict,
        error: result.error || 'Không thể đăng ký phương tiện.',
      };
    }

    return {
      success: true,
      vehicle: result.vehicle,
    };
  },

  /**
   * Checks if vehicle can be removed (OR-USER-08)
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
