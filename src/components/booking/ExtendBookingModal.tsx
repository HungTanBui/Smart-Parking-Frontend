import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Clock, Loader2, LogOut, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { BookingReservation } from '@/domain/entities/booking.entity';
import {
  BookingExtensionDto,
  bookingService,
  ExtendBookingQuote,
  getBookingTimeRangeMs,
} from '@/services/api/booking.service';
import { walletService } from '@/services/api/wallet.service';
import { useModalA11y } from '@/hooks/useModalA11y';
import { WalletPaymentPin } from './WalletPaymentPin';

export interface ExtendBookingModalProps {
  booking: BookingReservation;
  onClose: () => void;
  onExtended: () => void;
}

const MIN_EXTEND_MS = 15 * 60_000;
const MAX_SPAN_MS = 7 * 24 * 60 * 60_000;
const QUOTE_DEBOUNCE_MS = 300;

const QUICK_PICKS = [
  { label: '+30 phút', minutes: 30 },
  { label: '+1 giờ', minutes: 60 },
  { label: '+2 giờ', minutes: 120 },
] as const;

const ceilToMinuteMs = (ms: number): number => Math.ceil(ms / 60_000) * 60_000;
const floorToMinuteMs = (ms: number): number => Math.floor(ms / 60_000) * 60_000;

function toDateTimeLocalValue(ms: number): string {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

function formatExtraDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} phút`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

function formatToastEndTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  const dayMonth = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
  return `${time} ${dayMonth}`;
}

function formatDisplayVnDateTime(ms: number): string {
  if (!Number.isFinite(ms)) return '--';
  const d = new Date(ms);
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
  }).format(d);
  return `${time} · ${date}`;
}

export const ExtendBookingModal: React.FC<ExtendBookingModalProps> = ({
  booking,
  onClose,
  onExtended,
}) => {
  const titleId = useId();
  const datetimeInputId = useId();
  const radioGroupName = useId();

  const { startMs, endMs } = useMemo(() => getBookingTimeRangeMs(booking), [booking]);
  const hasValidBounds = Number.isFinite(startMs) && Number.isFinite(endMs);
  // Align bounds to whole minutes so datetime-local inputs (minute precision) never fail sub-minute checks.
  const minEndMs = ceilToMinuteMs((hasValidBounds ? endMs : Date.now()) + MIN_EXTEND_MS);
  const maxEndMs = floorToMinuteMs((hasValidBounds ? startMs : Date.now()) + MAX_SPAN_MS);

  const [newEndLocal, setNewEndLocal] = useState<string>(() => {
    const initialMs = Math.min(endMs + 30 * 60_000, maxEndMs);
    return toDateTimeLocalValue(initialMs >= minEndMs ? initialMs : minEndMs);
  });
  const [payNow, setPayNow] = useState(true);
  const [quote, setQuote] = useState<ExtendBookingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);

  // Reuse an already-created AwaitingPayment extension if PIN verification fails and the driver retries.
  const pendingExtensionRef = useRef<{ requestedIso: string; ext: BookingExtensionDto } | null>(null);

  const safeClose = () => {
    if (submitting || showPinModal) return;
    const pending = pendingExtensionRef.current;
    if (pending) {
      // The end time already moved on the server; tell the driver and refresh instead of hiding it.
      toast.info(
        `Đã gia hạn tới ${formatToastEndTime(pending.ext.newEndTime || pending.requestedIso)}. Phần chưa thanh toán sẽ được tính khi xe ra cổng.`
      );
      onExtended();
      return;
    }
    onClose();
  };

  const dialogRef = useModalA11y<HTMLDivElement>(safeClose);

  const { selectedMs, selectedIso, rangeError } = useMemo(() => {
    if (!newEndLocal) {
      return {
        selectedMs: Number.NaN,
        selectedIso: '',
        rangeError: 'Vui lòng chọn thời gian kết thúc mới.',
      };
    }
    const parsedMs = new Date(newEndLocal).getTime();
    if (Number.isNaN(parsedMs)) {
      return {
        selectedMs: Number.NaN,
        selectedIso: '',
        rangeError: 'Thời gian kết thúc không hợp lệ.',
      };
    }
    if (parsedMs < minEndMs) {
      return {
        selectedMs: parsedMs,
        selectedIso: '',
        rangeError: 'Thời gian kết thúc mới phải sau giờ kết thúc hiện tại ít nhất 15 phút.',
      };
    }
    if (parsedMs > maxEndMs) {
      return {
        selectedMs: parsedMs,
        selectedIso: '',
        rangeError: 'Tổng thời gian đặt chỗ không được vượt quá 7 ngày.',
      };
    }
    return {
      selectedMs: parsedMs,
      selectedIso: new Date(parsedMs).toISOString(),
      rangeError: null,
    };
  }, [newEndLocal, minEndMs, maxEndMs]);

  useEffect(() => {
    if (!selectedIso || rangeError) {
      setQuote(null);
      setQuoteError(null);
      setQuoteLoading(false);
      return;
    }

    const controller = new AbortController();
    setQuoteLoading(true);
    setQuoteError(null);
    setQuote(null);

    const timer = window.setTimeout(() => {
      bookingService
        .getExtendQuote(booking.id, selectedIso, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setQuote(result);
          setQuoteLoading(false);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setQuote(null);
          setQuoteError(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể lấy báo giá gia hạn. Vui lòng thử lại.'
          );
          setQuoteLoading(false);
        });
    }, QUOTE_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [booking.id, selectedIso, rangeError]);

  const handleQuickPick = (minutes: number) => {
    if (submitting) return;
    const targetMs = endMs + minutes * 60_000;
    if (!Number.isFinite(targetMs) || targetMs > maxEndMs) return;
    setSubmitError(null);
    setNewEndLocal(toDateTimeLocalValue(targetMs));
  };

  const canSubmit = !submitting && !quoteLoading && !rangeError && Boolean(quote?.available);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedIso) return;
    setSubmitError(null);

    if (payNow) {
      setShowPinModal(true);
      return;
    }

    setSubmitting(true);
    try {
      const ext = await bookingService.extendBooking(booking.id, {
        newEndTime: selectedIso,
        payNow: false,
      });
      toast.success(`Đã gia hạn tới ${formatToastEndTime(ext.newEndTime || selectedIso)}`);
      onExtended();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gia hạn đặt chỗ. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleWalletPinConfirm = async (pin: string): Promise<string | void> => {
    if (!selectedIso) return 'Thời gian gia hạn không hợp lệ.';
    setSubmitting(true);
    setSubmitError(null);
    try {
      let ext =
        pendingExtensionRef.current?.requestedIso === selectedIso
          ? pendingExtensionRef.current.ext
          : null;

      if (!ext) {
        ext = await bookingService.extendBooking(booking.id, {
          newEndTime: selectedIso,
          payNow: true,
        });
        pendingExtensionRef.current = { requestedIso: selectedIso, ext };
      }

      if (ext.status !== 'Paid') {
        const payRes = await walletService.apiPayBooking({ bookingId: ext.id, pin });
        if (payRes && payRes.success === false) {
          const payErr = payRes.message || 'Thanh toán ví SPACEIN thất bại.';
          setSubmitError(payErr);
          return payErr;
        }
        await bookingService.confirmExtensionPayment(booking.id, ext.id);
      }

      pendingExtensionRef.current = null;
      toast.success(`Đã gia hạn tới ${formatToastEndTime(ext.newEndTime || selectedIso)}`);
      onExtended();
      return undefined;
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Không thể hoàn tất thanh toán gia hạn. Vui lòng thử lại.';
      setSubmitError(msg);
      return msg;
    } finally {
      setSubmitting(false);
    }
  };

  const minInputVal = toDateTimeLocalValue(minEndMs);
  const maxInputVal = toDateTimeLocalValue(maxEndMs);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={safeClose}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] font-sans"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="size-5 text-[var(--primary)] shrink-0" aria-hidden="true" />
              <h2 id={titleId} className="text-base font-bold text-[var(--text-main)] truncate">
                Gia hạn đặt chỗ
              </h2>
            </div>
            <button
              type="button"
              onClick={safeClose}
              disabled={submitting}
              aria-label="Đóng"
              className="min-h-9 min-w-9 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-40"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
            {/* Booking summary */}
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Mã đặt chỗ</span>
                <span className="font-bold text-[var(--text-main)] tabular-nums">
                  {booking.bookingCode}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Ô đỗ · Biển số</span>
                <span className="font-semibold text-[var(--text-main)] tabular-nums">
                  {booking.slotCode} · {booking.licensePlate}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Kết thúc hiện tại</span>
                <span className="font-semibold text-[var(--text-main)] tabular-nums">
                  {formatDisplayVnDateTime(endMs)}
                </span>
              </div>
            </div>

            {/* Quick picks + datetime input */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-main)]">
                Chọn thêm thời gian
              </span>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_PICKS.map((pick) => {
                  const pickMs = endMs + pick.minutes * 60_000;
                  const disabled = submitting || !Number.isFinite(pickMs) || pickMs > maxEndMs;
                  const isSelected = Number.isFinite(selectedMs) && Math.abs(selectedMs - pickMs) < 60_000;
                  return (
                    <button
                      key={pick.minutes}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleQuickPick(pick.minutes)}
                      className={`h-9 px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)]'
                      }`}
                    >
                      {pick.label}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 space-y-1">
                <label
                  htmlFor={datetimeInputId}
                  className="block text-xs font-semibold text-[var(--text-main)]"
                >
                  Thời gian kết thúc mới
                </label>
                <input
                  id={datetimeInputId}
                  type="datetime-local"
                  value={newEndLocal}
                  min={minInputVal}
                  max={maxInputVal}
                  disabled={submitting}
                  onChange={(e) => {
                    setSubmitError(null);
                    setNewEndLocal(e.target.value);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] tabular-nums focus:outline-none focus:border-[var(--primary)] transition-colors disabled:opacity-50"
                />
              </div>

              {rangeError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)] flex items-start gap-2"
                >
                  <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{rangeError}</span>
                </div>
              )}
            </div>

            {/* Quote result */}
            {!rangeError && (
              <div className="p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] space-y-2">
                {quoteLoading ? (
                  <div className="flex items-center gap-2 text-[var(--text-muted)]">
                    <Loader2 className="size-4 animate-spin text-[var(--primary)]" aria-hidden="true" />
                    <span>Đang tính phí gia hạn...</span>
                  </div>
                ) : quoteError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 text-[var(--danger-text)] font-medium"
                  >
                    <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{quoteError}</span>
                  </div>
                ) : quote && !quote.available ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 text-[var(--danger-text)] font-medium"
                  >
                    <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{quote.reason || 'Không thể gia hạn đến thời điểm này.'}</span>
                  </div>
                ) : quote ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Thời gian thêm</span>
                      <span className="font-semibold text-[var(--text-main)] tabular-nums">
                        {formatExtraDuration(quote.extraMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Phí gia hạn</span>
                      <span className="text-base font-bold text-[var(--checkout-price)] tabular-nums">
                        {quote.amountVnd.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* Payment method radio */}
            <fieldset className="space-y-2" disabled={submitting}>
              <legend className="text-xs font-semibold text-[var(--text-main)] mb-1.5">
                Phương thức thanh toán
              </legend>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  payNow
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <input
                  type="radio"
                  name={radioGroupName}
                  checked={payNow}
                  onChange={() => {
                    setSubmitError(null);
                    setPayNow(true);
                  }}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                    <Wallet className="size-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                    <span>Trả ngay bằng ví SPACEIN</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Thanh toán ngay qua ví SPACEIN bằng mã PIN 6 chữ số.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  !payNow
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <input
                  type="radio"
                  name={radioGroupName}
                  checked={!payNow}
                  onChange={() => {
                    setSubmitError(null);
                    setPayNow(false);
                  }}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                    <LogOut className="size-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                    <span>Trả ở cổng ra</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Phần thời gian thêm được tính vào phí khi xe ra, không bị tính phạt
                  </p>
                </div>
              </label>
            </fieldset>

            {submitError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-xs text-[var(--danger-text)] flex items-start gap-2"
              >
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="pt-1 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={safeClose}
                disabled={submitting}
                className="h-10 px-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="h-10 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang xử lý...</span>
                  </>
                ) : payNow ? (
                  'Thanh toán & Gia hạn'
                ) : (
                  'Xác nhận gia hạn'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {showPinModal && quote && (
        <WalletPaymentPin
          amount={quote.amountVnd}
          onClose={() => setShowPinModal(false)}
          onConfirm={handleWalletPinConfirm}
        />
      )}
    </>
  );
};

export default ExtendBookingModal;
