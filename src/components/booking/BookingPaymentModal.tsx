import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Copy,
  AlertTriangle,
  Check,
  CreditCard,
  QrCode,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService } from '@/services/api/booking.service';
import {
  paymentService,
  PaymentType,
  CreatePayosPaymentUrlResponse,
} from '@/services/api/payment.service';
import { toast } from 'sonner';

export interface BookingPaymentModalProps {
  booking: BookingReservation | null;
  isOpen: boolean;
  paymentMethod?: 'vnpay' | 'payos';
  onClose: () => void;
  onPaymentSuccess?: (confirmed: BookingReservation) => void;
  onBookingCancelled?: (cancelled: BookingReservation) => void;
}

export const BookingPaymentModal: React.FC<BookingPaymentModalProps> = ({
  booking,
  isOpen,
  paymentMethod = 'vnpay',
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
  const [activeMethod, setActiveMethod] = useState<'vnpay' | 'payos'>('payos');

  // PayOS integration state
  const [payosData, setPayosData] = useState<CreatePayosPaymentUrlResponse | null>(null);
  const [isPayosLoading, setIsPayosLoading] = useState(false);
  const [isRedirectingVnpay, setIsRedirectingVnpay] = useState(false);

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

  // Generate PayOS payment link and QR code when PayOS is selected
  useEffect(() => {
    if (!isOpen || !activeBooking || activeMethod !== 'payos' || isExpired) return;

    let isMounted = true;
    setIsPayosLoading(true);

    paymentService
      .createPayosPaymentUrl({
        amount: activeBooking.totalFee,
        orderInfo: `SPACEIN ${activeBooking.bookingCode}`.slice(0, 25),
        paymentType: PaymentType.BookingDeposit,
        orderReferenceId: activeBooking.id,
        returnUrl: `${window.location.origin}/booking`,
        cancelUrl: `${window.location.origin}/booking`,
      })
      .then((res) => {
        if (isMounted && res.success && res.data) {
          setPayosData(res.data);
        }
      })
      .catch(() => {
        // Fall back gracefully to local VietQR generator
      })
      .finally(() => {
        if (isMounted) setIsPayosLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, activeBooking?.id, activeMethod, isExpired]);

  // Real-time polling for PayOS payment confirmation
  useEffect(() => {
    if (!isOpen || !payosData?.orderCode || isExpired || !activeBooking) return;

    const pollInterval = setInterval(async () => {
      try {
        const res = await paymentService.getPayosPaymentStatus(payosData.orderCode);
        if (res.success && res.data) {
          const status = res.data.status;
          if (status === 'Completed' || status === 'Success') {
            clearInterval(pollInterval);
            toast.success('Xác nhận thanh toán PayOS thành công! Vị trí ô đỗ đã được bảo lưu.');
            const updated = await bookingService.confirmPayment(activeBooking.id, 'PayOS', String(payosData.orderCode));
            onPaymentSuccess?.(updated);
            onClose();
          }
        }
      } catch {
        // Ignore polling errors
      }
    }, 3000);

    return () => clearInterval(pollInterval);
  }, [isOpen, payosData?.orderCode, isExpired, activeBooking?.id, onPaymentSuccess, onClose]);

  // VNPay redirect payment handler
  const handlePayViaVnpay = async () => {
    if (!activeBooking) return;
    setIsRedirectingVnpay(true);
    try {
      sessionStorage.setItem(
        'payment_context',
        JSON.stringify({
          orderReferenceId: activeBooking.id,
          paymentType: PaymentType.BookingDeposit,
          sourceTitle: `Đặt chỗ ${activeBooking.slotCode}`,
        })
      );
      const res = await paymentService.createVnpayPaymentUrl({
        amount: activeBooking.totalFee,
        orderInfo: `Thanh toan dat cho ${activeBooking.bookingCode}`,
        paymentType: PaymentType.BookingDeposit,
        orderReferenceId: activeBooking.id,
        returnUrl: `${window.location.origin}/payment/vnpay-return`,
      });
      if (res.success && res.data?.paymentUrl) {
        window.location.href = res.data.paymentUrl;
      } else {
        toast.error('Không thể tạo liên kết thanh toán VNPay.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Không thể kết nối đến cổng VNPay.');
    } finally {
      setIsRedirectingVnpay(false);
    }
  };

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

              {/* Gateway Selection Tabs */}
              <div className="flex items-center gap-2 border-b border-[var(--border-main)] pb-2.5">
                <button
                  type="button"
                  onClick={() => setActiveMethod('payos')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeMethod === 'payos'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <img src="/payments/payos-logo.png" alt="PayOS" className="w-3.5 h-3.5 object-contain rounded" />
                  <span>VietQR / PayOS</span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 rounded-full font-semibold">Tự động</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMethod('vnpay')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeMethod === 'vnpay'
                      ? 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30 shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <img src="/payments/vnpay-logo.png" alt="VNPay" className="w-3.5 h-3.5 object-contain rounded-xs" />
                  <span>Cổng VNPay</span>
                  <span className="text-[10px] bg-[var(--primary)]/20 text-[var(--primary)] px-1.5 py-0.2 rounded-full font-semibold">Sandbox</span>
                </button>
              </div>

              {activeMethod === 'vnpay' ? (
                /* VNPay Sandbox Card */
                <div className="p-4 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4 font-sans">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]/60">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center overflow-hidden shrink-0">
                        <img src="/payments/vnpay-logo.png" alt="VNPay" className="w-full h-full object-contain" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Cổng thanh toán VNPay Sandbox
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Hỗ trợ thẻ ATM nội địa (NCB) và thẻ quốc tế Visa / MasterCard
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[var(--text-muted)]">Số tiền thanh toán:</div>
                      <div className="font-sans font-black text-lg sm:text-xl text-[var(--primary)]">
                        {totalAmountStr}
                      </div>
                    </div>
                  </div>

                  {/* Test card guidelines */}
                  <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] text-xs space-y-2">
                    <div className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-amber-500">info</span>
                      <span>Thông tin Thẻ Test VNPay Sandbox (NCB)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]">
                      <div>Ngân hàng: <strong className="text-[var(--text-main)]">NCB</strong></div>
                      <div>Số thẻ: <strong className="text-[var(--text-main)]">9704198526191432198</strong></div>
                      <div>Tên chủ thẻ: <strong className="text-[var(--text-main)]">NGUYEN VAN A</strong></div>
                      <div>Ngày phát hành: <strong className="text-[var(--text-main)]">07/15</strong></div>
                      <div>Mật khẩu OTP: <strong className="text-[var(--text-main)]">123456</strong></div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handlePayViaVnpay}
                    disabled={isRedirectingVnpay}
                    className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isRedirectingVnpay ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Đang chuyển hướng tới VNPay...</span>
                      </>
                    ) : (
                      <>
                        <ExternalLink size={16} />
                        <span>Chuyển tới cổng thanh toán VNPay Sandbox</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                /* Main VietQR / PayOS Card - Split 2-Column Layout */
                <div className="p-4 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    {/* Left Column: QR Code + VietQR Branding */}
                    <div className="md:col-span-5 flex flex-col items-center justify-center space-y-3">
                      {/* VietQR Header */}
                      <div className="flex items-center gap-2">
                        <img src="/payments/payos-logo.png" alt="PayOS" className="w-5 h-5 object-contain rounded-md" />
                        <div className="flex items-center gap-1.5 font-bold tracking-tight">
                          <span className="text-rose-500 font-black text-lg">VIET</span>
                          <span className="text-slate-900 dark:text-white font-black text-lg">QR</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 ml-1">
                            PayOS 24/7
                          </span>
                        </div>
                      </div>

                      {/* QR Code Canvas Card */}
                      <div className="w-48 h-48 sm:w-52 sm:h-52 bg-white rounded-2xl p-2.5 shadow-md border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center relative">
                        {isPayosLoading ? (
                          <div className="flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="size-6 animate-spin text-emerald-500" />
                            <span>Đang tạo mã VietQR...</span>
                          </div>
                        ) : (
                          <img
                            src={bookingService.getVietQrUrl(activeBooking.bookingCode, activeBooking.totalFee)}
                            alt={`Mã VietQR ${activeBooking.bookingCode}`}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                                payosData?.qrCode || `https://spacein.vn/pay/${activeBooking.bookingCode}`
                              )}`;
                            }}
                          />
                        )}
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
                      <div className="pt-2 border-t border-[var(--border-main)]/60 text-xs text-[var(--text-muted)] flex items-center justify-between">
                        <span>Lưu ý : Nhập chính xác số tiền <strong className="text-[var(--primary)] font-bold">{totalAmountStr}</strong> khi chuyển khoản.</span>
                        {payosData?.orderCode && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                            Tự động xác nhận
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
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
              <button
                type="button"
                onClick={handleConfirmPayment}
                disabled={isProcessing}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10 border border-dashed border-[var(--border-main)] transition-colors cursor-pointer"
                title="Xác nhận nhanh trong môi trường thử nghiệm"
              >
                {isProcessing ? 'Đang xử lý...' : 'Xác nhận Demo (Bỏ qua VNPay)'}
              </button>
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
