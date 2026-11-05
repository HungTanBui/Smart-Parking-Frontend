import { bookingApiClient } from './apiClient';
import {
  BookingReservation,
  BookingStatus,
  CreateBookingDto,
  BookingHistoryFilter,
  PagedBookingResult,
} from '@/domain/entities/booking.entity';
import { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';

/**
 * Checks if a booking time interval intersects the overnight window (default 22:00 - 06:00)
 */
export const checkIsOvernightWindow = (
  startDate?: string,
  startTime?: string,
  endDate?: string,
  endTime?: string,
  overnightStart = '22:00',
  overnightEnd = '06:00'
): boolean => {
  if (!startDate || !startTime || !endDate || !endTime) return false;
  try {
    const startMs = new Date(`${startDate}T${startTime}:00`).getTime();
    const endMs = new Date(`${endDate}T${endTime}:00`).getTime();
    if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) return false;

    const [onStartH] = overnightStart.split(':').map(Number);
    const [onEndH] = overnightEnd.split(':').map(Number);

    let cur = startMs;
    while (cur < endMs) {
      const d = new Date(cur);
      const h = d.getHours();
      const m = d.getMinutes();
      if (h >= onStartH || h < onEndH || (h === onEndH && m === 0)) {
        return true;
      }
      cur += 30 * 60 * 1000;
    }
    return false;
  } catch {
    return false;
  }
};

/**
 * Calculates a date string exactly 1 month later (YYYY-MM-DD)
 */
export const addOneMonth = (startDate: string): string => {
  try {
    const [y, m, d] = startDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateObj.setMonth(dateObj.getMonth() + 1);
    const ny = dateObj.getFullYear();
    const nm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const nd = String(dateObj.getDate()).padStart(2, '0');
    return `${ny}-${nm}-${nd}`;
  } catch {
    return startDate;
  }
};

/**
 * Calculates time range bounds (in ms) for a booking reservation
 */
export const getBookingTimeRangeMs = (item: {
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  date?: string;
}): { startMs: number; endMs: number; openMs: number } => {
  const parseDateTimeToMs = (dateStr?: string, timeStr?: string): number => {
    if (!dateStr) return NaN;
    const time = timeStr && timeStr.includes(':') ? timeStr : '00:00';
    const cleanDate = dateStr.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`${y}-${m}-${d}T${time}:00`).getTime();
    }
    if (/^\d{2}\/\d{2}\/\d{2}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`20${y}-${m}-${d}T${time}:00`).getTime();
    }
    const isoDate = cleanDate.split('T')[0];
    return new Date(`${isoDate}T${time}:00`).getTime();
  };

  const startMs = parseDateTimeToMs(item.startDate || (item as any).date, item.startTime);
  const endMs = parseDateTimeToMs(item.endDate || item.startDate || (item as any).date, item.endTime);
  const openMs = isNaN(startMs) ? NaN : startMs - 10 * 60 * 1000; // 10 minutes before start time

  return { startMs, endMs, openMs };
};

/**
 * Returns the effective lifecycle status for history display:
 * - 'canceled': user canceled OR overdue payment (unpaid after 15m)
 * - 'confirmed': payment confirmed, before the active window
 * - 'active': payment confirmed and opened to use (10m before start time until end time)
 * - 'expired': payment confirmed and over end time of booking
 * - 'pending_payment': unpaid and within 15m payment countdown
 */
export const getEffectiveBookingStatus = (
  item: BookingReservation,
  nowMs = Date.now()
): BookingStatus => {
  if (item.status === 'canceled' || item.status === 'cancelled') {
    return 'canceled';
  }
  const expiresAtMs = item.paymentExpiresAt ? new Date(item.paymentExpiresAt).getTime() : 0;
  const isUnpaidExpired = item.paymentStatus === 'unpaid' && expiresAtMs > 0 && expiresAtMs < nowMs;
  if (isUnpaidExpired) {
    return 'canceled';
  }

  if (item.paymentStatus === 'unpaid') {
    return 'pending_payment';
  }

  const { endMs, openMs } = getBookingTimeRangeMs(item);
  if (!isNaN(endMs) && nowMs > endMs) {
    return 'expired';
  }
  if (!isNaN(openMs) && !isNaN(endMs) && nowMs >= openMs && nowMs <= endMs) {
    return 'active';
  }
  return 'confirmed';
};

export const bookingService = {
  /**
   * Tính toán thời lượng (giờ) giữa startTime và endTime trong cùng ngày
   */
  calculateDurationHours(startTime: string, endTime: string): number {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    if (Number.isNaN(startH) || Number.isNaN(endH)) return 0.25;

    let totalMinutes = endH * 60 + endM - (startH * 60 + startM);
    if (totalMinutes <= 0) totalMinutes = 15;
    return Math.max(0.25, Math.round((totalMinutes / 60) * 100) / 100);
  },

  /**
   * Tính toán thời lượng (giờ) đầy đủ giữa startDate + startTime và endDate + endTime
   */
  calculateDurationHoursWithDates(
    startDate: string,
    startTime: string,
    endDate: string,
    endTime: string
  ): number {
    try {
      const startMs = new Date(`${startDate}T${startTime}:00`).getTime();
      const endMs = new Date(`${endDate}T${endTime}:00`).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        return this.calculateDurationHours(startTime, endTime);
      }
      const diffMs = endMs - startMs;
      if (diffMs <= 0) return 0.25;
      const totalMinutes = Math.max(15, Math.round(diffMs / 60000));
      return Math.max(0.25, Math.round((totalMinutes / 60) * 100) / 100);
    } catch {
      return this.calculateDurationHours(startTime, endTime);
    }
  },

  /**
   * Tính toán phí đặt chỗ và tạm tính tiền gửi xe responsive theo biểu phí bãi đỗ (LotPricingPolicy)
   */
  calculateFees(
    durationHours: number,
    slotType: 'standard' | 'ev' = 'standard',
    pricing?: LotPricingPolicy | null,
    dateParams?: { startDate?: string; startTime?: string; endDate?: string; endTime?: string },
    bookingType: 'hourly' | 'monthly' = 'hourly'
  ): {
    reservationFee: number;
    estimatedParkingFee: number;
    overnightFee: number;
    totalFee: number;
    hourlyRate: number;
    isOvernightApplied: boolean;
    isGraceApplied: boolean;
  } {
    if (bookingType === 'monthly') {
      const monthlyFee = pricing?.monthlyFee && pricing.monthlyFee > 0 ? pricing.monthlyFee : 1600000;
      return {
        reservationFee: 0,
        estimatedParkingFee: monthlyFee,
        overnightFee: 0,
        totalFee: monthlyFee,
        hourlyRate: 0,
        isOvernightApplied: false,
        isGraceApplied: false,
      };
    }

    const reservationFee = 15000;
    const baseHourly = pricing?.hourlyPrice && pricing.hourlyPrice > 0 ? pricing.hourlyPrice : 20000;
    const hourlyRate = slotType === 'ev' ? (baseHourly === 20000 ? 30000 : Math.round(baseHourly * 1.5)) : baseHourly;
    const safeHours = Math.max(0.25, durationHours);

    const durationMinutes = Math.round(safeHours * 60);
    const graceMinutes = pricing?.graceMinutes && pricing.graceMinutes > 0 ? pricing.graceMinutes : 15;
    const isGraceApplied = durationMinutes <= graceMinutes;

    let estimatedParkingFee = Math.round(safeHours * hourlyRate);
    if (isGraceApplied) {
      estimatedParkingFee = 0;
    }

    let isOvernightApplied = false;
    let overnightFee = 0;
    if (dateParams?.startDate && dateParams?.startTime && dateParams?.endDate && dateParams?.endTime) {
      isOvernightApplied = checkIsOvernightWindow(
        dateParams.startDate,
        dateParams.startTime,
        dateParams.endDate,
        dateParams.endTime,
        pricing?.overnightStart || '22:00',
        pricing?.overnightEnd || '06:00'
      );
      if (isOvernightApplied) {
        overnightFee = pricing?.overnightFee && pricing.overnightFee > 0 ? pricing.overnightFee : 50000;
      }
    }

    const totalFee = reservationFee + estimatedParkingFee + overnightFee;

    return {
      reservationFee,
      estimatedParkingFee,
      overnightFee,
      totalFee,
      hourlyRate,
      isOvernightApplied,
      isGraceApplied,
    };
  },

  /**
   * 2.1 Tạo đơn đặt chỗ mới (POST /api/v1/bookings)
   */
  async createBooking(dto: CreateBookingDto, _userName?: string): Promise<BookingReservation> {
    const isMonthly = dto.bookingType === 'monthly';
    const computedEndDate = isMonthly
      ? dto.endDate || addOneMonth(dto.date || dto.startDate || '')
      : dto.endDate || dto.date || dto.startDate;

    const requestBody = {
      lotId: dto.lotId,
      slotCode: dto.slotCode,
      vehicleId: dto.vehicleId,
      licensePlate: dto.licensePlate,
      bookingType: dto.bookingType || 'hourly',
      startDate: dto.startDate || dto.date,
      endDate: computedEndDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
    };

    const res = await bookingApiClient.post<BookingReservation>('/bookings', requestBody);
    if (!res.data) {
      throw new Error(res.message || 'Không thể tạo đơn đặt chỗ.');
    }
    return res.data;
  },

  /**
   * 2.2 Lấy lịch sử đặt chỗ của tôi (GET /api/v1/bookings/my-bookings)
   */
  async getMyBookings(filter: BookingHistoryFilter = {}): Promise<PagedBookingResult> {
    const query = new URLSearchParams();
    if (filter.page) query.set('page', String(filter.page));
    if (filter.pageSize) query.set('pageSize', String(filter.pageSize));
    if (filter.status && filter.status !== 'all') {
      const normalizedStatus = filter.status === 'cancelled' ? 'canceled' : filter.status;
      query.set('status', normalizedStatus);
    }
    if (filter.search && filter.search.trim()) {
      query.set('search', filter.search.trim());
    }

    const endpoint = `/bookings/my-bookings${query.toString() ? `?${query.toString()}` : ''}`;
    const res = await bookingApiClient.get<PagedBookingResult>(endpoint);
    if (!res.data) {
      return {
        items: [],
        totalCount: 0,
        page: filter.page || 1,
        pageSize: filter.pageSize || 10,
        totalPages: 0,
      };
    }
    return res.data;
  },

  /**
   * 2.3 Xem chi tiết đơn đặt chỗ (GET /api/v1/bookings/{id})
   */
  async getBookingById(id: string): Promise<BookingReservation | null> {
    try {
      const res = await bookingApiClient.get<BookingReservation>(
        `/bookings/${encodeURIComponent(id)}`
      );
      return res.data ?? null;
    } catch (err: any) {
      if (err?.status === 404) return null;
      throw err;
    }
  },

  /**
   * 2.4 Xác nhận thanh toán đặt chỗ (POST /api/v1/bookings/{id}/confirm)
   */
  async confirmPayment(
    bookingId: string,
    paymentMethod = 'VietQR',
    transactionRef?: string
  ): Promise<BookingReservation> {
    const res = await bookingApiClient.post<BookingReservation>(
      `/bookings/${encodeURIComponent(bookingId)}/confirm`,
      {
        paymentMethod,
        transactionRef: transactionRef || `MB-${Date.now().toString().slice(-6)}`,
      }
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể xác nhận thanh toán.');
    }
    return res.data;
  },

  /**
   * 2.5 Hủy đơn đặt chỗ (POST /api/v1/bookings/{id}/cancel)
   */
  async cancelBooking(bookingId: string): Promise<BookingReservation> {
    const res = await bookingApiClient.post<BookingReservation>(
      `/bookings/${encodeURIComponent(bookingId)}/cancel`
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể hủy đơn đặt chỗ.');
    }
    return res.data;
  },

  /**
   * Sinh đường dẫn ảnh mã VietQR chuẩn cho thanh toán
   */
  getVietQrUrl(bookingCode: string, totalAmount: number): string {
    const bankId = 'MBBANK';
    const accountNo = '090912345678';
    const accountName = encodeURIComponent('SPACEIN PARKING SYSTEM');
    const addInfo = encodeURIComponent(`SPACEIN ${bookingCode}`);
    return `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?amount=${totalAmount}&addInfo=${addInfo}&accountName=${accountName}`;
  },
};
