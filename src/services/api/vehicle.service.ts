import { 
  Vehicle, 
  VehicleType, 
  SharedUser,
  getVehicleTypeLabel,
  normalizePlate, 
  formatPlateDisplay, 
  validateVietnamesePlate, 
  VIETNAMESE_PROVINCES 
} from '@/domain/entities/vehicle.entity';
import { vehicleApiClient, ApiError, VEHICLE_API_URL } from './apiClient';

/**
 * Backend response model for a vehicle
 * GET /api/vehicles, GET /api/vehicles/{id}, POST /api/vehicles, PUT /api/vehicles/{id}
 */
export interface VehicleResponse {
  id: string; // GUID
  vehicleCode: string;
  licensePlate: string;
  normalizedLicensePlate: string;
  vehicleType: string;
  engineType: string; // 'ev' | 'gas/oil' | 'hybrid'
  vehicleBrand: string;
  vehicleModel: string;
  customName: string;
  vehicleColor: string;
  autoPayment: boolean;
  hasImage: boolean;
  imageUrl: string | null;
  accessRole: 'Owner' | 'Shared' | string;
  createdAt: string;
  updatedAt: string | null;
}

/**
 * Request payload for creating a new vehicle
 * POST /api/vehicles
 */
export interface CreateVehicleRequest {
  licensePlate: string;
  vehicleType?: string; // "Car" (default)
  engineType?: VehicleType | string; // "ev" | "gas/oil" (default) | "hybrid"
  vehicleBrand: string;
  vehicleModel?: string;
  customName?: string;
  vehicleColor?: string;
  autoPayment?: boolean;
}

/**
 * Request payload for full update of a vehicle
 * PUT /api/vehicles/{id}
 */
export interface UpdateVehicleRequest {
  licensePlate: string;
  vehicleType: string; // "Car"
  engineType: VehicleType | string; // "ev" | "gas/oil" | "hybrid"
  vehicleBrand: string;
  vehicleModel: string;
  customName: string;
  vehicleColor: string;
  autoPayment: boolean;
}

/**
 * Flexible update DTO for frontend callers
 */
export interface UpdateVehicleDto {
  licensePlate?: string;
  vehicleType?: string;
  engineType?: VehicleType | string;
  vehicleBrand?: string;
  vehicleModel?: string;
  customName?: string;
  vehicleColor?: string;
  autoPayment?: boolean;
}

/**
 * Response from upload vehicle registration certificate (OCR)
 * POST /api/vehicles/certificate/ocr
 */
export interface CertificateOcrResult {
  licensePlate?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleColor?: string;
  needsReview?: string[];
}

export interface RegisterVehicleDto extends CreateVehicleRequest {
  registrationCertificate?: File | null;
  vehicleImage?: File | null;
}

/**
 * Payload for sharing vehicle access (BR-VEH-03)
 * Strict email-only sharing & Entry-only permission
 */
export interface ShareVehiclePayload {
  recipientEmail: string;
  recipientName?: string;
}

/**
 * Result returned when verifying prospective recipient user in system DB
 */
export interface CheckRecipientResult {
  userId: string;
  email: string;
  fullName: string;
  role: string;
}

/**
 * Maps raw API vehicle object to rich domain Vehicle entity
 */
export function mapApiVehicleToDomain(raw: any, existingVehicle?: Vehicle): Vehicle {
  const id = String(raw.id || raw.vehicleId || raw['vehicle id'] || existingVehicle?.id || '');
  const vehicleCode = String(raw.vehicleCode || raw.code || existingVehicle?.vehicleCode || (id ? `veh-${id.slice(0, 8)}` : ''));
  const rawPlate = String(raw.licensePlate || raw['license plate'] || raw.plate || existingVehicle?.licensePlate || '51H-000.00');
  const formattedPlate = formatPlateDisplay(rawPlate);
  const normalized = String(raw.normalizedLicensePlate || raw.normalizedPlate || normalizePlate(rawPlate));
  const provinceCode = normalized.slice(0, 2);
  const provinceName = VIETNAMESE_PROVINCES[provinceCode] || 'Việt Nam';
  const brand = String(raw.vehicleBrand || raw['vehicle brand'] || raw.brand || existingVehicle?.brand || 'Khác');
  const model = String(raw.vehicleModel || raw['vehicle model'] || raw.model || existingVehicle?.model || '').trim();
  const vehicleType = String(raw.vehicleType || existingVehicle?.vehicleType || 'Car');
  
  const rawNickname = raw.customName ?? raw['custom name'] ?? raw.nickname;
  const fallbackDisplayName = [brand, model].filter(Boolean).join(' ') || 'Xe ô tô';
  const nickname = (rawNickname !== undefined && rawNickname !== null && String(rawNickname).trim() !== '')
    ? String(rawNickname).trim()
    : (existingVehicle?.nickname || fallbackDisplayName);
    
  const rawColor = raw.vehicleColor ?? raw['vehicle color'] ?? raw.color;
  const color = (rawColor !== undefined && rawColor !== null && String(rawColor).trim() !== '')
    ? String(rawColor).trim()
    : (existingVehicle?.color || 'Màu tiêu chuẩn');

  const rawEngineType = String(raw.engineType || raw['engine type'] || raw.type || existingVehicle?.type || 'gas/oil').toLowerCase();
  let engineType: VehicleType = 'gas/oil';
  if (rawEngineType.includes('hybrid')) {
    engineType = 'hybrid';
  } else if (rawEngineType.includes('ev') || rawEngineType.includes('electric') || rawEngineType === 'điện') {
    engineType = 'ev';
  } else if (
    rawEngineType.includes('gas') ||
    rawEngineType.includes('oil') ||
    rawEngineType.includes('diesel') ||
    rawEngineType.includes('xăng') ||
    rawEngineType.includes('dầu')
  ) {
    engineType = 'gas/oil';
  }

  const accessRole = String(raw.accessRole || existingVehicle?.accessRole || 'Owner');
  const isShared = accessRole.toLowerCase() !== 'owner';
  // BR-VEH-03: Shared users have Entry-Only permission and do NOT share wallet/auto-pay. Auto-pay is always off (false) for shared users.
  const autoPayment = isShared ? false : Boolean(raw.autoPayment ?? existingVehicle?.autoPayment ?? false);
  const hasImage = Boolean(raw.hasImage ?? existingVehicle?.hasImage ?? false);
  const rawImageUrl = raw.imageUrl ?? existingVehicle?.imageUrl ?? null;
  const createdAt = raw.createdAt || existingVehicle?.createdAt || new Date().toISOString();
  const registrationDate = createdAt ? new Date(createdAt).toLocaleDateString('vi-VN') : (existingVehicle?.registrationDate || new Date().toLocaleDateString('vi-VN'));

  return {
    ...(existingVehicle || {}),
    id,
    vehicleCode,
    licensePlate: formattedPlate,
    normalizedPlate: normalized,
    provinceCode,
    provinceName,
    vehicleType,
    brand,
    model,
    vehicleBrand: brand,
    vehicleModel: model,
    nickname,
    customName: nickname,
    color,
    vehicleColor: color,
    type: engineType,
    typeLabel: getVehicleTypeLabel(engineType),
    isPrimary: existingVehicle?.isPrimary ?? false,
    isShared,
    accessRole,
    sharedBy: isShared ? (raw.sharedBy || (accessRole === 'Shared' ? 'Được chia sẻ' : accessRole)) : undefined,
    registrationDate,
    createdAt,
    updatedAt: raw.updatedAt || existingVehicle?.updatedAt || null,
    rfidTag: raw.rfidTag || existingVehicle?.rfidTag || (vehicleCode ? `SP-${vehicleCode.toUpperCase()}` : `SP-VN-${id.slice(0, 5)}`),
    hasImage,
    imageUrl: rawImageUrl,
    odoKm: existingVehicle?.odoKm || 0,
    totalParks: existingVehicle?.totalParks || 0,
    totalSpent: existingVehicle?.totalSpent || 0,
    insuranceTier: existingVehicle?.insuranceTier || 'Đang cập nhật',
    ePassSynced: autoPayment,
    autoPayment,
    status: existingVehicle?.status || 'available',
    ownershipStatus: existingVehicle?.ownershipStatus || 'verified',
    sharedUsers: Array.isArray(raw.sharedUsers)
      ? raw.sharedUsers.map((su: any) => ({
          id: String(su.id || su.shareId || ''),
          name: su.recipientName || su.name || su.recipientEmail || 'Người dùng',
          email: su.recipientEmail || su.email || '',
          phone: su.phone,
          status: String(su.status).toLowerCase() === 'active' ? ('active' as const) : ('pending' as const),
          permissions: 'Chỉ quyền ra/vào bãi',
          avatarInitials: (su.recipientName || su.name || su.recipientEmail || 'ND').slice(0, 2).toUpperCase(),
          invitedAt: su.createdAt ? new Date(su.createdAt).toLocaleDateString('vi-VN') : (su.invitedAt || 'Vừa xong'),
        }))
      : (existingVehicle?.sharedUsers || []),
    parkingHistory: existingVehicle?.parkingHistory || [],
  };
}

let _inMemoryVehicles: Vehicle[] = [];
const _imageCache: Map<string, string> = new Map();

export const vehicleService = {
  getDefaultVehicles(): Vehicle[] {
    return JSON.parse(JSON.stringify(_inMemoryVehicles));
  },

  resetInMemoryVehicles(): void {
    _inMemoryVehicles = [];
  },

  /**
   * 1. Get all vehicles tied to authenticated user
   * GET /api/vehicles
   */
  async getMyVehicles(): Promise<{
    status: number;
    success: boolean;
    error?: string;
    message?: string;
    vehicles: Vehicle[];
    rawVehicles?: VehicleResponse[];
  }> {
    try {
      const response = await vehicleApiClient.get<VehicleResponse[]>('/vehicles');
      const rawList = response.data || [];

      const mapped = rawList.map((item) => {
        const existing = _inMemoryVehicles.find(
          (v) => (item.id && v.id === item.id) || (item.licensePlate && v.licensePlate === item.licensePlate)
        );
        return mapApiVehicleToDomain(item, existing);
      });

      _inMemoryVehicles = mapped;
      return {
        status: 200,
        success: true,
        message: response.message || 'Lấy danh sách xe thành công.',
        vehicles: mapped,
        rawVehicles: rawList,
      };
    } catch (err: any) {
      _inMemoryVehicles = [];
      return {
        status: err?.status || 500,
        success: false,
        error: err?.message || 'Không thể tải danh sách phương tiện từ máy chủ.',
        vehicles: [],
      };
    }
  },

  /**
   * 2. Get detail of 1 vehicle by ID (GUID)
   * GET /api/vehicles/{id}
   */
  async getVehicleById(vehicleId: string): Promise<{
    status: number;
    success: boolean;
    vehicle?: Vehicle;
    error?: string;
  }> {
    try {
      const response = await vehicleApiClient.get<VehicleResponse>(
        `/vehicles/${encodeURIComponent(vehicleId)}`
      );
      if (!response.data) {
        return {
          status: 404,
          success: false,
          error: 'Không tìm thấy thông tin phương tiện.',
        };
      }
      const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);
      const domain = mapApiVehicleToDomain(response.data, existing);

      // Update in memory cache
      const idx = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (idx !== -1) {
        _inMemoryVehicles[idx] = domain;
      } else {
        _inMemoryVehicles.push(domain);
      }

      return {
        status: 200,
        success: true,
        vehicle: domain,
      };
    } catch (err: any) {
      return {
        status: err?.status || 500,
        success: false,
        error: err?.message || 'Lỗi khi tải chi tiết phương tiện.',
      };
    }
  },

  /**
   * 3. Register a new vehicle
   * POST /api/vehicles
   */
  async addVehicle(payload: CreateVehicleRequest): Promise<{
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

    if (!payload.vehicleBrand?.trim()) {
      return {
        status: 400,
        success: false,
        error: 'Vui lòng cung cấp hãng xe.',
      };
    }

    try {
      const brandTrimmed = payload.vehicleBrand.trim();
      const modelTrimmed = payload.vehicleModel?.trim() || '';
      const normalizeOutgoingEngineType = (val?: string): VehicleType => {
        if (val === 'ev' || val === 'hybrid' || val === 'gas/oil') return val;
        return 'gas/oil';
      };
      const requestBody = {
        licensePlate: payload.licensePlate,
        vehicleType: payload.vehicleType || 'Car',
        engineType: normalizeOutgoingEngineType(payload.engineType),
        vehicleBrand: brandTrimmed,
        vehicleModel: modelTrimmed || undefined,
        customName: payload.customName?.trim() || (modelTrimmed ? `Xe ${brandTrimmed} ${modelTrimmed}` : `Xe ${brandTrimmed}`),
        vehicleColor: payload.vehicleColor?.trim() || 'Màu tiêu chuẩn',
        autoPayment: payload.autoPayment ?? true,
      };

      const res = await vehicleApiClient.post<VehicleResponse>('/vehicles', requestBody);
      const vehicle = mapApiVehicleToDomain(res.data);
      _inMemoryVehicles = [vehicle, ..._inMemoryVehicles.filter((v) => v.id !== vehicle.id)];

      return {
        status: 201,
        success: true,
        message: res.message || 'Thêm phương tiện thành công!',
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
   * 4. Update vehicle information (Full Update)
   * PUT /api/vehicles/{id}
   */
  async editVehicle(
    vehicleId: string,
    payload: UpdateVehicleDto
  ): Promise<{
    status: number;
    success: boolean;
    error?: string;
    message?: string;
    vehicle?: Vehicle;
  }> {
    const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);

    try {
      const requestedEngine = payload.engineType;
      const resolvedEngineType: VehicleType =
        requestedEngine === 'ev' || requestedEngine === 'hybrid' || requestedEngine === 'gas/oil'
          ? requestedEngine
          : existing?.type || 'gas/oil';
      const requestBody: UpdateVehicleRequest = {
        licensePlate: payload.licensePlate || existing?.licensePlate || '',
        vehicleType: payload.vehicleType || existing?.vehicleType || 'Car',
        engineType: resolvedEngineType,
        vehicleBrand: payload.vehicleBrand || existing?.brand || '',
        vehicleModel: payload.vehicleModel || existing?.model || '',
        customName: payload.customName !== undefined ? payload.customName.trim() : (existing?.nickname || ''),
        vehicleColor: payload.vehicleColor !== undefined ? payload.vehicleColor.trim() : (existing?.color || ''),
        autoPayment: payload.autoPayment !== undefined ? payload.autoPayment : (existing?.autoPayment ?? true),
      };

      const res = await vehicleApiClient.put<VehicleResponse>(
        `/vehicles/${encodeURIComponent(vehicleId)}`,
        requestBody
      );

      const updatedVehicle = mapApiVehicleToDomain(res.data, existing);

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
        message: res.message || 'Cập nhật xe thành công.',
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
   * 5. Remove vehicle (Soft Delete)
   * DELETE /api/vehicles/{id}
   */
  async removeVehicle(vehicleId: string): Promise<{
    status: number;
    success: boolean;
    error?: string;
    message?: string;
  }> {
    try {
      const res = await vehicleApiClient.delete<null>(
        `/vehicles/${encodeURIComponent(vehicleId)}`
      );

      _inMemoryVehicles = _inMemoryVehicles.filter((v) => v.id !== vehicleId);

      return {
        status: 200,
        success: true,
        message: res.message || 'Đã xóa xe thành công.',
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
   * 6. Scan Vehicle Registration Certificate via OCR
   * POST /api/vehicles/certificate/ocr
   * Form Data: file: <binary file, max 5MB>
   */
  async addVehicleCertificate(file: File): Promise<{
    status: number;
    success: boolean;
    error?: string;
    message?: string;
    data?: CertificateOcrResult;
  }> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    try {
      const response = await vehicleApiClient.post<CertificateOcrResult>(
        '/vehicles/certificate/ocr',
        formData
      );

      return {
        status: 200,
        success: true,
        message: response.message || 'Đọc giấy đăng ký xe thành công.',
        data: response.data,
      };
    } catch (err: any) {
      if (err instanceof ApiError && err.status && err.status !== 0) {
        return {
          status: err.status,
          success: false,
          error: err.message || 'Lỗi xử lý từ máy chủ.',
        };
      }

      return {
        status: 500,
        success: false,
        error: err?.message || 'Không thể quét thông tin cà-vẹt xe từ máy chủ.',
      };
    }
  },

  /**
   * 7. Upload or change vehicle picture
   * PUT /api/vehicles/{id}/image
   * Form Data: file: <binary file, max 5MB>
   */
  async uploadVehicleImage(
    vehicleId: string,
    file: File
  ): Promise<{
    status: number;
    success: boolean;
    vehicle?: Vehicle;
    error?: string;
    message?: string;
  }> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    try {
      const res = await vehicleApiClient.put<VehicleResponse>(
        `/vehicles/${encodeURIComponent(vehicleId)}/image`,
        formData
      );

      const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);
      const updated = mapApiVehicleToDomain(res.data, existing);

      // Invalidate image cache
      _imageCache.delete(vehicleId);

      const idx = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (idx !== -1) {
        _inMemoryVehicles[idx] = updated;
      }

      return {
        status: 200,
        success: true,
        message: res.message || 'Tải ảnh phương tiện lên thành công.',
        vehicle: updated,
      };
    } catch (err: any) {
      return {
        status: err?.status || 500,
        success: false,
        error: err?.message || 'Không thể tải ảnh xe lên máy chủ.',
      };
    }
  },

  /**
   * 8. Fetch vehicle image binary stream with authentication
   * GET /api/vehicles/{id}/image
   */
  async getVehicleImageBlobUrl(vehicleId: string): Promise<string | null> {
    if (_imageCache.has(vehicleId)) {
      return _imageCache.get(vehicleId)!;
    }

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
      const baseUrl = VEHICLE_API_URL.replace(/\/+$/, '');
      const url = `${baseUrl}/vehicles/${encodeURIComponent(vehicleId)}/image`;

      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) return null;

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      _imageCache.set(vehicleId, objectUrl);
      return objectUrl;
    } catch (err) {
      console.warn('[vehicleService] Không thể tải ảnh xe có xác thực:', err);
      return null;
    }
  },

  /**
   * 9. Delete vehicle image
   * DELETE /api/vehicles/{id}/image
   */
  async deleteVehicleImage(vehicleId: string): Promise<{
    status: number;
    success: boolean;
    vehicle?: Vehicle;
    error?: string;
    message?: string;
  }> {
    try {
      const res = await vehicleApiClient.delete<VehicleResponse>(
        `/vehicles/${encodeURIComponent(vehicleId)}/image`
      );

      _imageCache.delete(vehicleId);
      const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);
      const updated = mapApiVehicleToDomain(res.data, existing);

      const idx = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (idx !== -1) {
        _inMemoryVehicles[idx] = updated;
      }

      return {
        status: 200,
        success: true,
        message: res.message || 'Đã xóa ảnh xe.',
        vehicle: updated,
      };
    } catch (err: any) {
      return {
        status: err?.status || 500,
        success: false,
        error: err?.message || 'Không thể xóa ảnh xe.',
      };
    }
  },

  /**
   * High-level validation and vehicle registration wrapper
   */
  async registerVehicle(
    currentList: Vehicle[],
    dto: RegisterVehicleDto
  ): Promise<{ success: boolean; vehicle?: Vehicle; conflict?: boolean; error?: string; imageError?: string }> {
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
      vehicleType: dto.vehicleType || 'Car',
      engineType: dto.engineType || 'gas/oil',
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

    if (dto.vehicleImage && result.vehicle) {
      const imageRes = await this.uploadVehicleImage(result.vehicle.id, dto.vehicleImage);
      if (imageRes.success && imageRes.vehicle) {
        return {
          success: true,
          vehicle: imageRes.vehicle,
        };
      }
      return {
        success: true,
        vehicle: result.vehicle,
        imageError: imageRes.error || 'Đã thêm xe nhưng chưa tải được ảnh xe lên. Bạn có thể thêm lại ảnh sau.',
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

  /**
   * Get shared users for a specific vehicle (Owner only)
   * GET /api/v1/vehicles/{id}/shares
   */
  async getVehicleShares(vehicleId: string): Promise<{
    success: boolean;
    shares: SharedUser[];
    error?: string;
  }> {
    try {
      const response = await vehicleApiClient.get<any[]>(
        `/vehicles/${encodeURIComponent(vehicleId)}/shares`
      );
      const list = Array.isArray(response.data) ? response.data : ((response as any) || []);
      const mapped: SharedUser[] = list.map((su: any) => ({
        id: String(su.id || su.shareId || ''),
        name: su.recipientName || su.name || su.recipientEmail || 'Người dùng',
        email: su.recipientEmail || su.email || '',
        phone: su.phone,
        status: String(su.status).toLowerCase() === 'active' ? 'active' : 'pending',
        permissions: 'Chỉ quyền ra/vào bãi',
        avatarInitials: (su.recipientName || su.name || su.recipientEmail || 'ND').slice(0, 2).toUpperCase(),
        invitedAt: su.createdAt ? new Date(su.createdAt).toLocaleDateString('vi-VN') : (su.invitedAt || 'Vừa xong'),
      }));

      return {
        success: true,
        shares: mapped,
      };
    } catch (err: any) {
      // Return in-memory vehicle shares if available or empty list
      const existing = _inMemoryVehicles.find((v) => v.id === vehicleId);
      return {
        success: true,
        shares: existing?.sharedUsers || [],
      };
    }
  },

  /**
   * Check if a recipient is registered in Identity DB and eligible for vehicle sharing
   * GET /api/v1/vehicles/{id}/shares/check-recipient?email=...
   */
  async checkShareRecipient(
    vehicleId: string,
    email: string
  ): Promise<{
    success: boolean;
    data?: CheckRecipientResult;
    error?: string;
  }> {
    const trimmedEmail = email.trim().toLowerCase();
    try {
      const response = await vehicleApiClient.get<CheckRecipientResult>(
        `/vehicles/${encodeURIComponent(vehicleId)}/shares/check-recipient?email=${encodeURIComponent(trimmedEmail)}`
      );

      const raw = response.data || (response as any) || {};
      return {
        success: true,
        data: {
          userId: String(raw.userId || ''),
          email: String(raw.email || trimmedEmail),
          fullName: String(raw.fullName || ''),
          role: String(raw.role || 'User'),
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Không tìm thấy người dùng với email này trong hệ thống.',
      };
    }
  },

  /**
   * Share vehicle with another user via email (Entry-only access)
   * POST /api/v1/vehicles/{id}/shares
   */
  async shareVehicle(
    vehicleId: string,
    payload: ShareVehiclePayload
  ): Promise<{
    success: boolean;
    data?: SharedUser;
    error?: string;
  }> {
    const trimmedEmail = payload.recipientEmail.trim().toLowerCase();
    const name = payload.recipientName?.trim() || trimmedEmail.split('@')[0];
    const initials = name.slice(0, 2).toUpperCase();

    try {
      const response = await vehicleApiClient.post<any>(
        `/vehicles/${encodeURIComponent(vehicleId)}/shares`,
        {
          recipientEmail: trimmedEmail,
          recipientName: payload.recipientName?.trim() || undefined,
        }
      );
      const raw = response.data || (response as any) || {};
      const newUser: SharedUser = {
        id: String(raw.id || `share-${Date.now()}`),
        name: raw.recipientName || name,
        email: raw.recipientEmail || trimmedEmail,
        status: String(raw.status).toLowerCase() === 'active' ? 'active' : 'pending',
        permissions: 'Chỉ quyền ra/vào bãi',
        avatarInitials: initials,
        invitedAt: raw.createdAt ? new Date(raw.createdAt).toLocaleDateString('vi-VN') : 'Vừa xong',
      };

      const vIndex = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (vIndex !== -1) {
        _inMemoryVehicles[vIndex].sharedUsers = [
          ...(_inMemoryVehicles[vIndex].sharedUsers || []),
          newUser,
        ];
      }

      return { success: true, data: newUser };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Không thể chia sẻ xe. Vui lòng kiểm tra lại.',
      };
    }
  },

  /**
   * Revoke shared vehicle access from a user
   * DELETE /api/v1/vehicles/{id}/shares/{shareId}
   */
  async revokeVehicleShare(
    vehicleId: string,
    shareId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await vehicleApiClient.delete(
        `/vehicles/${encodeURIComponent(vehicleId)}/shares/${encodeURIComponent(shareId)}`
      );

      const vIndex = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
      if (vIndex !== -1 && _inMemoryVehicles[vIndex].sharedUsers) {
        _inMemoryVehicles[vIndex].sharedUsers = _inMemoryVehicles[vIndex].sharedUsers.filter(
          (u) => u.id !== shareId
        );
      }
      return { success: true };
    } catch (err: any) {
      if (err?.status === 404 || err?.status === 501 || !err?.status) {
        const vIndex = _inMemoryVehicles.findIndex((v) => v.id === vehicleId);
        if (vIndex !== -1 && _inMemoryVehicles[vIndex].sharedUsers) {
          _inMemoryVehicles[vIndex].sharedUsers = _inMemoryVehicles[vIndex].sharedUsers.filter(
            (u) => u.id !== shareId
          );
        }
        return { success: true };
      }
      return {
        success: false,
        error: err?.message || 'Không thể thu hồi quyền chia sẻ.',
      };
    }
  },

  /**
   * Resend invitation email to a pending shared user
   * POST /api/v1/vehicles/{id}/shares/{shareId}/resend
   */
  async resendVehicleShare(
    vehicleId: string,
    shareId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await vehicleApiClient.post(
        `/vehicles/${encodeURIComponent(vehicleId)}/shares/${encodeURIComponent(shareId)}/resend`
      );
      return { success: true };
    } catch (err: any) {
      if (err?.status === 404 || err?.status === 501 || !err?.status) {
        return { success: true };
      }
      return {
        success: false,
        error: err?.message || 'Không thể gửi lại lời mời chia sẻ.',
      };
    }
  },
};
