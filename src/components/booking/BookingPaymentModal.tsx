import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Copy,
  AlertTriangle,
  Check,
  CreditCard,
  Wallet,
} from 'lucide-react';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService } from '@/services/api/booking.service';
import { useWalletStore } from '@/stores/useWalletStore';
import { toast } from 'sonner';

export interface BookingPaymentModalProps {
  booking: BookingReservation | null;
  isOpen: boolean;
  onClose: () => void;
  onPaymentSuccess?: (confirmed: BookingReservation) => void;
  onBookingCancelled?: (cancelled: BookingReservation) => void;
}

export const BookingPaymentModal: React.FC<BookingPaymentModalProps> = ({
  booking,
  isOpen,
  onClose,
  onPaymentSuccess,
  onBookingCancelled,
}) => {
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [walletPin, setWalletPin] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);
  const { wallet, fetchWallet, pay, isActionLoading } = useWalletStore();

  useEffect(() => {
    if (isOpen) {
      fetchWallet();
      setWalletPin('');
      setShowPinInput(false);
    }
  }, [isOpen, fetchWallet]);

  // Sync state when booking changes
  useEffect(() => {
    if (!booking) {
      setIsExpired(false);
      setShowCancelConfirm(false);
      return;
    }

    if (booking.status === 'canceled' || booking.status === 'cancelled') {
      setIsExpired(true);
      setShowCancelConfirm(false);
      return;
    }

    const expiresAtMs = booking.paymentExpiresAt ? new Date(booking.paymentExpiresAt).getTime() : Date.now();
    const initialRemaining =
      typeof booking.remainingSeconds === 'number'
        ? Math.max(0, booking.remainingSeconds)
        : Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
    setTimeLeftSeconds(initialRemaining);
    setIsExpired(initialRemaining <= 0);
    setShowCancelConfirm(false);
  }, [booking]);

  // 15-minute countdown timer effect (decrements seconds from backend)
  useEffect(() => {
    if (!isOpen || !booking || isExpired) return;

    const interval = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          setIsExpired(true);
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, booking, isExpired]);

  const activeBooking = booking;

  // Format time mm:ss
  const formattedTime = useMemo(() => {
    const mins = Math.floor(timeLeftSeconds / 60);
    const secs = timeLeftSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, [timeLeftSeconds]);

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success(`Đã sao chép ${label}: ${text}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Direct confirmation for demo or sandbox test without network
  const handleConfirmPayment = async () => {
    if (!booking) return;
    setIsProcessing(true);
    try {
      const updated = await bookingService.confirmPayment(booking.id);
      toast.success('Thanh toán thành công! Vị trí đỗ xe của bạn đã được bảo lưu.');
      onPaymentSuccess?.(updated);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xác nhận thanh toán.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayWithWallet = async () => {
    if (!booking) return;
    const requiresPin = Boolean(wallet && wallet.limits.perTransaction > 0 && booking.totalFee > wallet.limits.perTransaction);
    if (requiresPin && walletPin.trim().length !== 6) {
      setShowPinInput(true);
      toast.info('Vui lòng nhập mã PIN 6 chữ số để xác nhận thanh toán Ví SPACEIN.');
      return;
    }

    const res = await pay({
      amount: booking.totalFee,
      orderReferenceId: booking.id,
      title: 'Đặt trước chỗ đỗ xe',
      description: `Thanh toán giữ chỗ ${booking.slotCode} tại ${booking.lotName}`,
      lotName: booking.lotName,
      plateNumber: booking.licensePlate,
      pin: walletPin.trim() || undefined,
    });

    if (res.success) {
      const isGuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(booking.id);
      const updated = isGuid
        ? ({ ...booking, status: 'confirmed', paymentStatus: 'paid', paymentMethod: 'SPACEIN PAY' } as BookingReservation)
        : await bookingService.confirmPayment(booking.id).catch(() => ({ ...booking, status: 'confirmed', paymentStatus: 'paid' } as BookingReservation));
      toast.success(`Thanh toán thành công ${booking.totalFee.toLocaleString('vi-VN')} đ bằng Ví SPACEIN!`);
      onPaymentSuccess?.(updated);
      onClose();
    } else {
      if (res.error?.code === 'PIN_REQUIRED') {
        setShowPinInput(true);
      }
      toast.error(res.error?.message || 'Thanh toán bằng Ví SPACEIN thất bại.');
    }
  };

  // Close [X] handler: show warning confirmation if pending payment
  const handleCloseClick = () => {
    if (isExpired) {
      onClose();
    } else {
      setShowCancelConfirm(true);
    }
  };

  // User accepts to cancel the booking and payment
  const handleConfirmCancelBooking = async () => {
    if (!activeBooking) return;
    setIsCancelling(true);
    try {
      const cancelled = await bookingService.cancelBooking(activeBooking.id);
      toast.success(`Đã hủy đơn đặt chỗ ${activeBooking.bookingCode} thành công.`);
      onBookingCancelled?.(cancelled);
      setShowCancelConfirm(false);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể hủy đơn đặt chỗ.');
    } finally {
      setIsCancelling(false);
    }
  };

  if (!isOpen || !activeBooking) return null;

  // Transfer details
  const bankAccountNo = '090912345678';
  const bankAccountName = 'SPACEIN PARKING SYSTEM';
  const transferContent = `SPACEIN ${activeBooking.bookingCode}`;
  const totalAmountStr = `${activeBooking.totalFee.toLocaleString('vi-VN')} đ`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={handleCloseClick}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92vh] bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)] font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Synced with SpaceIn Emerald primary theme */}
        <div className="px-5 py-4 border-b border-[var(--border-main)] flex items-center justify-between gap-4 bg-[var(--bg-surface-2)]/30 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isExpired
                  ? 'bg-rose-500/10 text-rose-500'
                  : 'bg-[var(--primary)]/10 text-[var(--primary)]'
              }`}
            >
              {isExpired ? (
                <AlertTriangle className="size-5" />
              ) : (
                <CreditCard className="size-5" />
              )}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                {isExpired
                  ? 'Thời gian giữ chỗ đã hết hạn'
                  : 'Thanh toán giữ chỗ qua cổng VNPay / VietQR'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseClick}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            aria-label="Đóng cửa sổ thanh toán"
            title="Đóng cửa sổ thanh toán"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {isExpired ? (
            /* EXPIRED STATE */
            <div className="text-center space-y-4 py-6">
              <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
                <AlertTriangle className="size-8" />
              </div>
              <h3 className="text-lg font-bold text-rose-500">
                {activeBooking.status === 'canceled' || activeBooking.status === 'cancelled'
                  ? 'Đơn đặt chỗ đã bị hủy'
                  : 'Đơn đặt chỗ đã hết hạn'}
              </h3>
              <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                {activeBooking.status === 'canceled' || activeBooking.status === 'cancelled'
                  ? `Đơn đặt chỗ ${activeBooking.bookingCode} đã được hủy. Vị trí ô đỗ ${activeBooking.slotCode} đã được mở lại cho khách hàng khác.`
                  : `Thời gian giữ chỗ 15 phút đã kết thúc. Vị trí ô đỗ ${activeBooking.slotCode} đã được tự động mở lại cho khách hàng khác trên hệ thống.`}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-sm font-bold shadow-md cursor-pointer"
              >
                Tạo đặt chỗ mới
              </button>
            </div>
          ) : (
            /* REDESIGNED PAYOS/VIETQR PAYMENT SCREEN */
            <div className="space-y-4">
              {/* Booking ID and Countdown aligned space between */}
              <div className="flex items-center justify-between text-xs sm:text-sm font-sans px-1">
                <div>
                  <span className="text-[var(--text-muted)]">Mã đặt chỗ: </span>
                  <span className="font-bold text-slate-900 dark:text-white">{activeBooking.bookingCode}</span>
                </div>
                <div className="text-amber-500 font-semibold flex items-center gap-1 font-sans">
                  <span>Giữ chỗ còn:</span>
                  <span className="font-bold tracking-wider">{formattedTime}</span>
                </div>
              </div>

              {/* Main VietQR Card - Split 2-Column Layout */}
              <div className="p-4 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  {/* Left Column: QR Code + VietQR Branding (NO cancel button below) */}
                  <div className="md:col-span-5 flex flex-col items-center justify-center space-y-3">
                    {/* VietQR Header */}
                    <div className="flex items-center gap-1.5 font-bold tracking-tight">
                      <span className="text-rose-500 font-black text-lg">VIET</span>
                      <span className="text-slate-900 dark:text-white font-black text-lg">QR</span>
                    </div>

                    {/* QR Code Canvas Card */}
                    <div className="w-48 h-48 sm:w-52 sm:h-52 bg-white rounded-2xl p-2.5 shadow-md border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center">
                      <img
                        src={bookingService.getVietQrUrl(activeBooking.bookingCode, activeBooking.totalFee)}
                        alt={`Mã VietQR ${activeBooking.bookingCode}`}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          // Fallback to QR server if local image generator is unreachable
                          (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                            `https://spacein.vn/pay/${activeBooking.bookingCode}`
                          )}`;
                        }}
                      />
                    </div>

                    {/* Sub text under QR */}
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span className="text-sky-600 font-bold">napas 247</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-rose-500 font-bold">★ MB</span>
                    </div>
                  </div>

                  {/* Right Column: Bank Account & Transfer Information */}
                  <div className="md:col-span-7 space-y-3 font-sans">
                    {/* Bank Brand Header */}
                    <div className="flex items-center gap-3 pb-2 border-b border-[var(--border-main)]/60">
                      <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm">
                        ★
                      </div>
                      <div>
                        <div className="text-[11px] text-[var(--text-muted)] font-medium">Ngân hàng</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Ngân hàng TMCP Quân đội (MB)
                        </div>
                      </div>
                    </div>

                    {/* Account Name */}
                    <div className="space-y-0.5">
                      <div className="text-xs text-[var(--text-muted)]">Chủ tài khoản:</div>
                      <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-wide">
                        {bankAccountName}
                      </div>
                    </div>

                    {/* Account Number */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
                      <div>
                        <div className="text-[11px] text-[var(--text-muted)]">Số tài khoản:</div>
                        <div className="font-sans font-bold text-base sm:text-lg text-slate-900 dark:text-white tracking-wider">
                          {bankAccountNo}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(bankAccountNo, 'Số tài khoản')}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-xs font-semibold text-[var(--text-main)] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                      >
                        {copiedField === 'Số tài khoản' ? (
                          <>
                            <Check size={12} className="text-emerald-500" />
                            <span className="text-emerald-500">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Transfer Amount */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
                      <div>
                        <div className="text-[11px] text-[var(--text-muted)]">Số tiền:</div>
                        <div className="font-sans font-black text-lg sm:text-xl text-[var(--primary)]">
                          {totalAmountStr}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(String(activeBooking.totalFee), 'Số tiền')}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-xs font-semibold text-[var(--text-main)] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                      >
                        {copiedField === 'Số tiền' ? (
                          <>
                            <Check size={12} className="text-emerald-500" />
                            <span className="text-emerald-500">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Transfer Content */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
                      <div>
                        <div className="text-[11px] text-[var(--text-muted)]">Nội dung:</div>
                        <div className="font-sans font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {transferContent}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(transferContent, 'Nội dung')}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-xs font-semibold text-[var(--text-main)] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                      >
                        {copiedField === 'Nội dung' ? (
                          <>
                            <Check size={12} className="text-emerald-500" />
                            <span className="text-emerald-500">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Note Box */}
                    <div className="pt-2 border-t border-[var(--border-main)]/60 text-xs text-[var(--text-muted)]">
                      Lưu ý : Nhập chính xác số tiền{' '}
                      <strong className="text-[var(--primary)] font-bold">{totalAmountStr}</strong> khi chuyển khoản.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-[var(--border-main)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {isExpired ? (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-sm font-semibold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-sm font-semibold transition-colors cursor-pointer"
              >
                Để thanh toán sau
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {wallet && wallet.balance >= activeBooking.totalFee && (
                  <>
                    {showPinInput && (
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={walletPin}
                        onChange={(e) => setWalletPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="PIN 6 số"
                        aria-label="Mã PIN Ví SPACEIN"
                        className="w-24 px-2.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-bold tracking-widest text-center focus:outline-none focus:border-[var(--primary)]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={handlePayWithWallet}
                      disabled={isActionLoading || isProcessing}
                      className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Wallet className="size-3.5" />
                      <span>{isActionLoading ? 'Đang trừ ví...' : 'Thanh toán bằng Ví SPACEIN'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleConfirmPayment}
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10 border border-dashed border-[var(--border-main)] transition-colors cursor-pointer"
                  title="Xác nhận nhanh trong môi trường thử nghiệm"
                >
                  {isProcessing ? 'Đang xử lý...' : 'Xác nhận Demo (Bỏ qua VNPay)'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Cancel Confirmation Warning Modal Overlay */}
        {showCancelConfirm && (
          <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div
              className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-[var(--text-main)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="size-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Hủy đơn đặt chỗ & thanh toán?
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                    Bạn có chắc chắn muốn hủy đơn đặt chỗ <strong className="text-[var(--text-main)] font-semibold">{activeBooking.bookingCode}</strong>? Giao dịch thanh toán sẽ bị hủy và vị trí ô đỗ <strong className="text-[var(--primary)] font-bold">{activeBooking.slotCode}</strong> sẽ được mở lại cho người dùng khác.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-main)]/60">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Không, giữ lại đơn
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={handleConfirmCancelBooking}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isCancelling ? 'Đang hủy...' : 'Đồng ý hủy đơn'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BookingPaymentModal;
