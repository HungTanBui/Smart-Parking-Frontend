import { ApiError, SESSION_API_URL, sessionApiClient } from './apiClient';

export type CheckInOutMode = 'checkin' | 'checkout';

export type RecognitionState =
  | 'empty'
  | 'processing'
  | 'success'
  | 'low_confidence'
  | 'error';

export type VerificationStatus = 'processing' | 'valid' | 'needs_review';

export interface RecognitionResult {
  sessionId?: string;
  licensePlate: string; // Biển số xe vào (ở Làn Vào) hoặc Biển số xe ra (ở Làn Ra)
  entryLicensePlate: string; // Biển số xe lúc vào (dùng ở Làn Ra để đối chiếu)
  confidence: number; // 0 - 100
  fullImageUrl: string; // Ảnh toàn xe hiện tại
  croppedPlateUrl: string; // Ảnh cắt biển số hiện tại
  entryFullImageUrl?: string; // Ảnh toàn xe lúc vào đã lưu (dùng ở Làn Ra - chỉ có khi thật sự tồn tại)
  entryCroppedPlateUrl?: string; // Ảnh cắt biển số lúc vào đã lưu (dùng ở Làn Ra - chỉ có khi thật sự tồn tại)
  checkInDate: string;
  checkInTime: string;
  assignedSlot: string;
  ticketType?: 'Vãng lai' | 'Đặt trước' | 'Vé tháng' | string;
  checkOutDate?: string;
  checkOutTime?: string;
  totalDuration: string;
  estimatedFee: number;
  status: VerificationStatus;
  errorMessage?: string;
}

export interface CheckInRequestPayload {
  licensePlate: string;
  checkInTime: string;
  assignedSlot: string;
  ticketType?: string;
  confidence: number;
  imageUrl?: string;
  croppedPlateUrl?: string;
  fullImageFile?: File | null;
  staffName?: string;
  lotId?: string;
}

export interface CheckOutRequestPayload {
  sessionId?: string;
  entryLicensePlate: string;
  exitLicensePlate: string;
  checkInTime: string;
  checkOutTime: string;
  assignedSlot?: string;
  totalFee: number;
  confidence?: number;
  imageUrl?: string;
  croppedPlateUrl?: string;
  fullImageFile?: File | null;
  staffName?: string;
  lotId?: string;
}

export interface ParkingSessionSummary {
  id: string;
  sessionCode?: string;
  entryLicensePlate: string;
  exitLicensePlate?: string;
  assignedSlotCode: string;
  entryConfidence: number;
  exitConfidence?: number;
  entryFullImageUrl: string;
  entryCroppedPlateUrl: string;
  exitFullImageUrl?: string;
  exitCroppedPlateUrl?: string;
  checkInDate: string;
  checkInTime: string;
  checkOutDate: string;
  checkOutTime: string;
  totalDuration: string;
  totalFee: number;
  status: string;
}

export interface SessionHistoryItem {
  id: string;
  sessionCode: string;
  entryLicensePlate: string;
  exitLicensePlate?: string;
  slotCode: string;
  vehicleType: string;
  checkInDate: string;
  checkInTime: string;
  checkOutDate?: string;
  checkOutTime?: string;
  totalDuration: string;
  totalFee: number;
  status: string; // 'Active' | 'Completed'
  checkInStaffName?: string;
  checkOutStaffName?: string;
  entryConfidence: number;
  exitConfidence?: number;
  isPlateMatched?: boolean;
  entryFullImageUrl: string;
  entryCroppedPlateUrl?: string;
  exitFullImageUrl?: string;
  exitCroppedPlateUrl?: string;
}

export interface PagedSessionHistory {
  items: SessionHistoryItem[];
  totalCount: number;
  page?: number;
  pageNumber?: number;
  pageSize: number;
  totalPages: number;
}

export interface SessionDetailData {
  id: string;
  sessionCode: string;
  parkingLotId: string;
  slotId: string;
  slotCode: string;
  vehicleType: string;
  bodyType?: string;
  status: string;
  entryLicensePlate: string;
  entryConfidence: number;
  entryDate: string;
  entryTime: string;
  entryFullImageUrl: string;
  entryCroppedPlateUrl?: string;
  checkInStaffId?: string;
  checkInStaffName?: string;
  exitLicensePlate?: string;
  exitConfidence?: number;
  exitDate?: string;
  exitTime?: string;
  exitFullImageUrl?: string;
  exitCroppedPlateUrl?: string;
  checkOutStaffId?: string;
  checkOutStaffName?: string;
  isPlateMatched?: boolean;
  totalDuration: string;
  totalFeeVnd: number;
  notes?: string;
}

const SESSION_ORIGIN = SESSION_API_URL.replace(/\/api\/v1\/?$/, '');

export function resolveSessionImageUrl(url?: string | null): string {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    return url;
  }
  if (url.startsWith('/api/v1/sessions/')) {
    return `${SESSION_ORIGIN}${url}`;
  }
  return url;
}

export const MOCK_SCENARIOS: Record<
  Exclude<RecognitionState, 'empty' | 'processing'>,
  Record<CheckInOutMode, RecognitionResult>
> = {
  success: {
    checkin: {
      licensePlate: '51K-882.99',
      entryLicensePlate: '51K-882.99',
      confidence: 97,
      fullImageUrl: '',
      croppedPlateUrl: '',
      checkInDate: '23-10-2026',
      checkInTime: '09:36:48',
      assignedSlot: 'A-12',
      checkOutDate: '--',
      checkOutTime: '--:--:--',
      totalDuration: '--',
      estimatedFee: 0,
      status: 'valid',
    },
    checkout: {
      licensePlate: '51K-882.99',
      entryLicensePlate: '51K-882.99',
      confidence: 96,
      fullImageUrl: '',
      croppedPlateUrl: '',
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      checkInDate: '23-10-2026',
      checkInTime: '06:50:11',
      assignedSlot: 'A-12',
      checkOutDate: '23-10-2026',
      checkOutTime: '09:36:30',
      totalDuration: '02h 46m',
      estimatedFee: 45000,
      status: 'valid',
    },
  },
  low_confidence: {
    checkin: {
      licensePlate: '30H-491.08',
      entryLicensePlate: '30H-491.08',
      confidence: 62,
      fullImageUrl: '',
      croppedPlateUrl: '',
      checkInDate: '23-10-2026',
      checkInTime: '10:12:05',
      assignedSlot: 'A-15',
      checkOutDate: '--',
      checkOutTime: '--:--:--',
      totalDuration: '--',
      estimatedFee: 0,
      status: 'needs_review',
    },
    checkout: {
      licensePlate: '30H-491.00',
      entryLicensePlate: '30H-491.08',
      confidence: 64,
      fullImageUrl: '',
      croppedPlateUrl: '',
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      checkInDate: '23-10-2026',
      checkInTime: '07:15:00',
      assignedSlot: 'A-15',
      checkOutDate: '23-10-2026',
      checkOutTime: '10:14:22',
      totalDuration: '02h 59m',
      estimatedFee: 50000,
      status: 'needs_review',
    },
  },
  error: {
    checkin: {
      licensePlate: '',
      entryLicensePlate: '',
      confidence: 0,
      fullImageUrl: '',
      croppedPlateUrl: '',
      checkInDate: '23-10-2026',
      checkInTime: '10:15:00',
      assignedSlot: 'B-04',
      checkOutDate: '--',
      checkOutTime: '--:--:--',
      totalDuration: '--',
      estimatedFee: 0,
      status: 'needs_review',
      errorMessage: 'Không nhận diện được biển số',
    },
    checkout: {
      licensePlate: '',
      entryLicensePlate: '',
      confidence: 0,
      fullImageUrl: '',
      croppedPlateUrl: '',
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      checkInDate: '--',
      checkInTime: '--:--:--',
      assignedSlot: '--',
      checkOutDate: '23-10-2026',
      checkOutTime: '10:15:00',
      totalDuration: '--',
      estimatedFee: 0,
      status: 'needs_review',
      errorMessage: 'Không nhận diện được biển số xe ra',
    },
  },
};

export const checkinService = {
  /**
   * Gọi API nhận diện biển số [POST /api/v1/sessions/recognize] trên SmartParking.Session
   * Khi ở chế độ checkout, chỉ trả về entryFullImageUrl & entryCroppedPlateUrl nếu phiên gửi xe thật sự tồn tại trong DB
   */
  async recognizeVehiclePlate(
    file: File,
    mode: CheckInOutMode,
    currentCheckInPlate?: string,
    currentCheckInFullImage?: string,
    currentCheckInCroppedImage?: string,
    lotId?: string
  ): Promise<RecognitionResult> {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('mode', mode);
    if (lotId) {
      formData.append('lotId', lotId);
    }

    try {
      const response = await sessionApiClient.post<RecognitionResult>(
        '/api/v1/sessions/recognize',
        formData
      );
      if (response.success && response.data) {
        const data = response.data;
        return {
          ...data,
          fullImageUrl: resolveSessionImageUrl(data.fullImageUrl),
          croppedPlateUrl: resolveSessionImageUrl(data.croppedPlateUrl),
          entryFullImageUrl: resolveSessionImageUrl(data.entryFullImageUrl),
          entryCroppedPlateUrl: resolveSessionImageUrl(
            data.entryCroppedPlateUrl
          ),
        };
      }
    } catch {
      // Fallback sang dữ liệu mẫu khi chưa bật dịch vụ Session hoặc AI Vision
    }

    await new Promise((resolve) => setTimeout(resolve, 600));
    const localPreviewUrl = URL.createObjectURL(file);
    const now = new Date();
    const dateStr = now.toLocaleDateString('vi-VN').replace(/\//g, '-');
    const timeStr = now.toTimeString().slice(0, 8);
    const mockTemplate = MOCK_SCENARIOS.success[mode];

    const hasRealLocalEntry = Boolean(
      currentCheckInPlate?.trim() && currentCheckInFullImage
    );

    return {
      ...mockTemplate,
      licensePlate:
        mode === 'checkout'
          ? currentCheckInPlate?.trim() || ''
          : mockTemplate.licensePlate,
      entryLicensePlate:
        mode === 'checkout'
          ? hasRealLocalEntry
            ? currentCheckInPlate!.trim()
            : ''
          : mockTemplate.entryLicensePlate,
      fullImageUrl: localPreviewUrl,
      croppedPlateUrl: localPreviewUrl,
      entryFullImageUrl:
        mode === 'checkout' && hasRealLocalEntry
          ? currentCheckInFullImage
          : '',
      entryCroppedPlateUrl:
        mode === 'checkout' && hasRealLocalEntry
          ? currentCheckInCroppedImage || currentCheckInFullImage
          : '',
      checkInDate:
        mode === 'checkin'
          ? dateStr
          : hasRealLocalEntry
            ? mockTemplate.checkInDate
            : '--',
      checkInTime:
        mode === 'checkin'
          ? timeStr
          : hasRealLocalEntry
            ? mockTemplate.checkInTime
            : '--:--:--',
      checkOutDate: mode === 'checkout' ? dateStr : '--',
      checkOutTime: mode === 'checkout' ? timeStr : '--:--:--',
    };
  },

  /**
   * Tra cứu phiên gửi xe đang hoạt động theo biển số [GET /api/v1/sessions/active-lookup?plate=...]
   */
  async lookupActiveSessionByPlate(
    plate: string,
    lotId?: string
  ): Promise<ParkingSessionSummary | null> {
    if (!plate.trim()) return null;
    try {
      const q = new URLSearchParams();
      q.append('plate', plate.trim());
      if (lotId) q.append('lotId', lotId);
      const response = await sessionApiClient.get<ParkingSessionSummary>(
        `/api/v1/sessions/active-lookup?${q.toString()}`
      );
      if (response.success && response.data) {
        const s = response.data;
        return {
          ...s,
          entryFullImageUrl: resolveSessionImageUrl(s.entryFullImageUrl),
          entryCroppedPlateUrl: resolveSessionImageUrl(s.entryCroppedPlateUrl),
        };
      }
    } catch {
      // Không tìm thấy hoặc dịch vụ ngoại tuyến
    }
    return null;
  },

  /**
   * Gọi API xác nhận xe vào [POST /api/v1/sessions/check-in]
   */
  /**
   * Tra cứu phiên gửi xe đang hoạt động theo mã ô đỗ [GET /api/v1/sessions/active-lookup?slotCode=...]
   */
  async lookupActiveSessionBySlot(
    slotCode: string,
    lotId?: string
  ): Promise<ParkingSessionSummary | null> {
    if (!slotCode.trim()) return null;
    try {
      const q = new URLSearchParams();
      q.append('slotCode', slotCode.trim());
      if (lotId) q.append('lotId', lotId);
      const response = await sessionApiClient.get<any>(
        `/api/v1/sessions/active-lookup?${q.toString()}`
      );
      if (response.success && response.data) {
        const s = response.data;
        return {
          id: s.id,
          sessionCode: s.sessionCode,
          entryLicensePlate: s.entryLicensePlate,
          exitLicensePlate: s.exitLicensePlate,
          assignedSlotCode: s.slotCode || slotCode,
          entryConfidence: s.entryConfidence,
          exitConfidence: s.exitConfidence,
          entryFullImageUrl: resolveSessionImageUrl(s.entryFullImageUrl),
          entryCroppedPlateUrl: resolveSessionImageUrl(s.entryCroppedPlateUrl),
          checkInDate: s.entryDate,
          checkInTime: s.entryTime,
          checkOutDate: s.exitDate,
          checkOutTime: s.exitTime,
          totalDuration: s.totalDuration,
          totalFee: s.totalFeeVnd ?? s.totalFee ?? 0,
          status: s.status,
        };
      }
    } catch {
      // Không tìm thấy phiên đang hoạt động tại ô này
    }
    return null;
  },

  async confirmCheckIn(
    payload: CheckInRequestPayload
  ): Promise<{
    success: boolean;
    message: string;
    session?: ParkingSessionSummary;
  }> {
    try {
      const formData = new FormData();
      formData.append('licensePlate', payload.licensePlate);
      formData.append('assignedSlot', payload.assignedSlot);
      formData.append('confidence', String(payload.confidence));
      if (payload.fullImageFile) {
        formData.append('fullImage', payload.fullImageFile);
      } else if (payload.imageUrl) {
        formData.append('fullImageDataUrl', payload.imageUrl);
      }
      if (payload.croppedPlateUrl) {
        formData.append('croppedPlateDataUrl', payload.croppedPlateUrl);
      }
      if (payload.staffName) {
        formData.append('staffName', payload.staffName);
      }
      if (payload.lotId) {
        formData.append('lotId', payload.lotId);
      }

      const response = await sessionApiClient.post<ParkingSessionSummary>(
        '/api/v1/sessions/check-in',
        formData
      );
      const s = response.data
        ? {
          ...response.data,
          entryFullImageUrl: resolveSessionImageUrl(
            response.data.entryFullImageUrl
          ),
          entryCroppedPlateUrl: resolveSessionImageUrl(
            response.data.entryCroppedPlateUrl
          ),
        }
        : undefined;
      return {
        success: response.success,
        message:
          response.message || `Đã cho xe ${payload.licensePlate} vào bãi`,
        session: s,
      };
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        return {
          success: false,
          message: err.message,
        };
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
      return {
        success: true,
        message: `Đã cho xe ${payload.licensePlate} vào (${payload.assignedSlot})`,
      };
    }
  },

  /**
   * Gọi API xác nhận xe ra [POST /api/v1/sessions/check-out]
   */
  async confirmCheckOut(
    payload: CheckOutRequestPayload
  ): Promise<{
    success: boolean;
    message: string;
    session?: ParkingSessionSummary;
  }> {
    try {
      const formData = new FormData();
      if (payload.sessionId) {
        formData.append('sessionId', payload.sessionId);
      }
      formData.append('entryLicensePlate', payload.entryLicensePlate);
      formData.append('exitLicensePlate', payload.exitLicensePlate);
      formData.append('confidence', String(payload.confidence ?? 0));
      formData.append('totalFee', String(payload.totalFee));
      if (payload.fullImageFile) {
        formData.append('fullImage', payload.fullImageFile);
      } else if (payload.imageUrl) {
        formData.append('fullImageDataUrl', payload.imageUrl);
      }
      if (payload.croppedPlateUrl) {
        formData.append('croppedPlateDataUrl', payload.croppedPlateUrl);
      }
      if (payload.staffName) {
        formData.append('staffName', payload.staffName);
      }
      if (payload.assignedSlot) {
        formData.append('assignedSlot', payload.assignedSlot);
      }
      if (payload.lotId) {
        formData.append('lotId', payload.lotId);
      }

      const response = await sessionApiClient.post<ParkingSessionSummary>(
        '/api/v1/sessions/check-out',
        formData
      );
      return {
        success: response.success,
        message:
          response.message || `Đã cho xe ${payload.exitLicensePlate} ra bãi`,
        session: response.data,
      };
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        return {
          success: false,
          message: err.message,
        };
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
      return {
        success: true,
        message: `Đã cho xe ${payload.exitLicensePlate} ra • ${payload.totalFee.toLocaleString('vi-VN')} ₫`,
      };
    }
  },

  /**
   * Lấy danh sách lịch sử xe vào ra (phân trang & tìm kiếm)
   */
  async getSessionHistory(params?: {
    search?: string;
    status?: string;
    lotId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedSessionHistory> {
    try {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.status && params.status !== 'All') q.append('status', params.status);
      if (params?.lotId) q.append('lotId', params.lotId);
      if (params?.page) q.append('page', String(params.page));
      if (params?.pageSize) q.append('pageSize', String(params.pageSize));

      const queryStr = q.toString() ? `?${q.toString()}` : '';
      const res = await sessionApiClient.get<PagedSessionHistory>(`/api/v1/sessions/history${queryStr}`);
      return res.data ?? {
        items: [],
        totalCount: 0,
        page: params?.page || 1,
        pageNumber: params?.page || 1,
        pageSize: params?.pageSize || 20,
        totalPages: 1,
      };
    } catch {
      return {
        items: [],
        totalCount: 0,
        page: params?.page || 1,
        pageNumber: params?.page || 1,
        pageSize: params?.pageSize || 20,
        totalPages: 1,
      };
    }
  },

  /**
   * Lấy chi tiết phiên gửi xe (kèm 4 ảnh & nhân viên trực)
   */
  async getSessionDetail(sessionId: string): Promise<SessionDetailData | null> {
    try {
      const res = await sessionApiClient.get<SessionDetailData>(`/api/v1/sessions/${sessionId}`);
      return res.data ?? null;
    } catch {
      return null;
    }
  },
};
