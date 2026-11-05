export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'active'
  | 'expired'
  | 'canceled'
  | 'cancelled';

export interface BookingPaymentInfo {
  bankName: string;
  accountName: string;
  accountNumber: string;
  amount: number;
  transferContent: string;
  qrUrl: string;
}

export interface BookingReservation {
  id: string;
  bookingCode: string;
  userId?: string;
  userName?: string;
  lotId: string;
  lotName?: string;
  lotAddress?: string;
  floorNumber?: number;
  floorName?: string;
  slotCode: string;
  slotType?: 'standard' | 'ev';
  vehicleId?: string;
  licensePlate: string;
  vehicleModel?: string;
  isEvVehicle?: boolean;
  bookingType?: 'hourly' | 'monthly';
  startDate: string; // YYYY-MM-DD (start date)
  endDate?: string; // YYYY-MM-DD (end date)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationHours?: number;
  reservationFee?: number;
  estimatedParkingFee?: number;
  totalFee: number;
  status?: BookingStatus;
  paymentStatus?: 'unpaid' | 'paid' | 'refunded';
  paymentMethod?: 'VietQR' | 'ePass' | 'MoMo' | string;
  paymentExpiresAt?: string; // ISO 8601 string (15 mins from creation)
  remainingSeconds?: number; // Countdown seconds from backend (e.g. 900)
  payment?: BookingPaymentInfo;
  createdAt?: string; // ISO 8601 string
  confirmedAt?: string; // ISO 8601 string
  cancelledAt?: string; // ISO 8601 string
  qrCheckinCode?: string; // Voucher check-in code
}

export interface CreateBookingDto {
  lotId: string;
  lotName?: string;
  lotAddress?: string;
  floorNumber?: number;
  floorName?: string;
  slotCode: string;
  slotType?: 'standard' | 'ev';
  vehicleId: string;
  licensePlate: string;
  vehicleModel?: string;
  isEvVehicle?: boolean;
  bookingType?: 'hourly' | 'monthly';
  date: string; // Start date
  startDate?: string;
  endDate?: string; // End date
  startTime: string;
  endTime: string;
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
    badgeClass: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    borderClass: 'border-amber-500/30',
  },
  confirmed: {
    label: 'Đã xác nhận',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    borderClass: 'border-emerald-500/30',
  },
  active: {
    label: 'Đang gửi xe',
    badgeClass: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
    borderClass: 'border-blue-500/30',
  },
  canceled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    borderClass: 'border-rose-500/30',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    borderClass: 'border-rose-500/30',
  },
  expired: {
    label: 'Hết hạn',
    badgeClass: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border border-slate-500/20',
    borderClass: 'border-slate-500/30',
  },
};
