import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  RefreshCw,
  Calendar,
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
  ArrowUpDown,
  BarChart3,
  SlidersHorizontal,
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
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { VatInvoiceModal } from '@/components/payment/VatInvoiceModal';
import { BookingDetailModal } from './BookingDetailModal';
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

const STATUS_ACCENT_BAR_CLASS: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-500',
  confirmed: 'bg-emerald-500',
  active: 'bg-blue-500',
  canceled: 'bg-rose-500',
  cancelled: 'bg-rose-500',
  expired: 'bg-slate-400',
};

const STATUS_FILTER_OPTIONS: Array<{
  val: BookingStatus | 'all';
  label: string;
  activeClass: string;
}> = [
    { val: 'all', label: 'Tất cả', activeClass: 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs' },
    { val: 'pending_payment', label: 'Chờ thanh toán', activeClass: 'bg-amber-600 text-white shadow-xs' },
    { val: 'confirmed', label: 'Chờ gửi xe', activeClass: 'bg-emerald-600 text-white shadow-xs' },
    { val: 'active', label: 'Đang hoạt động', activeClass: 'bg-blue-600 text-white shadow-xs' },
    { val: 'expired', label: 'Hết hạn', activeClass: 'bg-slate-600 text-white shadow-xs' },
    { val: 'canceled', label: 'Đã hủy', activeClass: 'bg-rose-600 text-white shadow-xs' },
  ];

const STATUS_DOT_CLASS: Record<BookingStatus, string> = {
  pending_payment: 'bg-amber-500',
  confirmed: 'bg-emerald-500',
  active: 'bg-blue-500 animate-pulse',
  canceled: 'bg-rose-500',
  cancelled: 'bg-rose-500',
  expired: 'bg-slate-400',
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
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [unpaidCancelTarget, setUnpaidCancelTarget] = useState<BookingReservation | null>(null);
  const [unpaidCancelBusy, setUnpaidCancelBusy] = useState(false);
  const [unpaidCancelError, setUnpaidCancelError] = useState<string | null>(null);

  const [qrTarget, setQrTarget] = useState<BookingReservation | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<BookingReservation | null>(null);
  const [detailTarget, setDetailTarget] = useState<BookingReservation | null>(null);

  const [vatPaymentId, setVatPaymentId] = useState<string | null>(null);
  const [isCheckingVatPayment, setIsCheckingVatPayment] = useState(false);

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

  const vehiclesByPlate = useMemo(() => {
    const source = vehicles ?? fetchedVehicles;
    const map = new Map<string, Vehicle>();
    for (const v of source) {
      const key = normalizePlateKey(v.licensePlate);
      if (key) map.set(key, v);
    }
    return map;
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
    const intervalMs = hasPendingPayment ? 1000 : 15_000;
    const intervalId = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(intervalId);
  }, [hasPendingPayment, hasTimeSensitiveBooking]);

  const summaryStats = useMemo(() => {
    let pending = 0;
    let upcomingOrActive = 0;
    let expiredOrCanceled = 0;
    for (const item of items) {
      const st = getEffectiveBookingStatus(item, nowMs);
      if (st === 'pending_payment') pending++;
      else if (st === 'confirmed' || st === 'active') upcomingOrActive++;
      else if (st === 'expired' || st === 'canceled' || st === 'cancelled') expiredOrCanceled++;
    }
    return { pending, upcomingOrActive, expiredOrCanceled };
  }, [items, nowMs]);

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
        const msg =
          cancelled.refundChannel === 'CashCounter'
            ? `Đã hủy đặt chỗ ${booking.bookingCode}. Đã tạo yêu cầu hoàn tiền mặt ${amountText} đ tại quầy.`
            : `Đã hủy đặt chỗ ${booking.bookingCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`;
        toast.success(msg);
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
      toast.error(msg);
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
      const actualChannel = cancelled?.refundChannel;
      const amountText = (actualAmount ?? cancelTarget.totalFee).toLocaleString('vi-VN');

      let note: string;
      if (actualPercent === 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. Huỷ trong vòng 1 giờ trước giờ bắt đầu nên không được hoàn tiền.`;
      } else if (actualChannel === 'Wallet' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`;
      } else if (actualChannel === 'CashCounter' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. Đã tạo yêu cầu hoàn tiền mặt ${amountText} đ tại quầy.`;
      } else if (actualChannel === 'WalletAndCash' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. Đã hoàn ${amountText} đ vào ví và quầy thu ngân.`;
      } else {
        note = `Đã huỷ vé ${cancelTarget.bookingCode}. ${cancelTarget.totalFee.toLocaleString('vi-VN')} đ sẽ được hoàn vào ví trong vài giây (nếu bạn trả tiền mặt, nhận lại tại quầy).`;
      }

      setCancelNotice(note);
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
    const dotClass = STATUS_DOT_CLASS[effectiveStatus] || 'bg-slate-400';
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
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] xl:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left Column: Booking Histories */}
        <section aria-label="Danh sách lịch sử đặt chỗ" className="min-w-0 space-y-4 order-2 lg:order-1">
          {cancelNotice && (
            <div
              role="status"
              className="px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-2"
            >
              <span>{cancelNotice}</span>
              <button
                type="button"
                onClick={() => setCancelNotice(null)}
                className="p-0.5 rounded-md hover:bg-emerald-500/15 transition-colors shrink-0 cursor-pointer"
                aria-label="Đóng thông báo"
                title="Đóng thông báo"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {/* Bookings Boxed Cards List */}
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
            const remainingPaymentSeconds =
              effectiveStatus === 'pending_payment'
                ? getRemainingPaymentSeconds(b, nowMs, loadedAtMs)
                : null;
            const matchedVehicle = vehiclesByPlate.get(normalizePlateKey(b.licensePlate));
            const resolvedVehicleModel =
              b.vehicleModel ||
              (matchedVehicle
                ? `${matchedVehicle.brand || ''} ${matchedVehicle.model || ''}`.trim() || matchedVehicle.nickname
                : undefined);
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
            const startDateStr = formatToDdMmYy(b.startDate || (b as any).date);
            const endDateStr = formatToDdMmYy(b.endDate || b.startDate || (b as any).date);
            const isMonthly = b.bookingType === 'monthly' || (b.durationHours ?? 0) >= 720;
            const accentBarClass = STATUS_ACCENT_BAR_CLASS[effectiveStatus] || 'bg-slate-400';

            return (
              <article
                key={b.id}
                onClick={() => setDetailTarget(b)}
                className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] hover:border-[var(--primary)]/40 hover:shadow-md transition-all shadow-xs overflow-hidden flex flex-col cursor-pointer"
              >
                {/* Top Status Accent Bar */}
                <div className={`h-1 w-full ${accentBarClass}`} />

                {/* Card Header: Booking Code & Status */}
                <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-main)] flex items-center justify-between gap-2.5">
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="font-sans tabular-nums font-bold text-sm text-[var(--text-main)] tracking-tight">
                      {b.bookingCode}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyCode(b.bookingCode);
                      }}
                      className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                      title={`Sao chép mã ${b.bookingCode}`}
                      aria-label={`Sao chép mã ${b.bookingCode}`}
                    >
                      {copiedCode === b.bookingCode ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                    <span
                      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                        isMonthly
                          ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20'
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                      }`}
                    >
                      {isMonthly ? 'Vé tháng' : 'Theo giờ'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                    {getStatusBadge(b)}
                    {effectiveStatus === 'pending_payment' && (
                      remainingPaymentSeconds !== null && remainingPaymentSeconds > 0 ? (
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
                      )
                    )}
                  </div>
                </div>

                {/* Card Body: Responsive Grid */}
                <div className="px-4 sm:px-5 py-3.5 flex-1 grid grid-cols-[1fr_auto] sm:grid-cols-2 gap-2.5">
                  {/* Child 1: Lot & Slot Info */}
                  <div className="min-w-0 order-1 flex flex-col justify-center">
                    <h4 className="text-sm sm:text-base font-bold text-[var(--text-main)] truncate">
                      {b.lotName || 'Bãi đỗ xe'}
                    </h4>
                    <div className="text-xs text-[var(--text-muted)] flex items-center flex-wrap gap-1.5 mt-1">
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
                  </div>

                  {/* Child 2: Total Fee & Payment Status */}
                  <div className="text-right shrink-0 order-2 flex flex-col justify-center">
                    <div className="text-base sm:text-lg font-extrabold text-[var(--text-main)] tabular-nums">
                      {b.totalFee.toLocaleString('vi-VN')} đ
                    </div>
                    {(b.peakSurcharge ?? 0) > 0 && (
                      <div className="text-[11px] font-normal text-[var(--text-muted)]">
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

                  {/* Child 3: Schedule Sub-Box */}
                  <div className="order-3 col-span-2 sm:col-span-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] flex flex-col justify-center gap-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                        <Calendar className="size-3 shrink-0" />
                        <span>Thời gian đặt</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)] text-[10px] font-semibold text-[var(--text-muted)]">
                        {isMonthly ? '1 tháng' : `${b.durationHours ?? 0}h`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap font-medium text-[var(--text-main)]">
                      <span className="font-semibold">
                        {startDateStr === endDateStr ? startDateStr : `${startDateStr} – ${endDateStr}`}
                      </span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        <Clock className="size-3 shrink-0" />
                        {b.startTime} – {b.endTime}
                      </span>
                    </div>
                  </div>

                  {/* Child 4: Vehicle Sub-Box */}
                  <div className="order-4 col-span-2 sm:col-span-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] flex flex-col justify-center gap-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                        <Car className="size-3 shrink-0" />
                        <span>Phương tiện</span>
                      </span>
                      {isHybridVehicle ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/25">
                          <Leaf className="size-2.5" />
                          Hybrid
                        </span>
                      ) : isEvVehicle ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25">
                          <Zap className="size-2.5" />
                          Xe điện EV
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-page)] border border-[var(--border-main)] font-sans tabular-nums font-bold text-xs text-[var(--text-main)] shrink-0">
                        {b.licensePlate}
                      </span>
                      {resolvedVehicleModel && (
                        <span className="text-[var(--text-muted)] truncate">{resolvedVehicleModel}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Footer: Policy Hint & Action Buttons */}
                <div className="px-4 sm:px-5 py-2.5 bg-[var(--bg-surface-2)]/40 border-t border-[var(--border-main)] flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[11px] font-medium">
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
              className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang đầu"
            >
              <ChevronsLeft className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                      className="min-w-7 h-7 px-1.5 inline-flex items-center justify-center text-xs font-semibold text-[var(--text-muted)] select-none"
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
                    className={`min-w-7 h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${isActive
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
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang sau"
            >
              <span className="hidden sm:inline">Sau</span>
              <ChevronRight className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage(totalPages)}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang cuối"
            >
              <ChevronsRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
        </section>

        {/* Right Column: Statistics, Filter & Sort Controls */}
        <aside aria-label="Thống kê và bộ lọc đặt chỗ" className="space-y-4 order-1 lg:order-2 lg:sticky lg:top-20">
          {/* Card 1: Statistic Panel */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
              <BarChart3 className="size-4 text-[var(--primary)]" />
              <span>Thống kê đặt chỗ</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Tổng lượt đặt chỗ</div>
                <div className="text-lg font-extrabold text-[var(--text-main)] tabular-nums mt-0.5">
                  {historySummary ? historySummary.total : totalCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Sắp tới &amp; Đang đỗ</div>
                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {historySummary ? historySummary.confirmed + historySummary.active : summaryStats.upcomingOrActive}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Chờ thanh toán</div>
                <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {historySummary ? historySummary.pendingPayment : summaryStats.pending}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Hết hạn &amp; Đã hủy</div>
                <div className="text-lg font-extrabold text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                  {historySummary ? historySummary.expired + historySummary.cancelled : summaryStats.expiredOrCanceled}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Search, Filter & Sort Panel */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-[var(--primary)]" />
                <span>Bộ lọc &amp; Sắp xếp</span>
              </h3>
              <button
                type="button"
                onClick={() => loadData()}
                className="p-2 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                title="Tải lại"
                aria-label="Tải lại lịch sử đặt chỗ"
              >
                <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo mã đặt chỗ, ô đỗ, biển số xe..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm focus:outline-none focus:border-[var(--primary)] transition-colors placeholder:text-[var(--text-muted)]"
              />
            </div>

            {/* Status Filter Buttons */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Trạng thái
              </div>
              <div className="flex flex-wrap gap-1.5 lg:grid lg:grid-cols-2 text-xs font-semibold">
                {STATUS_FILTER_OPTIONS.map((opt) => {
                  const isSelected =
                    statusFilter === opt.val ||
                    (opt.val === 'canceled' && statusFilter === 'cancelled');
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setStatusFilter(opt.val);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-center ${isSelected
                          ? opt.activeClass
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
                        }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort Option Selector */}
            <div className="space-y-2">
              <label
                htmlFor="booking-history-sort"
                className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5"
              >
                <ArrowUpDown className="size-3.5" />
                <span>Sắp xếp</span>
              </label>
              <select
                id="booking-history-sort"
                aria-label="Sắp xếp lịch sử đặt chỗ"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as BookingSortOption)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] transition-colors cursor-pointer"
              >
                <option value="newest">Mới nhất (mặc định)</option>
                <option value="oldest">Cũ nhất</option>
                <option value="start_asc">Giờ bắt đầu sớm nhất</option>
                <option value="start_desc">Giờ bắt đầu muộn nhất</option>
                <option value="fee_desc">Phí cao đến thấp</option>
                <option value="fee_asc">Phí thấp đến cao</option>
              </select>
            </div>

            {/* Reset Filters & Sort */}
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
                className="w-full py-2 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                <span>Đặt lại bộ lọc</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Unpaid Cancellation Dialog */}
      {unpaidCancelTarget && (
        <ConfirmDialog
          title={`Huỷ đặt chỗ ${unpaidCancelTarget.bookingCode}`}
          confirmLabel="Xác nhận huỷ đặt chỗ"
          danger
          busy={unpaidCancelBusy}
          error={unpaidCancelError}
          onConfirm={handleConfirmCancelUnpaid}
          onClose={() => setUnpaidCancelTarget(null)}
          message={
            <p>
              Bạn có chắc chắn muốn hủy đặt chỗ <strong>{unpaidCancelTarget.bookingCode}</strong> tại ô{' '}
              <strong>{unpaidCancelTarget.slotCode}</strong>?
            </p>
          }
        />
      )}

      {/* Paid Cancellation Dialog */}
      {cancelTarget && (
        <ConfirmDialog
          title={`Huỷ vé ${cancelTarget.bookingCode}`}
          confirmLabel="Xác nhận huỷ vé"
          danger
          busy={cancelBusy}
          error={cancelError}
          onConfirm={handleCancelPaid}
          onClose={() => setCancelTarget(null)}
          message={
            <>
              <p>
                {getCancelRefundRule(cancelTarget).refundPercent === 100
                  ? 'Huỷ trước giờ bắt đầu hơn 1 giờ: bạn được hoàn 100% vào ví.'
                  : 'Huỷ trong vòng 1 giờ trước giờ bắt đầu: bạn không được hoàn tiền (0%).'}
              </p>
              {/* The reservation data does not say how it was paid, so the line is shown for every paid ticket. */}
              <p className="mt-2 text-[var(--text-muted)]">Tiền mặt được hoàn tại quầy.</p>
            </>
          }
        />
      )}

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
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-center">
              <div className="mx-auto w-fit p-3 rounded-2xl bg-white border border-slate-200 shadow-sm">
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
                    className="text-[var(--primary)] hover:opacity-80 cursor-pointer"
                    title="Sao chép mã vé"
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
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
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
                <div className="flex justify-between gap-3 pt-2 border-t border-[var(--border-main)]">
                  <span className="font-semibold text-[var(--text-main)]">Tổng phí dịch vụ</span>
                  <span className="font-bold text-[var(--primary)]">
                    {invoiceTarget.totalFee.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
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
