import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { ApiError } from '@/services/api/apiClient';
import { bookingService } from '@/services/api/booking.service';
import { paymentService, PaymentType } from '@/services/api/payment.service';
import { useWalletStore } from '@/stores/useWalletStore';
import type { BookingReservation } from '@/domain/entities/booking.entity';
import { CheckoutPaymentMethods, type CheckoutPaymentMethod } from '@/components/booking/CheckoutPaymentMethods';
import { WalletPaymentPin } from '@/components/booking/WalletPaymentPin';
import { QrCodeSvg } from '@/components/common/QrCodeSvg';

const POLL_MS = 4000;
const POLL_LIMIT_MS = 15 * 60_000;   // the hold lasts 15 minutes; after that the user checks again by hand
const PAY_HOSTS = [/(^|\.)payos\.vn$/, /(^|\.)vnpayment\.vn$/, /(^|\.)vnpay\.vn$/];
const PAID: ReadonlySet<string> = new Set(['confirmed', 'active', 'completed']);

type Phase = 'loading' | 'ready' | 'paying' | 'waiting' | 'stale' | 'paid' | 'error';

interface NaviPaymentCardProps {
  /** Booking code (or id) from Navi's open_payment action. The amount is always read from the Backend, never from the reply. */
  bookingRef: string;
  /** Tells Navi the payment is done, so the chat can say so only after the Backend confirmed it. */
  onPaid?: (booking: BookingReservation) => void;
}

const money = (vnd: number) => `${vnd.toLocaleString('vi-VN')}đ`;
const GONE = 'Đơn này không còn chờ thanh toán.';
const isOpen = (b: BookingReservation | null) => Boolean(b && (!b.status || b.status === 'pending_payment'));
/** Only an EMVCo payload (VietQR starts with "000201") that fits a version 15-M code is drawn; anything else falls back to the PayOS page. */
const vietQr = (v: unknown): string | null =>
  typeof v === 'string' && v.startsWith('000201') && new TextEncoder().encode(v).length <= 412 ? v : null;
const isPaid = (b: BookingReservation | null) => Boolean(b && (b.paymentStatus === 'paid' || (b.status && PAID.has(b.status))));

/**
 * Pays a reservation inside the chat (plan 27/11 GĐ 6): wallet + PIN, PayOS or VNPay, straight to the Payment API with the
 * user's own session – never through the assistant. The PIN lives only in this card's state: it is not a chat message,
 * not stored, not logged. "Đã thanh toán" shows only once the Backend reports the booking paid.
 */
export function NaviPaymentCard({ bookingRef, onPaid }: NaviPaymentCardProps) {
  const { wallet, fetchWallet, pay } = useWalletStore();
  const [booking, setBooking] = useState<BookingReservation | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [method, setMethod] = useState<CheckoutPaymentMethod>('wallet');
  const [confirmWallet, setConfirmWallet] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [qr, setQr] = useState<{ code: string; url: string } | null>(null);
  const reported = useRef(false);
  const busy = useRef(false);
  // A new onPaid from a parent re-render must not reload the card and hide the QR
  const onPaidRef = useRef(onPaid);
  useEffect(() => { onPaidRef.current = onPaid; }, [onPaid]);

  const load = useCallback(async (): Promise<BookingReservation | null> => {
    const page = await bookingService.getMyBookings({ search: bookingRef, pageSize: 5 });
    const found = page.items.find((b) => b.bookingCode === bookingRef || b.id === bookingRef) ?? null;
    setBooking(found);
    return found;
  }, [bookingRef]);

  const settle = useCallback((b: BookingReservation | null) => {
    if (!isPaid(b)) return false;
    setPhase('paid');
    if (!reported.current && b) {
      reported.current = true;
      onPaidRef.current?.(b);
    }
    return true;
  }, []);

  const stopWaiting = useCallback(async () => {
    if (switching) return;
    setSwitching(true);
    try {
      const latest = await load();
      if (settle(latest)) return;
      if (!isOpen(latest)) {
        setQr(null);
        setPhase('error');
        setMessage(GONE);
        return;
      }
      setQr(null);
      setConfirmWallet(false);
      setMessage(null);
      setPhase('ready');
    } catch {
      // Transient check failure: return to method selection anyway; submit() re-verifies before charging
      setQr(null);
      setConfirmWallet(false);
      setMessage(null);
      setPhase('ready');
    } finally {
      setSwitching(false);
    }
  }, [load, settle, switching]);

  useEffect(() => {
    let alive = true;
    void fetchWallet?.();
    load()
      .then((b) => {
        if (!alive) return;
        setQr(null);
        if (!b) { setPhase('error'); setMessage('Không tìm thấy đơn đặt chỗ này trong tài khoản của bạn.'); return; }
        if (settle(b)) return;
        // Only a hold still waiting for payment can be paid: a cancelled or expired one must never be charged
        if (!isOpen(b)) { setPhase('error'); setMessage(GONE); return; }
        setPhase('ready');
      })
      .catch(() => { if (alive) { setPhase('error'); setMessage('Chưa tải được đơn đặt chỗ. Bạn thử lại sau nhé.'); } });
    return () => { alive = false; };
  }, [load, settle, fetchWallet]);

  // PayOS / VNPay are paid outside the chat: check the booking until the Backend confirms it, or the hold is gone
  useEffect(() => {
    if (phase !== 'waiting') return;
    let alive = true;
    const check = async () => {
      if (busy.current) return;   // interval and focus can fire together
      busy.current = true;
      try {
        const b = await load();
        if (!alive || settle(b)) return;
        if (!isOpen(b)) { setQr(null); setPhase('error'); setMessage(GONE); }
      } catch {
        // a missed poll is retried on the next tick
      } finally {
        busy.current = false;
      }
    };
    const timer = window.setInterval(() => { void check(); }, POLL_MS);
    const stop = window.setTimeout(() => { setQr(null); setPhase('stale'); }, POLL_LIMIT_MS);
    const onFocus = () => { void check(); };
    window.addEventListener('focus', onFocus);
    return () => { alive = false; window.clearInterval(timer); window.clearTimeout(stop); window.removeEventListener('focus', onFocus); };
  }, [phase, load, settle]);

  if (phase === 'loading') {
    return <div className="mt-2.5 flex items-center gap-2 text-xs text-[var(--text-muted)]"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tải đơn cần thanh toán…</div>;
  }
  if (phase === 'error' || !booking) {
    return <p role="alert" className="mt-2.5 text-xs text-[var(--status-error)]">{message}</p>;
  }
  if (phase === 'paid') {
    return (
      <p role="status" className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--status-avail-text)]">
        <CheckCircle2 size={14} aria-hidden="true" /> Đã thanh toán {money(booking.totalFee)} cho đơn {booking.bookingCode}.
      </p>
    );
  }

  const amount = booking.totalFee;
  const missingAmount = Math.max(0, amount - (wallet?.balance ?? 0));
  const walletMessage = !wallet ? 'Chưa tải được số dư ví.'
    : wallet.status === 'locked' ? 'Ví SPACEIN đang bị khóa.'
      : missingAmount > 0 ? 'Số dư ví chưa đủ cho đơn này.' : null;
  const disabled = phase === 'paying' || phase === 'waiting' || (method === 'wallet' && (Boolean(walletMessage) || wallet?.hasPin === false));

  const submit = async (walletPin?: string): Promise<string | void> => {
    if (method === 'wallet' && !walletPin) {
      setConfirmWallet(true);
      return;
    }

    setPhase('paying');
    setQr(null);
    setMessage(null);
    try {
      // Paid meanwhile (another card, another tab)? Never charge twice
      const latest = await load();
      if (settle(latest)) return;
      if (method === 'wallet') {
        const res = await pay({
          amount,
          orderReferenceId: booking.id,
          title: 'Đặt trước chỗ đỗ xe',
          description: `Thanh toán giữ chỗ ${booking.slotCode}${booking.lotName ? ` tại ${booking.lotName}` : ''}`,
          lotName: booking.lotName,
          plateNumber: booking.licensePlate,
          pin: walletPin,
        });
        if (!res.success) {
          setPhase('ready');
          if (res.error?.code === 'PIN_INVALID') {
            return res.error.message;
          }
          setMessage(res.error?.message || 'Thanh toán ví chưa thành công.');
          return;
        }
        const fresh = await load();
        if (!settle(fresh)) setPhase('waiting');   // the wallet debit is confirmed a moment later
        return;
      }

      const common = {
        amount,
        orderInfo: `Thanh toan dat cho ${booking.bookingCode}`,
        paymentType: PaymentType.BookingDeposit,
        orderReferenceId: booking.id,
      };
      const res = method === 'vnpay'
        ? await paymentService.createVnpayPaymentUrl({ ...common, returnUrl: `${window.location.origin}/payment/vnpay-return` })
        : await paymentService.createPayosPaymentUrl({
          ...common,
          returnUrl: `${window.location.origin}/payment/payos-return`,
          cancelUrl: `${window.location.origin}/payment/payos-return?status=CANCELLED`,
        });
      const url = safePaymentUrl(res.data?.paymentUrl);
      if (!res.success || !url) { setPhase('ready'); setMessage(res.message || 'Chưa tạo được liên kết thanh toán.'); return; }
      const qrCode = method === 'payos' ? vietQr((res.data as { qrCode?: unknown } | undefined)?.qrCode) : null;
      // PayOS gives a VietQR: show it in the chat so the user scans without leaving; otherwise a new tab keeps the chat open
      if (qrCode) setQr({ code: qrCode, url });
      else window.open(url, '_blank', 'noopener,noreferrer');
      setPhase('waiting');
    } catch (err) {
      setPhase('ready');
      // Surface localized 4xx Backend validation errors without leaking 5xx or network internals.
      setMessage(err instanceof ApiError && err.status && err.status < 500 && err.message
        ? err.message
        : 'Chưa thanh toán được. Bạn thử lại nhé.');
    }
  };

  if (phase === 'stale') {
    return (
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" onClick={() => {
          void load()
            .then((b) => { if (settle(b)) return; if (isOpen(b)) setPhase('waiting'); else { setPhase('error'); setMessage(GONE); } })
            .catch(() => undefined);   // still stale: the user can press again
        }}
          className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] text-xs font-semibold cursor-pointer">
          Kiểm tra lại thanh toán
        </button>
        {method !== 'wallet' && (
          <button
            type="button"
            disabled={switching}
            onClick={() => { void stopWaiting(); }}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {switching ? 'Đang kiểm tra đơn…' : 'Chọn phương thức khác'}
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <form
        className="mt-2.5 space-y-2"
        aria-label={`Thanh toán đơn ${booking.bookingCode}`}
        onSubmit={(e) => { e.preventDefault(); if (!disabled) void submit(); }}
      >
        <p className="text-xs">
          Đơn <strong>{booking.bookingCode}</strong> · ô {booking.slotCode} · <strong className="tabular-nums">{money(amount)}</strong>
        </p>
        <CheckoutPaymentMethods
          paymentMethod={method}
          setPaymentMethod={(m) => { if (phase !== 'paying' && phase !== 'waiting') { setMethod(m); setConfirmWallet(false); } }}
          wallet={wallet}
          hasSufficientBalance={!walletMessage}
          missingAmount={missingAmount}
          walletUnavailableMessage={walletMessage || undefined}
        />
        {message && <p role="alert" className="text-xs text-[var(--status-error)]">{message}</p>}
        {phase === 'waiting' && qr && (
          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-[var(--border-main)] p-2 text-xs">
            <QrCodeSvg
              value={qr.code}
              className="w-56 h-56 max-w-full"
              ariaLabel={`Mã VietQR thanh toán ${money(amount)} cho đơn ${booking.bookingCode}`}
              fallback={<p role="alert" className="text-[var(--status-error)]">Chưa hiển thị được mã QR, bạn mở trang PayOS bên dưới nhé.</p>}
            />
            <p className="text-center">Quét bằng app ngân hàng · <strong className="tabular-nums">{money(amount)}</strong> · đơn <strong>{booking.bookingCode}</strong></p>
            <a href={qr.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--primary-text)] underline">
              Mở trang PayOS <span className="sr-only">(mở trong tab mới)</span><ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        )}
        {phase === 'waiting' ? (
          <div className="space-y-1.5">
            <p role="status" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Đang chờ hệ thống xác nhận thanh toán…
              {method !== 'wallet' && !qr && <ExternalLink size={12} aria-hidden="true" />}
            </p>
            {method !== 'wallet' && (
              <button
                type="button"
                disabled={switching}
                onClick={() => { void stopWaiting(); }}
                className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-muted,rgba(0,0,0,0.04))] text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {switching ? 'Đang kiểm tra đơn…' : 'Ngắt & chọn phương thức khác'}
              </button>
            )}
          </div>
        ) : (
          <button
            type="submit"
            disabled={disabled}
            className="w-full px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {phase === 'paying' ? 'Đang xử lý…' : `Thanh toán ${money(amount)}`}
          </button>
        )}
      </form>
      {confirmWallet && method === 'wallet' && (
        <WalletPaymentPin
          amount={amount}
          onClose={() => setConfirmWallet(false)}
          onConfirm={(walletPin) => submit(walletPin)}
        />
      )}
    </>
  );
}

/** Only an https page of PayOS or VNPay is opened: a misconfigured or tampered response must not open anything else. */
function safePaymentUrl(raw?: string | null): string | null {
  try {
    const url = new URL(raw ?? '');
    return url.protocol === 'https:' && PAY_HOSTS.some((h) => h.test(url.hostname)) ? url.href : null;
  } catch {
    return null;
  }
}
