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
    // DD/MM/YYYY
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`${y}-${m}-${d}T${time}:00`).getTime();
    }
    // DD/MM/YY
    if (/^\d{2}\/\d{2}\/\d{2}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`20${y}-${m}-${d}T${time}:00`).getTime();
    }
    // YYYY-MM-DD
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
 * - 'cancelled': user cancelled OR overdue payment (unpaid after 15m)
 * - 'confirmed': payment confirmed, before the active window
 * - 'active': payment confirmed and opened to use (10m before start time until end time)
 * - 'expired': payment confirmed and over end time of booking
 * - 'pending_payment': unpaid and within 15m payment countdown
 */
export const getEffectiveBookingStatus = (
  item: BookingReservation,
  nowMs = Date.now()
): BookingStatus => {
  // 1. Canceled: user cancelled OR overdue payment
  if (item.status === 'cancelled') {
    return 'cancelled';
  }
  const expiresAtMs = item.paymentExpiresAt ? new Date(item.paymentExpiresAt).getTime() : 0;
  const isUnpaidExpired = item.paymentStatus === 'unpaid' && expiresAtMs > 0 && expiresAtMs < nowMs;
  if (isUnpaidExpired) {
    return 'cancelled';
  }

  // Pending payment within 15m countdown
  if (item.paymentStatus === 'unpaid') {
    return 'pending_payment';
  }

  // 2. Confirmed payment -> time window logic:
  // active: 10m before start time of booking until end time
  // expired: over end time of booking
  // confirmed: payment confirmed, before 10m window
  const { endMs, openMs } = getBookingTimeRangeMs(item);
  if (!isNaN(endMs) && nowMs > endMs) {
    return 'expired';
  }
  if (!isNaN(openMs) && !isNaN(endMs) && nowMs >= openMs && nowMs <= endMs) {
    return 'active';
  }
  return 'confirmed';
};

const STORAGE_KEY = 'spacein_user_bookings';

export const bookingService = {
  /**
   * Lấy danh sách toàn bộ đặt chỗ từ LocalStorage
   */
  _getAllBookings(): BookingReservation[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      return JSON.parse(raw) as BookingReservation[];
    } catch {
      return [];
    }
  },

  _saveBookings(bookings: BookingReservation[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    } catch (e) {
      console.error('Failed to save bookings to localStorage:', e);
    }
  },

  /**
   * Tính toán thời lượng (giờ) giữa startTime và endTime trong cùng ngày
   */
  calculateDurationHours(startTime: string, endTime: string): number {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    if (Number.isNaN(startH) || Number.isNaN(endH)) return 0.25;

    let totalMinutes = endH * 60 + endM - (startH * 60 + startM);
    if (totalMinutes <= 0) totalMinutes = 15; // Tối thiểu 15 phút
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

    const reservationFee = 15000; // Phí giữ chỗ cố định
    const baseHourly = pricing?.hourlyPrice && pricing.hourlyPrice > 0 ? pricing.hourlyPrice : 20000;
    const hourlyRate = slotType === 'ev' ? (baseHourly === 20000 ? 30000 : Math.round(baseHourly * 1.5)) : baseHourly;
    const safeHours = Math.max(0.25, durationHours);

    // Grace period check (15m default): Nếu thời lượng <= graceMinutes, miễn phí tiền gửi xe
    const durationMinutes = Math.round(safeHours * 60);
    const graceMinutes = pricing?.graceMinutes && pricing.graceMinutes > 0 ? pricing.graceMinutes : 15;
    const isGraceApplied = durationMinutes <= graceMinutes;

    let estimatedParkingFee = Math.round(safeHours * hourlyRate);
    if (isGraceApplied) {
      estimatedParkingFee = 0;
    }

    // Overnight surcharge check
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
   * Tạo yêu cầu đặt chỗ mới (trạng thái pending_payment, thời hạn 15 phút)
   */
  async createBooking(dto: CreateBookingDto, userName = 'Khách hàng'): Promise<BookingReservation> {
    const all = this._getAllBookings();
    const isMonthly = dto.bookingType === 'monthly';
    const computedEndDate = isMonthly
      ? dto.endDate || addOneMonth(dto.date)
      : dto.endDate || dto.date;

    const durationHours = isMonthly
      ? 720
      : computedEndDate
      ? this.calculateDurationHoursWithDates(dto.date, dto.startTime, computedEndDate, dto.endTime)
      : this.calculateDurationHours(dto.startTime, dto.endTime);

    const fees = this.calculateFees(
      durationHours,
      dto.slotType,
      undefined,
      {
        startDate: dto.date,
        startTime: dto.startTime,
        endDate: computedEndDate,
        endTime: dto.endTime,
      },
      dto.bookingType
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000); // 15 phút
    const codeNum = Math.floor(100000 + Math.random() * 900000);
    const bookingCode = `BK-${codeNum}`;

    const newBooking: BookingReservation = {
      id: `booking-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bookingCode,
      userId: 'user-default',
      userName,
      lotId: dto.lotId,
      lotName: dto.lotName || (dto.lotId.includes('outdoor') ? 'Bãi xe ngoài trời B' : 'Bãi xe nhiều tầng A'),
      lotAddress: dto.lotAddress || (dto.lotId.includes('outdoor') ? '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh' : '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh'),
      floorNumber: dto.floorNumber,
      floorName: dto.floorName || (dto.floorNumber === 0 ? 'Tầng G' : `Tầng ${dto.floorNumber}`),
      slotCode: dto.slotCode,
      slotType: dto.slotType || 'standard',
      vehicleId: dto.vehicleId,
      licensePlate: dto.licensePlate,
      vehicleModel: dto.vehicleModel || 'Ô tô tiêu chuẩn',
      isEvVehicle:
        dto.isEvVehicle ??
        (dto.slotType === 'ev' ||
          Boolean(dto.vehicleModel?.toLowerCase().includes('vf') || dto.vehicleModel?.toLowerCase().includes('vinfast'))),
      bookingType: dto.bookingType || 'hourly',
      startDate: dto.date,
      endDate: computedEndDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
      durationHours,
      reservationFee: fees.reservationFee,
      estimatedParkingFee: fees.estimatedParkingFee,
      totalFee: fees.totalFee,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentMethod: 'VietQR',
      paymentExpiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
      qrCheckinCode: `SPACEIN-PASS-${codeNum}`,
    };

    all.unshift(newBooking);
    this._saveBookings(all);
    return newBooking;
  },

  /**
   * Lấy chi tiết đặt chỗ theo ID
   */
  async getBookingById(id: string): Promise<BookingReservation | null> {
    const all = this._getAllBookings();
    const found = all.find((b) => b.id === id || b.bookingCode === id);
    return found || null;
  },

  /**
   * Lấy danh sách lịch sử đặt chỗ có phân trang và bộ lọc
   */
  async getMyBookings(filter: BookingHistoryFilter = {}): Promise<PagedBookingResult> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, filter.pageSize ?? 10));
    let all = this._getAllBookings();

    // Tự động kiểm tra và cập nhật trạng thái nếu đơn pending đã quá 15 phút (unpaid) thành 'cancelled'
    const nowTime = Date.now();
    let hasChanges = false;
    all = all.map((item) => {
      const isUnpaidExpired =
        item.paymentStatus === 'unpaid' && new Date(item.paymentExpiresAt).getTime() < nowTime;
      if (isUnpaidExpired && item.status !== 'cancelled') {
        hasChanges = true;
        return { ...item, status: 'cancelled' as BookingStatus };
      }
      return item;
    });
    if (hasChanges) {
      this._saveBookings(all);
    }

    // Lọc theo search
    if (filter.search && filter.search.trim()) {
      const q = filter.search.toLowerCase().trim();
      all = all.filter(
        (b) =>
          b.bookingCode.toLowerCase().includes(q) ||
          b.slotCode.toLowerCase().includes(q) ||
          b.licensePlate.toLowerCase().includes(q) ||
          b.lotName.toLowerCase().includes(q)
      );
    }

    // Lọc theo status (active, confirmed, expired, cancelled, pending_payment)
    if (filter.status && filter.status !== 'all') {
      all = all.filter((b) => {
        const currentStatus = getEffectiveBookingStatus(b, nowTime);
        if (filter.status === 'cancelled' || (filter.status as string) === 'canceled') {
          return currentStatus === 'cancelled';
        }
        return currentStatus === filter.status;
      });
    }

    const totalCount = all.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const startIndex = (page - 1) * pageSize;
    const items = all.slice(startIndex, startIndex + pageSize);

    return {
      items,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  },

  /**
   * Xác nhận thanh toán thành công (giữ chỗ bảo lưu an toàn)
   */
  async confirmPayment(bookingId: string): Promise<BookingReservation> {
    const all = this._getAllBookings();
    const idx = all.findIndex((b) => b.id === bookingId || b.bookingCode === bookingId);
    if (idx === -1) {
      throw new Error('Không tìm thấy thông tin đặt chỗ.');
    }

    const current = all[idx];
    const now = new Date();
    // Kiểm tra hết hạn 15 phút
    if (new Date(current.paymentExpiresAt).getTime() < now.getTime()) {
      throw new Error('Thời gian thanh toán 15 phút đã hết hạn. Vui lòng tạo đặt chỗ mới.');
    }

    const updated: BookingReservation = {
      ...current,
      status: 'confirmed',
      paymentStatus: 'paid',
      confirmedAt: now.toISOString(),
    };

    all[idx] = updated;
    this._saveBookings(all);
    return updated;
  },

  /**
   * Hủy đặt chỗ
   */
  async cancelBooking(bookingId: string): Promise<BookingReservation> {
    const all = this._getAllBookings();
    const idx = all.findIndex((b) => b.id === bookingId || b.bookingCode === bookingId);
    if (idx === -1) {
      throw new Error('Không tìm thấy thông tin đặt chỗ.');
    }

    const current = all[idx];
    const updated: BookingReservation = {
      ...current,
      status: 'cancelled',
      paymentStatus: current.paymentStatus === 'paid' ? 'refunded' : 'unpaid',
      cancelledAt: new Date().toISOString(),
    };

    all[idx] = updated;
    this._saveBookings(all);
    return updated;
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
