import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  RefreshCw,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  XCircle,
  CreditCard,
  QrCode,
  Receipt,
  RotateCcw,
  Copy,
  Check,
  MapPin,
  Clock,
  Car,
  Zap,
  Leaf,
  ShieldCheck,
  Printer,
  Building2,
  X,
  ArrowRight,
  ArrowUpDown,
  Eye,
} from 'lucide-react';
import {
  BookingHistorySummary,
  BookingReservation,
  BookingStatus,
  BOOKING_STATUS_CONFIG,
} from '@/domain/entities/booking.entity';
import { Vehicle } from '@/domain/entities/vehicle.entity';
import { QrCodeSvg } from '@/components/common/QrCodeSvg';
import {
  bookingService,
  getBookingTimeRangeMs,
  getCancelRefundRule,
  getEffectiveBookingStatus,
  getPaidCancellationRefundOutcome,
  isEvSlotCode,
  isPaidBookingCancellable,
} from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { VatInvoiceModal } from '@/components/payment/VatInvoiceModal';
import { BookingDetailModal } from './BookingDetailModal';
import { BookingCancelDialog } from './BookingCancelDialog';
import { BookingFeeBreakdown, buildBookingReceiptPrintHtml } from './BookingFeeBreakdown';
import { formatToDdMmYy } from './DateTimeCombinedBlockPicker';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';

export interface BookingHistoryViewProps {
  onNewBookingClick?: () => void;
  onContinuePayment: (booking: BookingReservation) => void;
  onRebook?: (booking: BookingReservation) => void;
  vehicles?: Vehicle[];
}

const normalizePlateKey = (plate?: string | null): string =>
  (plate || '').replace(/[-\s.]/g, '').toUpperCase();

type BookingSortOption =
  | 'newest'
  | 'oldest'
  | 'start_asc'
  | 'start_desc'
  | 'fee_desc'
  | 'fee_asc';

function getBookingStartMs(booking: BookingReservation): number {
  const { startMs } = getBookingTimeRangeMs(booking);
  return Number.isFinite(startMs) ? startMs : 0;
}

function getBookingCreatedMs(booking: BookingReservation): number {
  if (booking.createdAt) {
    const parsed = Date.parse(booking.createdAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  return getBookingStartMs(booking);
}

const WEEKDAY_VI = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function formatBookingDayLabel(rawDate?: string): string {
  const datePart = (rawDate || '').slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return formatToDdMmYy(rawDate) || '--';
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return formatToDdMmYy(rawDate) || '--';
  return `${WEEKDAY_VI[dt.getDay()]}, ${d} thg ${m}`;
}

function formatBookingDurationLabel(booking: BookingReservation, isMonthly: boolean): string {
  if (isMonthly) {
    return '1 tháng (30 ngày)';
  }
  let hours = booking.durationHours;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) {
    const { startMs, endMs } = getBookingTimeRangeMs(booking);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      hours = (endMs - startMs) / 3_600_000;
    } else {
      hours = 0;
    }
  }
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  if (totalMinutes === 0) return '0 giờ';
  if (totalMinutes < 60) return `${totalMinutes} phút`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

const STATUS_ACCENT_BAR_CLASS: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-500',
  confirmed: 'bg-emerald-500',
  active: 'bg-blue-500',
  canceled: 'bg-rose-500',
  cancelled: 'bg-rose-500',
  expired: 'bg-[var(--text-dim)]',
};

const STATUS_FILTER_OPTIONS: Array<{
  val: BookingStatus | 'all';
  label: string;
}> = [
  { val: 'all', label: 'Tất cả' },
  { val: 'pending_payment', label: 'Chờ thanh toán' },
  { val: 'confirmed', label: 'Chờ gửi xe' },
  { val: 'active', label: 'Đang hoạt động' },
  { val: 'expired', label: 'Hết hạn' },
  { val: 'canceled', label: 'Đã hủy' },
];

const STATUS_DOT_CLASS: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-500',
  confirmed: 'bg-emerald-500',
  active: 'bg-blue-500 animate-pulse',
  canceled: 'bg-rose-500',
  cancelled: 'bg-rose-500',
  expired: 'bg-[var(--text-dim)]',
};

function getRemainingPaymentSeconds(
  booking: BookingReservation,
  nowMs: number,
  loadedAtMs: number
): number | null {
  if (booking.paymentExpiresAt) {
    const expiresAtMs = Date.parse(booking.paymentExpiresAt);
    if (Number.isFinite(expiresAtMs)) {
      return Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
    }
  }
  if (typeof booking.remainingSeconds === 'number' && booking.remainingSeconds > 0) {
    const elapsedSinceLoad = Math.max(0, Math.floor((nowMs - loadedAtMs) / 1000));
    return Math.max(0, booking.remainingSeconds - elapsedSinceLoad);
  }
  return null;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getVisiblePages(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  let start = Math.max(2, currentPage - 1);
  let end = Math.min(totalPages - 1, currentPage + 1);
  if (currentPage <= 3) {
    end = Math.max(end, 4);
  }
  if (currentPage >= totalPages - 2) {
    start = Math.min(start, totalPages - 3);
  }
  if (start > 2) {
    pages.push('ellipsis');
  }
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (end < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);
  return pages;
}

const BookingPaymentCountdown: React.FC<{ booking: BookingReservation; loadedAtMs: number }> = ({
  booking,
  loadedAtMs,
}) => {
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const remainingPaymentSeconds = getRemainingPaymentSeconds(booking, tickNowMs, loadedAtMs);

  useEffect(() => {
    if (remainingPaymentSeconds === null || remainingPaymentSeconds <= 0) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setTickNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [remainingPaymentSeconds]);

  return remainingPaymentSeconds !== null && remainingPaymentSeconds > 0 ? (
    <span
      data-testid="payment-countdown"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-[11px] font-sans font-bold tabular-nums text-amber-700 dark:text-amber-300"
    >
      <Clock className="size-3 shrink-0" />
      <span>Còn {formatCountdown(remainingPaymentSeconds)}</span>
    </span>
  ) : (
    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
      Cần thanh toán để giữ chỗ
    </span>
  );
};

export const BookingHistoryView: React.FC<BookingHistoryViewProps> = ({
  onNewBookingClick,
  onContinuePayment,
  onRebook,
  vehicles,
}) => {
  const isLoggedIn = useUserStore((st) => st.isLoggedIn);
  const [items, setItems] = useState<BookingReservation[]>([]);
  const [fetchedVehicles, setFetchedVehicles] = useState<Vehicle[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [historySummary, setHistorySummary] = useState<BookingHistorySummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<BookingSortOption>('newest');
  const [isLoading, setIsLoading] = useState(false);
  const loadRequestRef = useRef(0);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loadedAtMs, setLoadedAtMs] = useState(() => Date.now());

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingReservation | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [unpaidCancelTarget, setUnpaidCancelTarget] = useState<BookingReservation | null>(null);
  const [unpaidCancelBusy, setUnpaidCancelBusy] = useState(false);
  const [unpaidCancelError, setUnpaidCancelError] = useState<string | null>(null);

  const [qrTarget, setQrTarget] = useState<BookingReservation | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<BookingReservation | null>(null);
  const [detailTarget, setDetailTarget] = useState<BookingReservation | null>(null);

  const [vatPaymentId, setVatPaymentId] = useState<string | null>(null);
  const [isCheckingVatPayment, setIsCheckingVatPayment] = useState(false);

  const [vehicleImageMap, setVehicleImageMap] = useState<Record<string, string>>({});
  const [failedVehicleImages, setFailedVehicleImages] = useState<Record<string, boolean>>({});
  const requestedVehicleImageIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, debouncedSearch]);

  const loadData = useCallback(async () => {
    // A guest has no history: skip the call that would 401 and toast an error.
    if (!isLoggedIn) return;
    const requestId = ++loadRequestRef.current;
    setIsLoading(true);
    try {
      const fetchedAt = Date.now();
      if (typeof bookingService.getMyBookingSummary === 'function') {
        bookingService
          .getMyBookingSummary(debouncedSearch)
          .catch(() => null)
          .then((summary) => {
            if (loadRequestRef.current === requestId) {
              setHistorySummary(summary);
            }
          });
      } else {
        setHistorySummary(null);
      }

      const res = await bookingService.getMyBookings({
        search: debouncedSearch,
        status: statusFilter,
        page,
        pageSize,
      });

      if (loadRequestRef.current !== requestId) return;

      let nextItems = res.items;
      let nextTotalCount = res.totalCount;
      let nextTotalPages = res.totalPages;

      if (statusFilter !== 'all') {
        const normalizedFilter = statusFilter === 'cancelled' ? 'canceled' : statusFilter;
        const filtered = res.items.filter((item) => {
          const st = getEffectiveBookingStatus(item, fetchedAt);
          return (st === 'cancelled' ? 'canceled' : st) === normalizedFilter;
        });
        if (filtered.length !== res.items.length) {
          nextItems = filtered;
          nextTotalCount = filtered.length;
          nextTotalPages = Math.max(1, Math.ceil(nextTotalCount / pageSize));
        }
      }

      setItems(nextItems);
      setTotalCount(nextTotalCount);
      setTotalPages(Math.max(1, nextTotalPages || 1));
      setLoadedAtMs(fetchedAt);
      setNowMs(fetchedAt);
    } catch {
      if (loadRequestRef.current === requestId) {
        toast.error('Không thể tải lịch sử đặt chỗ.');
      }
    } finally {
      if (loadRequestRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [isLoggedIn, debouncedSearch, statusFilter, page, pageSize]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isLoggedIn || vehicles !== undefined) return;
    let cancelled = false;
    vehicleService
      .getMyVehicles()
      .then((res) => {
        if (!cancelled && res.success) {
          setFetchedVehicles(res.vehicles || []);
        }
      })
      .catch(() => {
        // Vehicle enrichment is optional in history view; ignore standalone load errors.
      });
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, vehicles]);

  useEffect(() => {
    if (typeof vehicleService.getVehicleImageBlobUrl !== 'function') return;
    let active = true;
    const source = vehicles ?? fetchedVehicles;
    for (const v of source) {
      const hasInlineImage =
        typeof v.imageUrl === 'string' &&
        (v.imageUrl.startsWith('data:') || v.imageUrl.startsWith('blob:'));
      if (
        v.id &&
        (v.hasImage || Boolean(v.imageUrl)) &&
        !hasInlineImage &&
        !requestedVehicleImageIdsRef.current.has(v.id)
      ) {
        requestedVehicleImageIdsRef.current.add(v.id);
        vehicleService
          .getVehicleImageBlobUrl(v.id)
          .then((url) => {
            if (active && url) {
              setVehicleImageMap((prev) => (prev[v.id] === url ? prev : { ...prev, [v.id]: url }));
            }
          })
          .catch(() => {
            // Optional thumbnail enrichment; fall back cleanly to vehicle icon.
          });
      }
    }
    return () => {
      active = false;
    };
  }, [vehicles, fetchedVehicles]);

  const { vehiclesById, vehiclesByPlate } = useMemo(() => {
    const source = vehicles ?? fetchedVehicles;
    const byId = new Map<string, Vehicle>();
    const byPlate = new Map<string, Vehicle>();
    for (const v of source) {
      if (v.id) byId.set(v.id, v);
      const key = normalizePlateKey(v.licensePlate);
      if (key) byPlate.set(key, v);
    }
    return { vehiclesById: byId, vehiclesByPlate: byPlate };
  }, [vehicles, fetchedVehicles]);

  const hasPendingPayment = useMemo(
    () => items.some((b) => getEffectiveBookingStatus(b, nowMs) === 'pending_payment'),
    [items, nowMs]
  );

  const hasTimeSensitiveBooking = useMemo(
    () =>
      items.some((b) => {
        const st = getEffectiveBookingStatus(b, nowMs);
        return st === 'confirmed' || st === 'active';
      }),
    [items, nowMs]
  );

  useEffect(() => {
    if (!hasPendingPayment && !hasTimeSensitiveBooking) return;
    // 1s live countdown lives inside BookingPaymentCountdown; parent only refreshes lifecycle statuses every 30s.
    const intervalId = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [hasPendingPayment, hasTimeSensitiveBooking]);

  const tabCounts = useMemo<Record<BookingStatus | 'all', number | null>>(() => {
    if (historySummary) {
      return {
        all: historySummary.total,
        pending_payment: historySummary.pendingPayment,
        confirmed: historySummary.confirmed,
        active: historySummary.active,
        expired: historySummary.expired,
        canceled: historySummary.cancelled,
        cancelled: historySummary.cancelled,
      };
    }
    const counts: Record<BookingStatus | 'all', number | null> = {
      all: statusFilter === 'all' ? totalCount : null,
      pending_payment: null,
      confirmed: null,
      active: null,
      expired: null,
      canceled: null,
      cancelled: null,
    };
    if (statusFilter === 'all') {
      counts.pending_payment = 0;
      counts.confirmed = 0;
      counts.active = 0;
      counts.expired = 0;
      counts.canceled = 0;
      counts.cancelled = 0;
      for (const item of items) {
        const st = getEffectiveBookingStatus(item, nowMs);
        const key = st === 'cancelled' ? 'canceled' : st;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    } else {
      const normalized = statusFilter === 'cancelled' ? 'canceled' : statusFilter;
      counts[normalized] = totalCount;
    }
    return counts;
  }, [historySummary, items, nowMs, statusFilter, totalCount]);

  const displayedItems = useMemo(() => {
    if (sortBy === 'newest') return items;
    const copy = [...items];
    copy.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return getBookingCreatedMs(a) - getBookingCreatedMs(b);
        case 'start_asc':
          return getBookingStartMs(a) - getBookingStartMs(b);
        case 'start_desc':
          return getBookingStartMs(b) - getBookingStartMs(a);
        case 'fee_desc':
          return b.totalFee - a.totalFee;
        case 'fee_asc':
          return a.totalFee - b.totalFee;
        default:
          return 0;
      }
    });
    return copy;
  }, [items, sortBy]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCode(code);
      toast.success(`Đã sao chép mã ${code}`);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      toast.info(`Mã đặt chỗ: ${code}`);
    }
  };

  const handleConfirmCancelUnpaid = async () => {
    const booking = unpaidCancelTarget;
    if (!booking || unpaidCancelBusy) return;
    setUnpaidCancelBusy(true);
    setUnpaidCancelError(null);
    try {
      const cancelled = await bookingService.cancelBooking(booking.id);
      if (usePendingBookingStore.getState().pendingBooking?.id === booking.id) {
        usePendingBookingStore.getState().clearPendingBooking();
      }
      if ((cancelled?.refundAmount ?? 0) > 0) {
        const amountText = cancelled.refundAmount!.toLocaleString('vi-VN');
        toast.success(`Đã hủy đặt chỗ ${booking.bookingCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`);
        useWalletStore.getState().fetchWallet?.({ force: true }).catch(() => {});
        useWalletStore.getState().fetchTransactions?.().catch(() => {});
      } else {
        toast.success(`Đã hủy đặt chỗ ${booking.bookingCode}`);
      }
      setUnpaidCancelTarget(null);
      loadData();
    } catch (err: any) {
      const msg = err?.message || 'Không thể hủy đặt chỗ.';
      setUnpaidCancelError(msg);
    } finally {
      setUnpaidCancelBusy(false);
    }
  };

  // Paid booking: refund is 100% more than 1 hour before start, else 0% (cancel still succeeds).
  const handleCancelPaid = async () => {
    if (!cancelTarget) return;
    const { refundPercent } = getCancelRefundRule(cancelTarget);
    setCancelBusy(true);
    setCancelError(null);
    try {
      const cancelled = await bookingService.cancelBooking(cancelTarget.id);
      const actualPercent = cancelled?.cancellationRefundPercent ?? refundPercent;
      const actualAmount = cancelled?.refundAmount;
      const amountText = (actualAmount ?? cancelTarget.totalFee).toLocaleString('vi-VN');

      let note: string;
      if (actualPercent === 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. Huỷ trong vòng 1 giờ trước giờ bắt đầu nên không được hoàn tiền.`;
      } else if ((actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`;
      } else {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. ${cancelTarget.totalFee.toLocaleString('vi-VN')} đ sẽ được hoàn vào ví SPACEIN trong vài giây.`;
      }

      toast.success(note);
      setCancelTarget(null);
      if (actualPercent > 0 || (actualAmount ?? 0) > 0) {
        useWalletStore.getState().fetchWallet?.({ force: true }).catch(() => {});
        useWalletStore.getState().fetchTransactions?.().catch(() => {});
      }
      loadData();
    } catch (err: any) {
      setCancelError(err?.message || 'Không thể hủy vé.');
      loadData();
    } finally {
      setCancelBusy(false);
    }
  };

  const handleTriggerRebook = (booking: BookingReservation) => {
    if (onRebook) {
      onRebook(booking);
      return;
    }
    toast.info(`Đã chuẩn bị thông tin đặt lại ô ${booking.slotCode} (${booking.lotName || 'Bãi đỗ xe'}).`);
  };

  const handleOpenVatInvoice = async (booking: BookingReservation) => {
    setIsCheckingVatPayment(true);
    try {
      const byOrderRef = await paymentService.getPaymentByReference(booking.id).catch(() => null);
      if (byOrderRef?.data?.id) {
        setVatPaymentId(byOrderRef.data.id);
        return;
      }
      const byCode = await paymentService.getPaymentByReference(booking.bookingCode).catch(() => null);
      if (byCode?.data?.id) {
        setVatPaymentId(byCode.data.id);
        return;
      }
      toast.info('Đơn đặt chỗ này thanh toán trực tiếp hoặc chưa đồng bộ mã giao dịch để xuất VAT trực tuyến.');
    } catch {
      toast.info('Chưa tìm thấy giao dịch thanh toán điện tử gắn với đơn này để xuất VAT.');
    } finally {
      setIsCheckingVatPayment(false);
    }
  };

  const getStatusBadge = (item: BookingReservation) => {
    const effectiveStatus = getEffectiveBookingStatus(item, nowMs);
    const cfg = BOOKING_STATUS_CONFIG[effectiveStatus] || BOOKING_STATUS_CONFIG.pending_payment;
    const dotClass = STATUS_DOT_CLASS[effectiveStatus] || 'bg-[var(--text-dim)]';
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${cfg.badgeClass}`}>
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
        {cfg.label}
      </span>
    );
  };

  const renderActionButtons = (b: BookingReservation, effectiveStatus: BookingStatus) => {
    const baseBtnClass =
      'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap border';

    if (effectiveStatus === 'pending_payment') {
      return (
        <>
          <button
            type="button"
            onClick={() => onContinuePayment(b)}
            className={`${baseBtnClass} bg-amber-500/12 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30 font-bold`}
            title="Tiếp tục thanh toán"
          >
            <CreditCard className="size-3.5" />
            <span>Tiếp tục thanh toán</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setUnpaidCancelError(null);
              setUnpaidCancelTarget(b);
            }}
            className={`${baseBtnClass} bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/25`}
            aria-label={`Hủy đặt chỗ ${b.bookingCode}`}
            title="Hủy đặt chỗ"
          >
            <XCircle className="size-3.5" />
            <span>Huỷ</span>
          </button>
        </>
      );
    }

    if (effectiveStatus === 'confirmed') {
      const canCancel = isPaidBookingCancellable(b, nowMs);
      return (
        <>
          <button
            type="button"
            onClick={() => setInvoiceTarget(b)}
            className={`${baseBtnClass} bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]`}
            aria-label={`Xem hoá đơn ${b.bookingCode}`}
            title="Xem hoá đơn / biên lai"
          >
            <Receipt className="size-3.5" />
            <span>Hoá đơn</span>
          </button>
          {canCancel ? (
            <button
              type="button"
              onClick={() => {
                setCancelError(null);
                setCancelTarget(b);
              }}
              className={`${baseBtnClass} bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30 font-bold focus-visible:outline-2 focus-visible:outline-[var(--primary)]`}
              aria-label={`Huỷ vé ${b.bookingCode}`}
            >
              <XCircle className="size-3.5" />
              <span>Huỷ vé</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setQrTarget(b)}
              className={`${baseBtnClass} bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-bold`}
              aria-label={`Xem mã QR ${b.bookingCode}`}
              title="Xem mã QR vé gửi xe"
            >
              <QrCode className="size-3.5" />
              <span>Mã QR</span>
            </button>
          )}
        </>
      );
    }

    if (effectiveStatus === 'active') {
      return (
        <>
          <button
            type="button"
            onClick={() => setQrTarget(b)}
            className={`${baseBtnClass} bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/25`}
            aria-label={`Xem mã QR ${b.bookingCode}`}
            title="Xem mã QR vé gửi xe"
          >
            <QrCode className="size-3.5" />
            <span>Mã QR</span>
          </button>
          <button
            type="button"
            onClick={() => setInvoiceTarget(b)}
            className={`${baseBtnClass} bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]`}
            aria-label={`Xem hoá đơn ${b.bookingCode}`}
            title="Xem hoá đơn / biên lai"
          >
            <Receipt className="size-3.5" />
            <span>Hoá đơn</span>
          </button>
        </>
      );
    }

    if (effectiveStatus === 'expired') {
      return (
        <>
          {b.paymentStatus === 'paid' && (
            <button
              type="button"
              onClick={() => setInvoiceTarget(b)}
              className={`${baseBtnClass} bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]`}
              aria-label={`Xem hoá đơn ${b.bookingCode}`}
              title="Xem hoá đơn / biên lai"
            >
              <Receipt className="size-3.5" />
              <span>Hoá đơn</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleTriggerRebook(b)}
            className={`${baseBtnClass} bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] border-[var(--primary)]/25`}
            aria-label={`Đặt lại ${b.bookingCode}`}
            title="Đặt lại vị trí này"
          >
            <RotateCcw className="size-3.5" />
            <span>Đặt lại</span>
          </button>
        </>
      );
    }

    // canceled / cancelled
    return (
      <button
        type="button"
        onClick={() => handleTriggerRebook(b)}
        className={`${baseBtnClass} bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] border-[var(--primary)]/25`}
        aria-label={`Đặt lại ${b.bookingCode}`}
        title="Đặt lại vị trí này"
      >
        <RotateCcw className="size-3.5" />
        <span>Đặt lại</span>
      </button>
    );
  };

  const startItem = totalCount > 0 ? (page - 1) * pageSize + 1 : 0;
  const endItem = Math.min(page * pageSize, totalCount);

  if (!isLoggedIn) {
    return (
      <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-center space-y-3">
        <p className="text-sm text-[var(--text-muted)]">Đăng nhập để xem lịch sử đặt chỗ của bạn.</p>
        <Link
          to="/login"
          className="inline-block px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <div className="@container/booking-history min-w-0 space-y-4">
      {/* Top Horizontal Search & Sort Toolbar */}
      <div
        role="region"
        aria-label="Tìm kiếm và sắp xếp đặt chỗ"
        className="p-3 sm:p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-2.5"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã đặt chỗ, ô đỗ, biển số xe..."
            className="w-full h-10 pl-10 pr-9 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] transition-colors placeholder:text-[var(--text-muted)]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDebouncedSearch('');
                setPage(1);
              }}
              aria-label="Xoá từ khoá tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 size-6 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center flex-1 md:flex-initial">
            <ArrowUpDown className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--text-muted)] pointer-events-none" />
            <select
              id="booking-history-sort"
              aria-label="Sắp xếp lịch sử đặt chỗ"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as BookingSortOption)}
              className="w-full md:w-56 h-10 appearance-none pl-8 pr-8 py-2 leading-tight rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] outline-none focus:outline-none focus:border-[var(--primary)] transition-colors cursor-pointer"
            >
              <option value="newest">Mới nhất (mặc định)</option>
              <option value="oldest">Cũ nhất</option>
              <option value="start_asc">Giờ bắt đầu sớm nhất</option>
              <option value="start_desc">Giờ bắt đầu muộn nhất</option>
              <option value="fee_desc">Phí cao đến thấp</option>
              <option value="fee_asc">Phí thấp đến cao</option>
            </select>
            <ChevronDown
              className="absolute right-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--text-muted)] pointer-events-none"
              aria-hidden="true"
            />
          </div>

          {(statusFilter !== 'all' || searchTerm.trim() !== '' || sortBy !== 'newest') && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSearchTerm('');
                setDebouncedSearch('');
                setSortBy('newest');
                setPage(1);
              }}
              aria-label="Đặt lại bộ lọc"
              title="Đặt lại bộ lọc"
              className="h-10 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="size-3.5" />
              <span className="hidden sm:inline">Đặt lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadData()}
            className="h-10 w-10 flex items-center justify-center rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] shrink-0"
            title="Tải lại"
            aria-label="Tải lại lịch sử đặt chỗ"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Shopee-style Horizontal Status Tabs */}
      <nav
        aria-label="Trạng thái đặt chỗ"
        className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs overflow-x-auto scrollbar-none"
      >
        <div className="flex items-stretch min-w-max sm:min-w-0">
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const isSelected =
              statusFilter === opt.val ||
              (opt.val === 'canceled' && statusFilter === 'cancelled');
            const tabCount = tabCounts[opt.val];
            return (
              <button
                key={opt.val}
                type="button"
                aria-label={opt.label}
                aria-pressed={isSelected}
                onClick={() => {
                  setStatusFilter(opt.val);
                  setPage(1);
                }}
                className={`relative sm:flex-1 px-4 py-3 text-xs sm:text-[13px] whitespace-nowrap inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-[var(--bg-surface-2)] ${
                  isSelected
                    ? 'border-[var(--primary)] text-[var(--primary)] font-bold bg-[var(--primary)]/[0.04]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]/50 font-semibold'
                }`}
              >
                <span>{opt.label}</span>
                {tabCount !== null && (
                  <span
                    aria-hidden="true"
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums leading-none ${
                      isSelected
                        ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)]'
                    }`}
                  >
                    {tabCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Bookings List */}
      <section aria-label="Danh sách lịch sử đặt chỗ" className="min-w-0 space-y-4">
        {displayedItems.length === 0 ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-12 text-center space-y-3 shadow-xs">
            <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)]">
              <Calendar className="size-6" />
            </div>
            <h4 className="text-base font-bold">Chưa có lượt đặt chỗ nào</h4>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
              {statusFilter !== 'all' || debouncedSearch
                ? 'Không tìm thấy kết quả phù hợp với bộ lọc hiện tại.'
                : 'Bạn chưa có yêu cầu đặt chỗ đỗ xe nào trên hệ thống.'}
            </p>
            {onNewBookingClick && (
              <button
                type="button"
                onClick={onNewBookingClick}
                className="mt-2 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                Đặt chỗ ngay
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {displayedItems.map((b) => {
              const effectiveStatus = getEffectiveBookingStatus(b, nowMs);
              const { refundPercent } = getCancelRefundRule(b, nowMs);
              const canCancelPaid = isPaidBookingCancellable(b, nowMs);
              const matchedVehicle =
                (b.vehicleId ? vehiclesById.get(b.vehicleId) : undefined) ||
                vehiclesByPlate.get(normalizePlateKey(b.licensePlate));
              const resolvedVehicleModel =
                b.vehicleModel ||
                (matchedVehicle
                  ? `${matchedVehicle.brand || ''} ${matchedVehicle.model || ''}`.trim() || matchedVehicle.nickname
                  : undefined);
              const inlineVehicleImageUrl =
                typeof matchedVehicle?.imageUrl === 'string' &&
                (matchedVehicle.imageUrl.startsWith('data:') ||
                  matchedVehicle.imageUrl.startsWith('blob:'))
                  ? matchedVehicle.imageUrl
                  : undefined;
              const rawVehicleImageUrl =
                (matchedVehicle?.id ? vehicleImageMap[matchedVehicle.id] : undefined) ||
                inlineVehicleImageUrl;
              const hasValidVehicleImage = Boolean(
                rawVehicleImageUrl && !failedVehicleImages[b.id]
              );
              const isEvSlot = b.slotType === 'ev' || isEvSlotCode(b.slotCode);
              const isHybridVehicle = Boolean(
                b.vehicleEngineType === 'hybrid' ||
                matchedVehicle?.type === 'hybrid'
              );
              const isEvVehicle = Boolean(
                !isHybridVehicle && (
                  b.isEvVehicle ||
                  matchedVehicle?.type === 'ev' ||
                  matchedVehicle?.model?.toLowerCase().includes('vf') ||
                  resolvedVehicleModel?.toLowerCase().includes('vf') ||
                  resolvedVehicleModel?.toLowerCase().includes('vinfast') ||
                  resolvedVehicleModel?.toLowerCase().includes('ev')
                )
              );
              const paidCancelOutcome =
                effectiveStatus === 'canceled' ? getPaidCancellationRefundOutcome(b) : null;
              const rawStartDate = b.startDate || (b as any).date;
              const rawEndDate = b.endDate || rawStartDate;
              const isMonthly = b.bookingType === 'monthly' || (b.durationHours ?? 0) >= 720;
              const startDayLabel = formatBookingDayLabel(rawStartDate);
              const endDayLabel = formatBookingDayLabel(rawEndDate);
              const durationLabel = formatBookingDurationLabel(b, isMonthly);
              const accentBarClass = STATUS_ACCENT_BAR_CLASS[effectiveStatus] || 'bg-[var(--text-dim)]';
              const hasPolicyHint =
                (canCancelPaid && refundPercent === 100) ||
                effectiveStatus === 'pending_payment' ||
                effectiveStatus === 'active';

              return (
                <article
                  key={b.id}
                  className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] hover:border-[var(--primary)]/40 hover:shadow-md transition-all shadow-xs overflow-hidden flex flex-col"
                >
                  {/* Top Status Accent Bar */}
                  <div className={`h-1 w-full ${accentBarClass}`} />

                  {/* Card Header: Lot Name & Status */}
                  <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-main)] flex items-center justify-between gap-2.5">
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <Building2 className="size-4 text-[var(--primary)] shrink-0" />
                      <h4 className="text-sm sm:text-base font-bold text-[var(--text-main)] truncate">
                        {b.lotName || 'Bãi đỗ xe'}
                      </h4>
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                          isMonthly
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                            : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                        }`}
                      >
                        {isMonthly ? 'Vé tháng' : 'Theo giờ'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                      {getStatusBadge(b)}
                      {effectiveStatus === 'pending_payment' && (
                        <BookingPaymentCountdown booking={b} loadedAtMs={loadedAtMs} />
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="px-4 sm:px-5 py-3.5 flex-1 space-y-3">
                    {/* Top Summary Row: Slot Details & Total Fee */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-xs text-[var(--text-muted)] flex items-center flex-wrap gap-1.5 min-w-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--primary)]/10 text-[var(--primary)] font-bold">
                          <MapPin className="size-3" />
                          {b.slotCode}
                        </span>
                        {b.floorName && (
                          <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[11px] font-medium">
                            {b.floorName}
                          </span>
                        )}
                        {isEvSlot && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/20">
                            <Zap className="size-2.5" />
                            Ô sạc EV
                          </span>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base sm:text-lg font-extrabold text-[var(--text-main)] tabular-nums leading-tight">
                          {b.totalFee.toLocaleString('vi-VN')} đ
                        </div>
                        {(b.peakSurcharge ?? 0) > 0 && (
                          <div className="text-[11px] font-normal text-[var(--text-muted)] mt-0.5">
                            Đã gồm phụ thu giờ cao điểm {(b.peakSurcharge ?? 0).toLocaleString('vi-VN')} ₫
                          </div>
                        )}
                        <div className="text-[11px] mt-0.5 font-medium">
                          {paidCancelOutcome === 'refunded' ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Đã hủy đơn (đã hoàn tiền)
                            </span>
                          ) : paidCancelOutcome === 'no_refund' ? (
                            <span>
                              <span className="text-emerald-600 dark:text-emerald-400">Đã hủy đơn </span>
                              <span className="text-rose-600 dark:text-rose-400">(không hoàn tiền)</span>
                            </span>
                          ) : b.paymentStatus === 'paid' ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Đã thanh toán</span>
                          ) : b.paymentStatus === 'refunded' ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Đã hoàn tiền</span>
                          ) : effectiveStatus === 'canceled' ? (
                            <span className="text-[var(--text-muted)]">Chưa thanh toán</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Chờ thanh toán</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Schedule (3-Column Timeline from BookingPage) & Vehicle Thumbnail Box */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] text-[var(--text-muted)] block">Nhận chỗ</span>
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
                            {startDayLabel}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] block tabular-nums">
                            Từ {b.startTime || '--:--'}
                          </span>
                        </div>
                        <div className="flex flex-col items-center justify-center shrink-0 px-1">
                          <span className="text-[10px] text-[var(--text-muted)] font-medium whitespace-nowrap tabular-nums">
                            {durationLabel}
                          </span>
                          <ArrowRight className="size-3.5 text-[var(--text-main)] mt-0.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 text-right">
                          <span className="text-[10px] text-[var(--text-muted)] block">Rời bãi</span>
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
                            {endDayLabel}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] block tabular-nums">
                            Trước {b.endTime || '--:--'}
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-[var(--border-main)] bg-[var(--bg-surface)] shrink-0 flex items-center justify-center">
                          {hasValidVehicleImage ? (
                            <img
                              src={rawVehicleImageUrl!}
                              alt={
                                resolvedVehicleModel
                                  ? `${resolvedVehicleModel} (${b.licensePlate})`
                                  : `Ảnh xe ${b.licensePlate}`
                              }
                              onError={() =>
                                setFailedVehicleImages((prev) => ({ ...prev, [b.id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Car className="size-5 text-[var(--text-muted)]" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Phương tiện
                            </span>
                            {isHybridVehicle ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/25 shrink-0">
                                <Leaf className="size-2.5" />
                                Hybrid
                              </span>
                            ) : isEvVehicle ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25 shrink-0">
                                <Zap className="size-2.5" />
                                Xe điện EV
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-page)] border border-[var(--border-main)] font-sans tabular-nums font-bold text-xs text-[var(--text-main)] shrink-0">
                              {b.licensePlate}
                            </span>
                            {resolvedVehicleModel && (
                              <span className="text-xs text-[var(--text-muted)] truncate">
                                {resolvedVehicleModel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Bottom-Left Small Booking Code + Policy Hint & Bottom-Right Actions */}
                  <div className="px-4 sm:px-5 py-2.5 bg-[var(--bg-surface-2)]/40 border-t border-[var(--border-main)] flex items-center justify-between gap-2.5 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap min-w-0 text-[11px]">
                      <div className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        <span>Mã:</span>
                        <span className="font-sans tabular-nums font-semibold text-[11px] text-[var(--text-main)]">
                          {b.bookingCode}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyCode(b.bookingCode);
                          }}
                          className="size-6 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                          title={`Sao chép mã ${b.bookingCode}`}
                          aria-label={`Sao chép mã ${b.bookingCode}`}
                        >
                          {copiedCode === b.bookingCode ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                        </button>
                      </div>

                      {hasPolicyHint && (
                        <>
                          <span className="text-[var(--border-strong)] hidden sm:inline" aria-hidden="true">
                            ·
                          </span>
                          <div className="font-medium">
                            {canCancelPaid && refundPercent === 100 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Hoàn 100% nếu huỷ sớm trước 1h
                              </span>
                            ) : effectiveStatus === 'pending_payment' ? (
                              <span className="text-amber-600 dark:text-amber-400">
                                Tự động huỷ nếu quá hạn thanh toán
                              </span>
                            ) : effectiveStatus === 'active' ? (
                              <span className="text-blue-600 dark:text-blue-400">
                                Sử dụng mã QR hoặc biển số khi ra bãi
                              </span>
                            ) : null}
                          </div>
                        </>
                      )}
                    </div>

                    <div
                      className="inline-flex items-center justify-end flex-wrap gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setDetailTarget(b)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap border bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]"
                        aria-label={`Xem chi tiết ${b.bookingCode}`}
                        title="Xem chi tiết đơn đặt chỗ"
                      >
                        <Eye className="size-3.5" />
                        <span>Chi tiết</span>
                      </button>
                      {renderActionButtons(b, effectiveStatus)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Standard Pagination Bar */}
        {totalCount > 0 && (
          <div className="px-4 py-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)] shadow-xs">
            <div>
              Hiển thị <strong className="text-[var(--text-main)]">{startItem}–{endItem}</strong> trên tổng số{' '}
              <strong className="text-[var(--text-main)]">{totalCount}</strong> lượt đặt chỗ
            </div>

            <div className="flex items-center gap-1.5" role="navigation" aria-label="Phân trang lịch sử">
              <button
                type="button"
                onClick={() => setPage(1)}
                disabled={page <= 1}
                className="min-w-9 h-9 px-2 inline-flex items-center justify-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                title="Trang đầu"
                aria-label="Trang đầu"
              >
                <ChevronsLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="min-h-9 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                title="Trang trước"
              >
                <ChevronLeft className="size-3.5" />
                <span className="hidden sm:inline">Trước</span>
              </button>

              <div className="flex items-center gap-1">
                {getVisiblePages(page, totalPages).map((entry, idx) => {
                  if (entry === 'ellipsis') {
                    return (
                      <span
                        key={`ellipsis-${idx}`}
                        className="min-w-8 h-9 px-1.5 inline-flex items-center justify-center text-xs font-semibold text-[var(--text-muted)] select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    );
                  }
                  const isActive = entry === page;
                  return (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => setPage(entry)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-w-9 h-9 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                        isActive
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                          : 'border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      {entry}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="min-h-9 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                title="Trang sau"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage(totalPages)}
                disabled={page >= totalPages}
                className="min-w-9 h-9 px-2 inline-flex items-center justify-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                title="Trang cuối"
                aria-label="Trang cuối"
              >
                <ChevronsRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Unpaid Cancellation Dialog */}
      {unpaidCancelTarget && (
        <BookingCancelDialog
          title={`Huỷ đặt chỗ ${unpaidCancelTarget.bookingCode}`}
          confirmLabel="Xác nhận huỷ đặt chỗ"
          busy={unpaidCancelBusy}
          error={unpaidCancelError}
          noticeBody={
            <p>
              Phiên đặt chỗ <strong className="text-[var(--text-main)]">{unpaidCancelTarget.bookingCode}</strong> tại ô{' '}
              <strong className="text-[var(--text-main)]">{unpaidCancelTarget.slotCode}</strong> chưa thanh toán và sẽ bị huỷ ngay lập tức.
            </p>
          }
          onConfirm={handleConfirmCancelUnpaid}
          onClose={() => setUnpaidCancelTarget(null)}
        />
      )}

      {/* Paid Cancellation Dialog */}
      {cancelTarget && (() => {
        const isFullRefund = getCancelRefundRule(cancelTarget).refundPercent === 100;
        return (
          <BookingCancelDialog
            title={`Huỷ vé ${cancelTarget.bookingCode}`}
            confirmLabel="Xác nhận huỷ vé"
            busy={cancelBusy}
            error={cancelError}
            noticeBody={
              isFullRefund ? (
                <p>
                  Phiên đặt chỗ <strong className="text-[var(--text-main)]">{cancelTarget.bookingCode}</strong> huỷ trước giờ bắt đầu hơn 1 giờ nên bạn được{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">hoàn 100% vào ví SPACEIN</strong> ({cancelTarget.totalFee.toLocaleString('vi-VN')} đ).
                </p>
              ) : (
                <p>
                  Phiên đặt chỗ <strong className="text-[var(--text-main)]">{cancelTarget.bookingCode}</strong>{' '}
                  <strong className="text-rose-600 dark:text-rose-400">không được hoàn tiền (0%)</strong> nếu huỷ trong vòng 1 giờ trước giờ bắt đầu.
                </p>
              )
            }
            onConfirm={handleCancelPaid}
            onClose={() => setCancelTarget(null)}
          />
        );
      })()}

      {/* QR Check-in Ticket Modal (Active bookings only) */}
      {qrTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setQrTarget(null)}
        >
          <AccessibleDialog
            label={`Vé QR check-in ${qrTarget.bookingCode}`}
            onClose={() => setQrTarget(null)}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <QrCode className="size-5 text-[var(--primary)]" />
                <h3 className="text-sm font-bold text-[var(--text-main)]">
                  Vé QR Check-in ({qrTarget.bookingCode})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrTarget(null)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                aria-label="Đóng"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-center">
              <div className="mx-auto w-fit p-3 rounded-2xl bg-white border border-[var(--border-main)] shadow-sm">
                <QrCodeSvg value={qrTarget.bookingCode} />
              </div>

              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                  <span className="font-sans tabular-nums font-extrabold text-sm tracking-wider text-[var(--text-main)]">
                    {qrTarget.bookingCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(qrTarget.bookingCode)}
                    className="min-h-8 min-w-8 flex items-center justify-center rounded-md text-[var(--primary)] hover:opacity-80 cursor-pointer"
                    title="Sao chép mã vé"
                    aria-label="Sao chép mã vé"
                  >
                    {copiedCode === qrTarget.bookingCode ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Quét mã này tại cổng barrier hoặc đọc biển số tự động để vào/ra bãi.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-left text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Bãi đỗ xe</span>
                  <span className="font-semibold text-[var(--text-main)]">{qrTarget.lotName || 'Bãi đỗ xe'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Vị trí / Tầng</span>
                  <span className="font-bold text-[var(--primary)]">
                    {qrTarget.slotCode} {qrTarget.floorName ? `• ${qrTarget.floorName}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Biển số xe</span>
                  <span className="font-sans tabular-nums font-bold text-[var(--text-main)]">{qrTarget.licensePlate}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Khung giờ</span>
                  <span className="font-medium text-[var(--text-main)]">
                    {qrTarget.endDate && qrTarget.endDate !== qrTarget.startDate
                      ? `${formatToDdMmYy(qrTarget.startDate)} – ${formatToDdMmYy(qrTarget.endDate)}`
                      : formatToDdMmYy(qrTarget.startDate)}{' '}
                    • {qrTarget.startTime} – {qrTarget.endTime}
                  </span>
                </div>
              </div>
            </div>
          </AccessibleDialog>
        </div>
      )}

      {/* E-Receipt & Invoice Modal */}
      {invoiceTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setInvoiceTarget(null)}
        >
          <AccessibleDialog
            label={`Hoá đơn đặt chỗ ${invoiceTarget.bookingCode}`}
            onClose={() => setInvoiceTarget(null)}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)] shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="size-5 text-[var(--primary)]" />
                <h3 className="text-sm font-bold text-[var(--text-main)]">
                  Hoá đơn / Biên lai ({invoiceTarget.bookingCode})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceTarget(null)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                aria-label="Đóng"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div className="text-center pb-4 border-b border-dashed border-[var(--border-main)]">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-semibold text-xs tracking-wider uppercase">
                  <ShieldCheck className="size-4" />
                  <span>SPACEIN SMART PARKING</span>
                </div>
                <div className="mt-3 text-xs text-[var(--text-muted)]">Tổng số tiền đã thanh toán</div>
                <div className="text-2xl font-extrabold text-[var(--text-main)] tabular-nums mt-0.5">
                  {invoiceTarget.totalFee.toLocaleString('vi-VN')} ₫
                </div>
                <div className="mt-2 flex justify-center">{getStatusBadge(invoiceTarget)}</div>
              </div>

              <div className="space-y-2.5 p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Mã đơn đặt chỗ</span>
                  <span className="font-sans tabular-nums font-bold text-[var(--text-main)]">{invoiceTarget.bookingCode}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Bãi đỗ xe</span>
                  <span className="font-semibold text-[var(--text-main)] text-right">
                    {invoiceTarget.lotName || 'Bãi đỗ xe'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Vị trí đỗ</span>
                  <span className="font-semibold text-[var(--text-main)]">
                    {invoiceTarget.slotCode} {invoiceTarget.floorName ? `(${invoiceTarget.floorName})` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Biển số xe</span>
                  <span className="font-sans tabular-nums font-bold text-[var(--text-main)]">{invoiceTarget.licensePlate}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Thời gian</span>
                  <span className="font-medium text-[var(--text-main)] text-right">
                    {invoiceTarget.endDate && invoiceTarget.endDate !== invoiceTarget.startDate
                      ? `${formatToDdMmYy(invoiceTarget.startDate)} – ${formatToDdMmYy(invoiceTarget.endDate)}`
                      : formatToDdMmYy(invoiceTarget.startDate)}{' '}
                    • {invoiceTarget.startTime} – {invoiceTarget.endTime}
                  </span>
                </div>
                <div className="pt-2 border-t border-[var(--border-main)] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Chi tiết các khoản phí
                  </div>
                  <BookingFeeBreakdown booking={invoiceTarget} />
                </div>

                <div className="flex justify-between gap-3 pt-2.5 border-t border-[var(--border-main)]">
                  <span className="font-semibold text-[var(--text-main)]">Tổng cộng đã thanh toán</span>
                  <span className="font-bold text-[var(--primary)] tabular-nums">
                    {invoiceTarget.totalFee.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const rangeText = `${
                      invoiceTarget.endDate && invoiceTarget.endDate !== invoiceTarget.startDate
                        ? `${formatToDdMmYy(invoiceTarget.startDate)} – ${formatToDdMmYy(invoiceTarget.endDate)}`
                        : formatToDdMmYy(invoiceTarget.startDate)
                    } • ${invoiceTarget.startTime} – ${invoiceTarget.endTime}`;
                    const printWindow = typeof window.open === 'function' ? window.open('', '_blank') : null;
                    if (printWindow) {
                      printWindow.document.write(buildBookingReceiptPrintHtml(invoiceTarget, rangeText));
                      printWindow.document.close();
                      printWindow.focus();
                      setTimeout(() => {
                        printWindow.print();
                      }, 250);
                    } else {
                      window.print();
                    }
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="size-4" />
                  <span>In biên lai</span>
                </button>
                <button
                  type="button"
                  disabled={isCheckingVatPayment}
                  onClick={() => handleOpenVatInvoice(invoiceTarget)}
                  className="px-3 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Building2 className="size-4" />
                  <span>{isCheckingVatPayment ? 'Đang kiểm tra...' : 'Hoá đơn VAT'}</span>
                </button>
              </div>
            </div>
          </AccessibleDialog>
        </div>
      )}

      {/* Optional VAT Invoice Modal when payment record exists */}
      {vatPaymentId && (
        <VatInvoiceModal
          paymentId={vatPaymentId}
          isOpen={Boolean(vatPaymentId)}
          onClose={() => setVatPaymentId(null)}
        />
      )}

      {/* Booking Detail Modal */}
      <BookingDetailModal
        isOpen={Boolean(detailTarget)}
        booking={detailTarget}
        vehicleModel={
          detailTarget
            ? detailTarget.vehicleModel ||
              (() => {
                const mv = vehiclesByPlate.get(normalizePlateKey(detailTarget.licensePlate));
                return mv ? `${mv.brand || ''} ${mv.model || ''}`.trim() || mv.nickname : undefined;
              })()
            : undefined
        }
        onClose={() => setDetailTarget(null)}
        onShowQr={(b) => setQrTarget(b)}
        onShowInvoice={(b) => setInvoiceTarget(b)}
        onContinuePayment={onContinuePayment}
        onRebook={handleTriggerRebook}
      />
    </div>
  );
};

export default BookingHistoryView;
