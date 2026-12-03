export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'active'
  | 'expired'
  | 'canceled'
  | 'cancelled';

export interface BookingReservation {
  id: string;
  bookingCode: string;
  userId?: string;
  lotId: string;
  lotName?: string;
  lotAddress?: string;
  floorNumber?: number;
  floorName?: string;
  slotId?: string;
  slotCode: string;
  slotType?: 'standard' | 'ev';
  vehicleId?: string;
  licensePlate: string;
  vehicleModel?: string;
  isEvVehicle?: boolean;
  vehicleEngineType?: 'gas/oil' | 'ev' | 'hybrid';
  bookingType?: 'hourly' | 'monthly';
  startDate: string; // YYYY-MM-DD (start date)
  endDate?: string; // YYYY-MM-DD (end date)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  startTimeIso?: string; // Exact ISO 8601 UTC start timestamp from BE
  endTimeIso?: string; // Exact ISO 8601 UTC end timestamp from BE
  durationHours?: number;
  totalFee: number;
  originalFee?: number;
  baseAmount?: number;
  overnightAmount?: number;
  voucherCode?: string | null;
  discountAmount?: number;
  peakSurcharge?: number; // peak surcharge (VND) already in totalFee; 0 or missing = none
  peakMinutes?: number;
  status?: BookingStatus;
  paymentStatus?: 'unpaid' | 'paid' | 'refunded';
  paymentMethod?: 'VietQR' | 'ePass' | 'MoMo' | string;
  paymentExpiresAt?: string; // ISO 8601 string (15 mins from creation)
  remainingSeconds?: number; // Countdown seconds from backend (e.g. 900)
  createdAt?: string; // ISO 8601 string
  confirmedAt?: string; // ISO 8601 string
  cancelledAt?: string; // ISO 8601 string
  cancellationRefundPercent?: number | null;
  refundAmount?: number | null;
  refundChannel?: 'Wallet' | 'CashCounter' | 'WalletAndCash' | 'None' | string | null;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}

export interface CreateBookingDto {
  lotId: string;
  lotName?: string;
  lotAddress?: string;
  floorNumber?: number;
  floorName?: string;
  slotId?: string;
  slotCode: string;
  slotType?: 'standard' | 'ev';
  vehicleId: string;
  licensePlate: string;
  contactPhone?: string;
  vehicleModel?: string;
  isEvVehicle?: boolean;
  vehicleEngineType?: 'gas/oil' | 'ev' | 'hybrid';
  bookingType?: 'hourly' | 'monthly';
  date: string; // Start date
  startDate?: string;
  endDate?: string; // End date
  startTime: string;
  endTime: string;
  voucherCode?: string;
  paymentMethod?: 'payos' | 'wallet' | 'vnpay';
}

export interface BookingHistorySummary {
  total: number;
  pendingPayment: number;
  confirmed: number;
  active: number;
  expired: number;
  cancelled: number;
}

export interface BookingHistoryFilter {
  search?: string;
  status?: BookingStatus | 'all';
  lotId?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedBookingResult {
  items: BookingReservation[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const BOOKING_STATUS_CONFIG: Record<
  BookingStatus,
  { label: string; badgeClass: string; borderClass: string }
> = {
  pending_payment: {
    label: 'Chờ thanh toán',
    badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
    borderClass: 'border-amber-500/30',
  },
  confirmed: {
    label: 'Chờ gửi xe',
    badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    borderClass: 'border-emerald-500/30',
  },
  active: {
    label: 'Đang hoạt động',
    badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
    borderClass: 'border-blue-500/30',
  },
  canceled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    borderClass: 'border-rose-500/30',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    borderClass: 'border-rose-500/30',
  },
  expired: {
    label: 'Hết hạn',
    badgeClass: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border border-slate-500/20',
    borderClass: 'border-slate-500/30',
  },
};
