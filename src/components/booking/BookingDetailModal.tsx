import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  MapPin,
  Car,
  QrCode,
  Receipt,
  Building,
  Zap,
  Leaf,
  Loader2,
  RotateCcw,
  CreditCard,
  AlertCircle,
  Info,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BookingReservation,
  BookingStatus,
  BOOKING_STATUS_CONFIG,
} from '@/domain/entities/booking.entity';
import {
  bookingService,
  getBookingTimeRangeMs,
  getEffectiveBookingStatus,
  getPaidCancellationRefundOutcome,
  isEvSlotCode,
} from '@/services/api/booking.service';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { useUserStore } from '@/stores/useUserStore';
import { BookingFeeBreakdown, computeBookingFeeBreakdown } from './BookingFeeBreakdown';

export interface BookingDetailModalProps {
  /** Whether the modal should be visible. */
  isOpen: boolean;
  /** Optional preloaded booking object (used immediately and merged with fetched details if bookingId is set). */
  booking?: BookingReservation | null;
  /** Optional booking ID to fetch full reservation details from Booking Service. */
  bookingId?: string | null;
  /** Optional vehicle display name resolved from user's garage list. */
  vehicleModel?: string;
  /** Tailors policy copy and contact fallbacks for staff vs customer screens. */
  viewerRole?: 'customer' | 'staff';
  onClose: () => void;
  onShowQr?: (booking: BookingReservation) => void;
  onShowInvoice?: (booking: BookingReservation) => void;
  onContinuePayment?: (booking: BookingReservation) => void;
  onRebook?: (booking: BookingReservation) => void;
}

const ACCENT_TOP_CLASS: Record<BookingStatus, string> = {
  pending_payment: 'bg-[var(--status-res)]',
  confirmed: 'bg-[var(--status-avail)]',
  active: 'bg-[var(--primary)]',
  canceled: 'bg-[var(--status-occ)]',
  cancelled: 'bg-[var(--status-occ)]',
  expired: 'bg-[var(--status-maint)]',
};

function formatBookingDateFull(raw?: string | null): string {
  if (!raw) return '--';
  const s = raw.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  if (dmy) return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
  return s;
}

function formatVnDateTime(iso?: string): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  return `${time} · ${date}`;
}

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  isOpen,
  booking,
  bookingId,
  vehicleModel,
  viewerRole = 'customer',
  onClose,
  onShowQr,
  onShowInvoice,
  onContinuePayment,
  onRebook,
}) => {
  const userFullName = useUserStore((s) => s.fullName);
  const userPhone = useUserStore((s) => s.phoneNumber);
  const userEmail = useUserStore((s) => s.email);

  const targetId = bookingId || booking?.id || null;
  const [fetched, setFetched] = useState<BookingReservation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setFetched(null);
      setLoadError(null);
      setIsLoading(false);
      setCopied(false);
      return;
    }

    if (!targetId) {
      setFetched(null);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(!booking);
    setLoadError(null);

    bookingService
      .getBookingById(targetId)
      .then((res) => {
        if (cancelled) return;
        if (res) {
          setFetched(res);
        } else if (!booking) {
          setLoadError('Không tìm thấy thông tin chi tiết cho đơn đặt chỗ này.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (!booking) {
          setLoadError('Không thể tải chi tiết đơn đặt chỗ. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, targetId, booking]);

  if (!isOpen) return null;

  const data: BookingReservation | null = fetched
    ? {
        ...booking,
        ...fetched,
        lotName: fetched.lotName || booking?.lotName,
        floorName: fetched.floorName ?? booking?.floorName,
        floorNumber: fetched.floorNumber ?? booking?.floorNumber,
        vehicleModel: fetched.vehicleModel || booking?.vehicleModel,
        customerName: fetched.customerName || booking?.customerName,
        customerPhone: fetched.customerPhone || booking?.customerPhone,
        customerEmail: fetched.customerEmail || booking?.customerEmail,
      }
    : booking ?? null;

  const nowMs = Date.now();
  const effectiveStatus: BookingStatus = data
    ? getEffectiveBookingStatus(data, nowMs)
    : 'confirmed';
  const statusCfg =
    BOOKING_STATUS_CONFIG[effectiveStatus] || BOOKING_STATUS_CONFIG.confirmed;
  const accentClass = ACCENT_TOP_CLASS[effectiveStatus] || 'bg-[var(--primary)]';

  const isMonthly = Boolean(
    data && (data.bookingType === 'monthly' || (data.durationHours ?? 0) >= 720)
  );
  const isEvSlot = Boolean(data && (data.slotType === 'ev' || isEvSlotCode(data.slotCode)));
  const isHybridVehicle = data?.vehicleEngineType === 'hybrid';
  const isEvVehicle = Boolean(!isHybridVehicle && (data?.isEvVehicle || data?.vehicleEngineType === 'ev'));
  const resolvedVehicleModel = vehicleModel || data?.vehicleModel;

  const startDateStr = data ? formatBookingDateFull(data.startDate) : '--';
  const endDateStr = data ? formatBookingDateFull(data.endDate || data.startDate) : '--';
  const durationLabel = data
    ? isMonthly
      ? '1 tháng'
      : `${data.durationHours ?? 0} giờ`
    : '--';

  const { startMs } = data ? getBookingTimeRangeMs(data) : { startMs: Number.NaN };
  const isBeforeGraceWindow = Boolean(
    data &&
      effectiveStatus === 'confirmed' &&
      Number.isFinite(startMs) &&
      startMs - nowMs > 15 * 60_000
  );

  const paidCancelOutcome =
    data && effectiveStatus === 'canceled'
      ? getPaidCancellationRefundOutcome(data)
      : null;

  const resolvedCustomerName =
    data?.customerName || (viewerRole === 'customer' ? userFullName || undefined : undefined);
  const resolvedCustomerPhone =
    data?.customerPhone || (viewerRole === 'customer' ? userPhone || undefined : undefined);
  const resolvedCustomerEmail =
    data?.customerEmail || (viewerRole === 'customer' ? userEmail || undefined : undefined);

  const createdLabel = formatVnDateTime(data?.createdAt);
  const confirmedLabel = formatVnDateTime(data?.confirmedAt);
  const cancelledLabel = formatVnDateTime(data?.cancelledAt);

  const handleCopyCode = () => {
    if (!data?.bookingCode) return;
    navigator.clipboard?.writeText(data.bookingCode).catch(() => {});
    setCopied(true);
    toast.success(`Đã sao chép mã ${data.bookingCode}`);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
  };

  const canContinuePayment = Boolean(data && effectiveStatus === 'pending_payment' && onContinuePayment);
  const canShowQr = Boolean(
    data && (effectiveStatus === 'confirmed' || effectiveStatus === 'active') && onShowQr
  );
  const canShowInvoice = Boolean(data && data.paymentStatus === 'paid' && onShowInvoice);
  const canRebook = Boolean(
    data && (effectiveStatus === 'expired' || effectiveStatus === 'canceled') && onRebook
  );
  const hasFooterActions = canContinuePayment || canShowQr || canShowInvoice || canRebook;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <AccessibleDialog
        label={data ? `Chi tiết đặt chỗ ${data.bookingCode}` : 'Chi tiết đặt chỗ'}
        onClose={onClose}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] font-sans"
      >
        {/* Top Accent Strip */}
        <div className={`h-1.5 w-full shrink-0 ${accentClass}`} />

        {/* Header matching BookingPage right summary card */}
        <div className="p-4 pb-3 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Building className="size-4 text-[var(--primary)] shrink-0" />
              <h3 className="text-sm font-bold text-[var(--text-main)] truncate">
                Chi tiết đặt chỗ
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {data && (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${statusCfg.badgeClass}`}
                >
                  {statusCfg.label}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Body matching BookingPage right summary card */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-xs text-[var(--text-muted)]">
              <Loader2 className="size-6 animate-spin text-[var(--primary)]" />
              <span>Đang tải thông tin đặt chỗ...</span>
            </div>
          ) : loadError && !data ? (
            <div className="p-4 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-xs text-[var(--status-error)] flex items-start gap-2.5">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{loadError}</span>
            </div>
          ) : data ? (
            <>
              {isBeforeGraceWindow && (
                <div className="p-3 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-xs text-[var(--status-res-text)] flex items-start gap-2">
                  <Info className="size-4 shrink-0 mt-0.5" />
                  <span>
                    Xe chưa tới khung giờ nhận chỗ (vào sớm tối đa 15 phút trước giờ bắt đầu). Nếu cho xe vào trước giờ đặt, hệ thống sẽ tính thêm phần thời gian chênh lệch lúc check-out.
                  </span>
                </div>
              )}

              {/* Lot title */}
              <div>
                <h4 className="font-bold text-xs sm:text-sm text-[var(--text-main)]">
                  {data.lotName || 'Bãi đỗ xe'}
                </h4>
                {data.lotAddress && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {data.lotAddress}
                  </p>
                )}
              </div>

              {/* 3-Column Timeline box */}
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-main)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-[var(--text-muted)] block">Nhận chỗ</span>
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap tabular-nums">
                    {data.startTime || '--:--'} · {startDateStr}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] text-[var(--text-muted)] font-medium whitespace-nowrap tabular-nums">
                    {durationLabel}
                  </span>
                  <span className="text-xs text-[var(--text-main)]">→</span>
                </div>
                <div className="min-w-0 text-right">
                  <span className="text-[10px] text-[var(--text-muted)] block">Rời bãi</span>
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap tabular-nums">
                    {data.endTime || '--:--'} · {endDateStr}
                  </span>
                </div>
              </div>

              {/* Key Vehicle, Slot & Policy Lines */}
              <div className="space-y-1.5 text-[11px] sm:text-xs text-[var(--text-main)]">
                <div className="flex items-center gap-2 flex-wrap">
                  <Car className="size-3.5 text-[var(--text-muted)] shrink-0" />
                  <span>
                    Phương tiện:{' '}
                    <strong className="font-bold tabular-nums">{data.licensePlate || '--'}</strong>
                    {resolvedVehicleModel ? (
                      <span className="text-[var(--text-muted)]"> ({resolvedVehicleModel})</span>
                    ) : null}
                  </span>
                  {isHybridVehicle ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-avail-text)] text-[10px] font-semibold">
                      <Leaf className="size-2.5" />
                      Hybrid
                    </span>
                  ) : isEvVehicle ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--status-info-bg)] border border-[var(--status-info-border)] text-[var(--status-info)] text-[10px] font-semibold">
                      <Zap className="size-2.5" />
                      Xe điện EV
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <MapPin className="size-3.5 text-[var(--text-muted)] shrink-0" />
                  <span>
                    Vị trí ô:{' '}
                    <strong className="font-bold text-[var(--primary)]">
                      Ô {data.slotCode || '--'}
                    </strong>
                    {data.floorName ? ` - ${data.floorName}` : ''}
                  </span>
                  {isEvSlot && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--status-info-bg)] border border-[var(--status-info-border)] text-[var(--status-info)] text-[10px] font-semibold">
                      <Zap className="size-2.5" />
                      Ô sạc điện
                    </span>
                  )}
                </div>
              </div>

              {/* Customer Info Section (mirrors BookingPage right sidebar) */}
              <div className="pt-2.5 border-t border-dashed border-[var(--border-main)] space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                  <User className="size-3 text-[var(--primary)]" />
                  <span>Thông tin người đặt</span>
                </div>
                <div className="font-bold text-xs sm:text-sm text-[var(--text-main)]">
                  {resolvedCustomerName || 'Khách hàng'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  Số điện thoại:{' '}
                  <span className="font-medium text-[var(--text-main)]">
                    {resolvedCustomerPhone || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Email:{' '}
                  <span className="font-medium text-[var(--text-main)]">
                    {resolvedCustomerEmail || 'Chưa cập nhật'}
                  </span>
                </div>
              </div>

              {/* Booking code & lifecycle timestamps */}
              <div className="pt-2 border-t border-dashed border-[var(--border-main)] space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Mã đặt chỗ</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-bold text-[var(--text-main)] tabular-nums">
                      {data.bookingCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors cursor-pointer"
                      aria-label={`Sao chép mã ${data.bookingCode}`}
                      title={`Sao chép mã ${data.bookingCode}`}
                    >
                      {copied ? (
                        <Check className="size-3.5 text-[var(--status-avail-text)]" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </span>
                </div>
                {createdLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Thời điểm tạo đơn</span>
                    <span className="font-medium text-[var(--text-main)] tabular-nums">{createdLabel}</span>
                  </div>
                )}
                {confirmedLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Xác nhận thanh toán</span>
                    <span className="font-medium text-[var(--status-avail-text)] tabular-nums">{confirmedLabel}</span>
                  </div>
                )}
                {cancelledLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Thời điểm hủy</span>
                    <span className="font-medium text-[var(--danger-text)] tabular-nums">{cancelledLabel}</span>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer: Total Fee + Payment Status + Action Buttons */}
        {data && (() => {
          const feeDetails = computeBookingFeeBreakdown(data);
          const hasBreakdownLines =
            feeDetails.overnightAmount > 0 ||
            feeDetails.peakAmount > 0 ||
            feeDetails.discountAmount > 0;
          return (
          <div className="p-4 bg-[var(--bg-surface-2)]/40 border-t border-[var(--border-main)] space-y-3 shrink-0">
            {hasBreakdownLines && (
              <div className="pb-2.5 border-b border-dashed border-[var(--border-main)]">
                <BookingFeeBreakdown booking={data} showVatLines={false} />
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="font-bold text-xs sm:text-sm text-[var(--text-main)]">
                  Tổng giá tiền
                </div>
                <div className="text-[11px] font-semibold mt-0.5">
                  {paidCancelOutcome === 'refunded' || data.paymentStatus === 'refunded' ? (
                    <span className="text-[var(--status-avail-text)]">Đã hoàn tiền</span>
                  ) : paidCancelOutcome === 'no_refund' ? (
                    <span className="text-[var(--danger-text)]">Đã hủy (không hoàn tiền)</span>
                  ) : data.paymentStatus === 'paid' ? (
                    <span className="text-[var(--status-avail-text)]">Đã thanh toán</span>
                  ) : effectiveStatus === 'canceled' ? (
                    <span className="text-[var(--text-muted)]">Chưa thanh toán</span>
                  ) : (
                    <span className="text-[var(--status-res-text)]">Chờ thanh toán</span>
                  )}
                  {typeof data.refundAmount === 'number' && data.refundAmount > 0 && (
                    <span className="text-[var(--text-muted)] font-normal ml-1.5 tabular-nums">
                      (Hoàn {data.refundAmount.toLocaleString('vi-VN')} ₫)
                    </span>
                  )}
                </div>
              </div>
              <span className="font-extrabold text-xl text-[var(--checkout-price)] tabular-nums">
                {data.totalFee.toLocaleString('vi-VN')} ₫
              </span>
            </div>

            {hasFooterActions && (
              <div className="flex items-center justify-end flex-wrap gap-2">
                {canContinuePayment && onContinuePayment && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onContinuePayment(data);
                    }}
                    className="px-3 py-2 rounded-xl bg-[var(--status-res)] text-[var(--on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <CreditCard className="size-3.5" />
                    <span>Tiếp tục thanh toán</span>
                  </button>
                )}

                {canShowQr && onShowQr && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onShowQr(data);
                    }}
                    className="px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <QrCode className="size-3.5 text-[var(--primary)]" />
                    <span>Xem mã QR</span>
                  </button>
                )}

                {canShowInvoice && onShowInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onShowInvoice(data);
                    }}
                    className="px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Receipt className="size-3.5 text-[var(--primary)]" />
                    <span>Hoá đơn</span>
                  </button>
                )}

                {canRebook && onRebook && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRebook(data);
                    }}
                    className="px-3 py-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Đặt lại</span>
                  </button>
                )}
              </div>
            )}
          </div>
          );
        })()}
      </AccessibleDialog>
    </div>
  );
};

export default BookingDetailModal;
