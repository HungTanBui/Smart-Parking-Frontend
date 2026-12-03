import { ApiError, SESSION_API_URL, sessionApiClient } from './apiClient';
import { normalizePeakLines, type PeakLine } from './pricing.types';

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
  /** True when the fee estimate could not be fetched, so the UI must not show 0 đ. */
  feeUnavailable?: boolean;
  autoPayEligible?: boolean;
  status: VerificationStatus;
  errorMessage?: string;
  /** True when Vision accepted the plate recognition automatically without numeric score override. */
  autoAccepted?: boolean;
  /** US-5.2: True when the entry barrier auto-opened (confidence > 90% or matching booking). */
  barrierOpened?: boolean;
  barrierMessage?: string;
  barrierTrigger?: string;
  reservationId?: string;
  activeLotName?: string;
  isParkedInOtherLot?: boolean;
  bookingMessage?: string | null;
  bookingWarningCode?: string;
  /** Exit mode only: peak surcharge of the whole stay's time fee, before prepaid/monthly deductions. */
  peakSurchargeVnd?: number;
  peakLines?: PeakLine[];
  penaltySurchargeVnd?: number | null;
  penaltyStartUtc?: string | null;
}

export interface MyActiveParkingSession {
  vehicleCode?: string | null;
  licensePlate: string;
  lotId: string;
  lotName?: string | null;
  slotCode: string;
  entryDate: string;
  entryTime: string;
  durationMinutes: number;
  durationFormatted: string;
}

export interface MyVehicleParkingHistoryItem {
  id: string;
  lotId?: string;
  lotName: string | null;
  slotCode: string;
  entryTimeUtc: string;
  exitTimeUtc: string | null;
  duration: string;
  feeVnd: number | null;
  penaltySurchargeVnd?: number | null;
  penaltyStartUtc?: string | null;
}

export interface MyVehicleParkingHistory {
  items: MyVehicleParkingHistoryItem[];
  hasMore: boolean;
}

export interface BookingCheckInLookupResult {
  hasActiveBooking: boolean;
  reservationId?: string | null;
  slotCode?: string | null;
  ticketType?: string | null;
  isParkedInOtherLot?: boolean;
  activeLotName?: string | null;
  activeSlotCode?: string | null;
  bookingWarningCode?: string | null;
  bookingMessage?: string | null;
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
  confidence?: number;
  imageUrl?: string;
  croppedPlateUrl?: string;
  fullImageFile?: File | null;
  staffName?: string;
  lotId?: string;
  /** Set after the staff confirmed a PLATE_MISMATCH prompt. */
  confirmPlateMismatch?: boolean;
  /** US-5.5: walk-in ticket number or monthly pass code shown at the exit (whole code or last 6 characters). */
  exitTicketCode?: string;
  /** US-5.5: why the driver leaves without the code; used instead of the code. */
  lostTicketReason?: string;
  /** IDs of uploaded ID/registration photos supporting lostTicketReason. */
  lostTicketDocumentIds?: string[];
}

export type CheckoutPaymentStatus = 'Pending' | 'Wallet';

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
  /** ISO UTC entry time, used for the fee estimate. */
  entryTimeUtc?: string;
  checkOutDate: string;
  checkOutTime: string;
  totalDuration: string;
  totalFee: number;
  status: string;
  /** Set when the session was opened from a booking. */
  reservationId?: string;
  ticketType?: string;
  feePendingReconciliation?: boolean;
  checkoutPaymentStatus?: CheckoutPaymentStatus;
  slotReleased?: boolean;
  bookingCompleted?: boolean;
  /** Peak surcharge in the time fee; null while the car is still parked. */
  peakSurchargeVnd?: number | null;
  peakLines?: PeakLine[];
  penaltySurchargeVnd?: number | null;
  penaltyStartUtc?: string | null;
}

/** Vé gửi xe của một phiên, để hiện hoặc in cho khách vãng lai lúc vào (US-5.5). */
export interface SessionTicket {
  sessionId: string;
  /** Số vé đầy đủ (mã phiên SES-yyyyMMdd-XXXXXX). */
  ticketNumber: string;
  /** 6 ký tự cuối của số vé, đủ để tìm xe lúc ra. */
  shortNumber: string;
  parkingLotId: string;
  parkingLotName: string | null;
  licensePlate: string;
  slotCode: string;
  entryTimeUtc: string;
  entryDate: string;
  entryTime: string;
  /** "Vãng lai", "Đặt trước" hoặc "Vé tháng". */
  ticketType: string;
  status: string;
  firstBlockMinutes: number;
  firstBlockPriceVnd: number;
  hourlyPriceVnd: number;
  overnightFeeVnd: number;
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
  /** Set when the session was opened from a booking or a monthly pass. */
  reservationId?: string;
  ticketType?: string;
  peakSurchargeVnd?: number | null;
  penaltySurchargeVnd?: number | null;
  penaltyStartUtc?: string | null;
  hasLostTicket?: boolean;
}

export interface LostTicketDocumentItem {
  id: string;
  contentType: string;
  sizeBytes: number;
  uploadedByUserId: string;
  uploadedAtUtc: string;
  expiresAtUtc: string;
  isAvailable: boolean;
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
  feePendingReconciliation?: boolean;
  checkoutPaymentStatus?: CheckoutPaymentStatus;
  notes?: string;
  reservationId?: string;
  ticketType?: string;
  peakSurchargeVnd?: number | null;
  peakLines?: PeakLine[];
  penaltySurchargeVnd?: number | null;
  penaltyStartUtc?: string | null;
}

/** How a stored peak surcharge relates to the fee shown next to it. */
export type PeakSurchargeNote = 'included' | 'wholeStay' | null;

/**
 * The stored surcharge belongs to the whole stay's computed fee, but a booking, a monthly pass or a manager override
 * replaces the collected fee, so "gồm phụ thu" is only true for a walk-in whose fee is still the computed one.
 * @param s Session fields: link to a booking, ticket label, the fee shown and the stored surcharge.
 * @returns 'included' when the fee contains the surcharge, 'wholeStay' for prepaid tickets (surcharge of the stay
 * before the prepaid part), null when there is nothing true to say.
 */
export function peakSurchargeNote(s: {
  reservationId?: string | null;
  ticketType?: string | null;
  fee: number;
  peakSurchargeVnd?: number | null;
}): PeakSurchargeNote {
  const surcharge = s.peakSurchargeVnd ?? 0;
  if (!(surcharge > 0)) return null;
  const prepaid = Boolean(s.reservationId)
    || s.ticketType === 'Đặt trước' || s.ticketType === 'Booking' || s.ticketType === 'Vé tháng';
  if (prepaid) return 'wholeStay';
  // A walk-in fee below its own surcharge was changed by hand: the surcharge no longer describes it.
  return s.fee >= surcharge ? 'included' : null;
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

const NETWORK_ERROR_MESSAGE = (action: 'vào' | 'ra') =>
  `Không kết nối được hệ thống, chưa ghi nhận xe ${action}. Vui lòng thử lại.`;

// Both lookup routes return the same session DTO, so they share one mapper (the plate route used to skip it).
function mapActiveSession(s: any, fallbackSlot = ''): ParkingSessionSummary {
  return {
    id: s.id,
    sessionCode: s.sessionCode,
    entryLicensePlate: s.entryLicensePlate,
    exitLicensePlate: s.exitLicensePlate,
    assignedSlotCode: s.slotCode || s.assignedSlotCode || fallbackSlot,
    entryConfidence: s.entryConfidence,
    exitConfidence: s.exitConfidence,
    entryFullImageUrl: resolveSessionImageUrl(s.entryFullImageUrl),
    entryCroppedPlateUrl: resolveSessionImageUrl(s.entryCroppedPlateUrl),
    checkInDate: s.entryDate ?? s.checkInDate,
    checkInTime: s.entryTime ?? s.checkInTime,
    entryTimeUtc: s.entryTimeUtc,
    checkOutDate: s.exitDate ?? s.checkOutDate,
    checkOutTime: s.exitTime ?? s.checkOutTime,
    totalDuration: s.totalDuration,
    totalFee: s.totalFeeVnd ?? s.totalFee ?? 0,
    status: s.status,
    reservationId: s.reservationId ?? undefined,
    ticketType: s.ticketType ?? undefined,
    feePendingReconciliation: s.feePendingReconciliation ?? undefined,
    checkoutPaymentStatus: s.checkoutPaymentStatus ?? undefined,
    slotReleased: s.slotReleased ?? undefined,
    bookingCompleted: s.bookingCompleted ?? undefined,
    // Left undefined when the API has no peak fields (older Session API), so nothing is shown.
    peakSurchargeVnd: typeof s.peakSurchargeVnd === 'number' ? s.peakSurchargeVnd : undefined,
    peakLines: s.peakLines ? normalizePeakLines(s.peakLines) : undefined,
    penaltySurchargeVnd: typeof s.penaltySurchargeVnd === 'number' ? s.penaltySurchargeVnd : undefined,
    penaltyStartUtc: typeof s.penaltyStartUtc === 'string' ? s.penaltyStartUtc : null,
  };
}

// Lot-access refusals are not plate-reading or network failures, so the lanes must say what is actually wrong.
const LOT_ACCESS_MESSAGES: Record<string, string> = {
  LOT_ID_REQUIRED: 'Chưa chọn bãi đỗ đang trực. Vui lòng chọn bãi trước khi soát vé.',
  LOT_NOT_MANAGED_BY_USER: 'Bạn không quản lý bãi đỗ này nên không thể soát vé tại đây.',
};

/** Vietnamese message for a lot-access errorCode, or null when the error is something else. */
export function lotAccessErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError) || !err.code) return null;
  if (err.code === 'STAFF_NOT_ASSIGNED_TO_LOT') return err.message;
  return LOT_ACCESS_MESSAGES[err.code] ?? null;
}

function mapLostTicketDocumentError(err: unknown, fallbackMessage: string): ApiError {
  const accessMessage = lotAccessErrorMessage(err);
  if (accessMessage) {
    return new ApiError(
      accessMessage,
      err instanceof ApiError ? err.status : undefined,
      undefined,
      err instanceof ApiError ? err.code : undefined
    );
  }
  if (err instanceof ApiError) {
    return err;
  }
  return new ApiError(
    err instanceof Error && err.message ? err.message : fallbackMessage
  );
}

export const checkinService = {
  /**
   * Gọi API nhận diện biển số [POST /api/v1/sessions/recognize] trên SmartParking.Session.
   * Lỗi được ném lên để màn hình báo lỗi và cho nhập biển số tay (không còn dữ liệu mẫu).
   */
  async recognizeVehiclePlate(
    file: File,
    mode: CheckInOutMode,
    lotId?: string
  ): Promise<RecognitionResult> {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('mode', mode);
    if (lotId) {
      formData.append('lotId', lotId);
    }

    const response = await sessionApiClient.post<RecognitionResult>(
      '/api/v1/sessions/recognize',
      formData
    );
    if (!response.success || !response.data) {
      throw new ApiError(response.message || 'Không nhận diện được biển số.');
    }
    const data = response.data;
    return {
      ...data,
      ticketType: data.ticketType || (data.reservationId ? 'Đặt trước' : 'Vãng lai'),
      feeUnavailable: Boolean(
        (data as RecognitionResult & { feePendingReconciliation?: boolean }).feePendingReconciliation ||
          data.feeUnavailable ||
          (mode === 'checkout' && data.sessionId && data.estimatedFee == null)
      ),
      fullImageUrl: resolveSessionImageUrl(data.fullImageUrl),
      croppedPlateUrl: resolveSessionImageUrl(data.croppedPlateUrl),
      entryFullImageUrl: resolveSessionImageUrl(data.entryFullImageUrl),
      entryCroppedPlateUrl: resolveSessionImageUrl(data.entryCroppedPlateUrl),
      peakSurchargeVnd: typeof data.peakSurchargeVnd === 'number' ? data.peakSurchargeVnd : undefined,
      peakLines: data.peakLines ? normalizePeakLines(data.peakLines) : undefined,
      penaltySurchargeVnd: typeof data.penaltySurchargeVnd === 'number' ? data.penaltySurchargeVnd : undefined,
      penaltyStartUtc: typeof data.penaltyStartUtc === 'string' ? data.penaltyStartUtc : null,
    };
  },

  /**
   * Tra cứu đặt chỗ đang hiệu lực (Booking / Vé tháng) theo biển số ở Làn Vào
   * [GET /api/v1/sessions/booking-lookup?plate=...&lotId=...]
   */
  async lookupBookingForCheckIn(
    plate: string,
    lotId?: string
  ): Promise<BookingCheckInLookupResult | null> {
    const trimmed = plate?.trim();
    if (!trimmed || !lotId) return null;
    try {
      const q = new URLSearchParams({ plate: trimmed, lotId });
      const response = await sessionApiClient.get<BookingCheckInLookupResult>(
        `/api/v1/sessions/booking-lookup?${q.toString()}`
      );
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // Không tìm thấy hoặc Booking Service ngoại tuyến
    }
    return null;
  },

  /**
   * Phí tạm tính [GET /api/v1/sessions/fee-estimate]; null khi không tính được (không được coi là 0 đ).
   */
  async getFeeEstimate(
    lotId: string,
    entryTimeUtc: string,
    exitTimeUtc: string = new Date().toISOString()
  ): Promise<number | null> {
    if (!lotId || !entryTimeUtc) return null;
    try {
      const q = new URLSearchParams({ lotId, entryTime: entryTimeUtc, exitTime: exitTimeUtc });
      const res = await sessionApiClient.get<{ feeVnd?: number }>(
        `/api/v1/sessions/fee-estimate?${q.toString()}`
      );
      const fee = res.data?.feeVnd;
      return res.success && typeof fee === 'number' ? fee : null;
    } catch {
      return null;
    }
  },

  /**
   * Tra cứu phiên gửi xe đang hoạt động theo biển số [GET /api/v1/sessions/active-lookup?plate=...]
   */
  async lookupActiveSessionByPlate(
    plate: string,
    lotId?: string,
    options?: { throwOnError?: boolean }
  ): Promise<ParkingSessionSummary | null> {
    const trimmed = plate?.trim();
    if (!trimmed) return null;
    try {
      const q = new URLSearchParams();
      q.append('plate', trimmed);
      if (lotId) q.append('lotId', lotId);
      const response = await sessionApiClient.get<any>(
        `/api/v1/sessions/active-lookup?${q.toString()}`
      );
      if (response.success && response.data) {
        return mapActiveSession(response.data);
      }
      return null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      if (options?.throwOnError) {
        throw err;
      }
      return null;
    }
  },

  /**
   * Tra cứu phiên gửi xe đang hoạt động theo số vé (cả mã hoặc 6 ký tự cuối) [GET /api/v1/sessions/active-lookup?ticket=...].
   * Trả về null khi không có xe nào đang gửi với số vé này.
   */
  async lookupActiveSessionByTicket(
    ticket: string,
    lotId?: string
  ): Promise<ParkingSessionSummary | null> {
    const trimmed = ticket?.trim();
    if (!trimmed) return null;
    const q = new URLSearchParams();
    q.append('ticket', trimmed);
    if (lotId) q.append('lotId', lotId);
    try {
      const response = await sessionApiClient.get<any>(`/api/v1/sessions/active-lookup?${q.toString()}`);
      return response.success && response.data ? mapActiveSession(response.data) : null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  },

  /**
   * Lấy vé gửi xe của một phiên [GET /api/v1/sessions/{id}/ticket].
   */
  async getMyActiveSessions(signal?: AbortSignal): Promise<MyActiveParkingSession[]> {
    const response = await sessionApiClient.get<MyActiveParkingSession[]>('/api/v1/sessions/mine/active', { signal });
    return response.data ?? [];
  },

  async getMyVehicleParkingHistory(plate: string, page: number, signal?: AbortSignal): Promise<MyVehicleParkingHistory> {
    const query = new URLSearchParams({ plate, page: String(page) });
    const response = await sessionApiClient.get<MyVehicleParkingHistory>(`/api/v1/sessions/mine/history?${query}`, { signal });
    return response.data ?? { items: [], hasMore: false };
  },

  async getSessionTicket(sessionId: string): Promise<SessionTicket> {
    const response = await sessionApiClient.get<SessionTicket>(`/api/v1/sessions/${encodeURIComponent(sessionId)}/ticket`);
    if (!response.success || !response.data) {
      throw new ApiError(response.message || 'Không lấy được vé gửi xe.');
    }
    return response.data;
  },

  /**
   * Tra cứu phiên gửi xe đang hoạt động theo mã ô đỗ [GET /api/v1/sessions/active-lookup?slotCode=...]
   */
  async lookupActiveSessionBySlot(
    slotCode: string,
    lotId?: string
  ): Promise<ParkingSessionSummary | null> {
    const trimmed = slotCode?.trim();
    if (!trimmed) return null;
    try {
      const q = new URLSearchParams();
      q.append('slotCode', trimmed);
      if (lotId) q.append('lotId', lotId);
      const response = await sessionApiClient.get<any>(
        `/api/v1/sessions/active-lookup?${q.toString()}`
      );
      if (response.success && response.data) {
        return mapActiveSession(response.data, trimmed);
      }
    } catch {
      // Không tìm thấy phiên đang hoạt động tại ô này
    }
    return null;
  },

  /**
   * Gọi API xác nhận xe vào [POST /api/v1/sessions/check-in]
   */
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
      // A failed request never counts as a successful check-in, even without an HTTP status.
      return {
        success: false,
        message:
          lotAccessErrorMessage(err) ??
          (err instanceof ApiError && err.status ? err.message : NETWORK_ERROR_MESSAGE('vào')),
      };
    }
  },

  /**
   * Tải lên ảnh giấy tờ xác minh chủ xe khi khách mất vé
   * [POST /api/v1/sessions/{sessionId}/lost-ticket-documents].
   */
  async uploadLostTicketDocuments(
    sessionId: string,
    files: File[]
  ): Promise<{
    success: boolean;
    message: string;
    documentIds?: string[];
  }> {
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append('files', file);
      }
      const response = await sessionApiClient.post<string[]>(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}/lost-ticket-documents`,
        formData
      );
      const ids = Array.isArray(response.data) ? response.data : [];
      if (!response.success || ids.length === 0) {
        return {
          success: false,
          message: response.message || 'Không tải được ảnh giấy tờ. Vui lòng thử lại.',
        };
      }
      return {
        success: true,
        message: response.message || 'Đã tải lên ảnh giấy tờ xác minh.',
        documentIds: ids,
      };
    } catch (err) {
      return {
        success: false,
        message:
          lotAccessErrorMessage(err) ??
          (err instanceof ApiError && err.status ? err.message : NETWORK_ERROR_MESSAGE('ra')),
      };
    }
  },

  /**
   * Lấy danh sách ảnh giấy tờ mất vé của một phiên gửi xe
   * [GET /api/v1/sessions/{sessionId}/lost-ticket-documents].
   */
  async getLostTicketDocuments(sessionId: string): Promise<LostTicketDocumentItem[]> {
    const fallbackMessage = 'Không thể tải danh sách ảnh giấy tờ mất vé.';
    try {
      const response = await sessionApiClient.get<LostTicketDocumentItem[]>(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}/lost-ticket-documents`
      );
      if (!response.success) {
        throw new ApiError(response.message || fallbackMessage);
      }
      return Array.isArray(response.data) ? response.data : [];
    } catch (err) {
      throw mapLostTicketDocumentError(err, fallbackMessage);
    }
  },

  /**
   * Tải dữ liệu nhị phân (Blob) của một ảnh giấy tờ mất vé đã xác thực
   * [GET /api/v1/sessions/{sessionId}/lost-ticket-documents/{documentId}].
   */
  async getLostTicketDocumentBlob(sessionId: string, documentId: string): Promise<Blob> {
    const fallbackMessage = 'Không thể tải ảnh giấy tờ mất vé.';
    try {
      const response = await sessionApiClient.get<Blob>(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}/lost-ticket-documents/${encodeURIComponent(documentId)}`,
        { responseType: 'blob' }
      );
      if (!response.success || !(response.data instanceof Blob)) {
        throw new ApiError(
          !response.success && response.message ? response.message : fallbackMessage
        );
      }
      return response.data;
    } catch (err) {
      throw mapLostTicketDocumentError(err, fallbackMessage);
    }
  },

  /**
   * Gọi API xác nhận xe ra [POST /api/v1/sessions/check-out].
   * Không gửi totalFee: backend tự tính phí. errorCode PLATE_MISMATCH (HTTP 400) -> plateMismatch=true để hỏi xác nhận.
   */
  async confirmCheckOut(
    payload: CheckOutRequestPayload
  ): Promise<{
    success: boolean;
    message: string;
    session?: ParkingSessionSummary;
    plateMismatch?: boolean;
    exitCodeProblem?: boolean;
  }> {
    try {
      const formData = new FormData();
      if (payload.sessionId) {
        formData.append('sessionId', payload.sessionId);
      }
      formData.append('entryLicensePlate', payload.entryLicensePlate);
      formData.append('exitLicensePlate', payload.exitLicensePlate);
      formData.append('confidence', String(payload.confidence ?? 0));
      if (payload.confirmPlateMismatch) {
        formData.append('confirmPlateMismatch', 'true');
      }
      if (payload.exitTicketCode?.trim()) {
        formData.append('exitTicketCode', payload.exitTicketCode.trim());
      }
      if (payload.lostTicketReason?.trim()) {
        formData.append('lostTicketReason', payload.lostTicketReason.trim());
      }
      if (payload.lostTicketDocumentIds?.length) {
        for (const id of payload.lostTicketDocumentIds) {
          const trimmedId = id.trim();
          if (trimmedId) {
            formData.append('lostTicketDocumentIds', trimmedId);
          }
        }
      }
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
        session: response.data ? mapActiveSession(response.data) : undefined,
      };
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLATE_MISMATCH') {
        return { success: false, message: err.message, plateMismatch: true };
      }
      if (err instanceof ApiError && (err.code === 'EXIT_CODE_REQUIRED' || err.code === 'EXIT_CODE_MISMATCH')) {
        return { success: false, message: err.message, exitCodeProblem: true };
      }
      return {
        success: false,
        message:
          lotAccessErrorMessage(err) ??
          (err instanceof ApiError && err.status ? err.message : NETWORK_ERROR_MESSAGE('ra')),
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
    sortBy?: 'entryTime' | 'exitTime' | 'duration' | 'fee';
    sortDir?: 'asc' | 'desc';
  }): Promise<PagedSessionHistory> {
    try {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.status && params.status !== 'All') q.append('status', params.status);
      if (params?.lotId) q.append('lotId', params.lotId);
      if (params?.page) q.append('page', String(params.page));
      if (params?.pageSize) q.append('pageSize', String(params.pageSize));
      if (params?.sortBy) q.append('sortBy', params.sortBy);
      if (params?.sortDir) q.append('sortDir', params.sortDir);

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
      if (!res.data) return null;
      return res.data.peakLines ? { ...res.data, peakLines: normalizePeakLines(res.data.peakLines) } : res.data;
    } catch {
      return null;
    }
  },

  /**
   * Bước 1: Ghi nhận xe đậu sai slot và chỉ định 1 ô trống trong khu vực phạt.
   */
  async reportWrongSlot(payload: ReportWrongSlotPayload): Promise<SlotViolationRecord> {
    const res = await sessionApiClient.post<SlotViolationRecord>('/api/v1/sessions/violations/wrong-slot', payload);
    if (!res.success || !res.data) {
      throw new ApiError(res.message || 'Không thể ghi nhận xe đậu sai vị trí.', 400, res.errors);
    }
    return res.data;
  },

  /**
   * Bước 2: Xác nhận nhân viên đã di dời xe vào ô phạt được chỉ định.
   */
  async confirmRelocation(violationId: string, lotId?: string, notes?: string): Promise<SlotViolationRecord> {
    const query = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
    const res = await sessionApiClient.post<SlotViolationRecord>(
      `/api/v1/sessions/violations/${encodeURIComponent(violationId)}/confirm-relocation${query}`,
      { notes: notes?.trim() || null },
    );
    if (!res.success || !res.data) {
      throw new ApiError(res.message || 'Không thể xác nhận di dời xe.', 400, res.errors);
    }
    return res.data;
  },

  /**
   * Hủy báo cáo đậu sai slot đang chờ di dời và giải phóng ô phạt tạm giữ.
   */
  async cancelWrongSlotReport(violationId: string, lotId?: string, reason?: string): Promise<SlotViolationRecord> {
    const query = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
    const res = await sessionApiClient.post<SlotViolationRecord>(
      `/api/v1/sessions/violations/${encodeURIComponent(violationId)}/cancel${query}`,
      { reason: reason?.trim() || null },
    );
    if (!res.success || !res.data) {
      throw new ApiError(res.message || 'Không thể hủy báo cáo.', 400, res.errors);
    }
    return res.data;
  },

  /**
   * Lấy danh sách vi phạm đậu sai slot của bãi đỗ (mặc định có thể lọc theo trạng thái).
   */
  async getSlotViolations(lotId: string, status?: ViolationRelocationStatus): Promise<SlotViolationRecord[]> {
    try {
      const q = new URLSearchParams({ lotId });
      if (status) q.append('status', status);
      const res = await sessionApiClient.get<SlotViolationRecord[]>(`/api/v1/sessions/violations?${q.toString()}`);
      return res.data ?? [];
    } catch {
      return [];
    }
  },

  /**
   * Lấy lịch sử vi phạm đậu sai slot của một phiên gửi xe.
   */
  async getSessionViolations(sessionId: string): Promise<SlotViolationRecord[]> {
    try {
      const res = await sessionApiClient.get<SlotViolationRecord[]>(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}/violations`,
      );
      return res.data ?? [];
    } catch {
      return [];
    }
  },
};

export type ViolationRelocationStatus = 'PendingRelocation' | 'Relocated' | 'Cancelled' | 'PendingSlotRelease' | 'Penalized';
export type SlotViolationType = 'WrongSlot' | 'Overstay';

export interface SlotViolationRecord {
  id: string;
  parkingLotId: string;
  sessionId: string;
  sessionCode: string;
  licensePlate: string;
  type?: SlotViolationType;
  originalSlotId: string;
  originalSlotCode: string;
  misplacedSlotId: string;
  misplacedSlotCode: string;
  targetPenaltySlotId: string;
  targetPenaltySlotCode: string;
  status: ViolationRelocationStatus;
  reportedByStaffId: string;
  reportedByStaffName?: string | null;
  reportedAtUtc: string;
  relocatedByStaffId?: string | null;
  relocatedByStaffName?: string | null;
  relocatedAtUtc?: string | null;
  notes?: string | null;
}

export interface ReportWrongSlotPayload {
  expectedSessionId: string;
  expectedSlotCode: string;
  parkingLotId: string;
  misplacedSlotCode: string;
  licensePlate: string;
  notes?: string;
}
