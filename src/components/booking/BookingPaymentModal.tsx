import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Clock,
  Copy,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Check,
  CreditCard,
} from 'lucide-react';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService } from '@/services/api/booking.service';
import { formatToDdMmYy } from './DateTimeCombinedBlockPicker';
import { VnpayCheckoutButton } from '@/components/payment/VnpayCheckoutButton';
import { PaymentType } from '@/services/api/payment.service';
import { toast } from 'sonner';

export interface BookingPaymentModalProps {
  booking: BookingReservation | null;
  isOpen: boolean;
  onClose: () => void;
  onPaymentSuccess?: (confirmed: BookingReservation) => void;
}

export const BookingPaymentModal: React.FC<BookingPaymentModalProps> = ({
  booking,
  isOpen,
  onClose,
  onPaymentSuccess,
}) => {
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaidSuccess, setIsPaidSuccess] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingReservation | null>(null);
  const [isExpired, setIsExpired] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Sync state when booking changes
  useEffect(() => {
    if (!booking) {
      setIsPaidSuccess(false);
      setConfirmedBooking(null);
      setIsExpired(false);
      return;
    }

    if (booking.paymentStatus === 'paid') {
      setIsPaidSuccess(true);
      setConfirmedBooking(booking);
      setIsExpired(false);
      return;
    }

    const expiresAt = new Date(booking.paymentExpiresAt).getTime();
    const now = Date.now();
    const remaining = Math.max(0, Math.floor((expiresAt - now) / 1000));
    setTimeLeftSeconds(remaining);
    setIsExpired(remaining <= 0);
    setIsPaidSuccess(false);
    setConfirmedBooking(null);
  }, [booking]);

  // 15-minute countdown timer effect
  useEffect(() => {
    if (!isOpen || !booking || isPaidSuccess || isExpired) return;

    const interval = setInterval(() => {
      const expiresAt = new Date(booking.paymentExpiresAt).getTime();
      const now = Date.now();
      const diff = Math.max(0, Math.floor((expiresAt - now) / 1000));
      setTimeLeftSeconds(diff);

      if (diff <= 0) {
        setIsExpired(true);
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, booking, isPaidSuccess, isExpired]);

  const activeBooking = confirmedBooking || booking;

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
      setConfirmedBooking(updated);
      setIsPaidSuccess(true);
      toast.success('Thanh toán thành công! Vị trí đỗ xe của bạn đã được bảo lưu.');
      onPaymentSuccess?.(updated);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xác nhận thanh toán.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen || !activeBooking) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl max-h-[92vh] bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-main)] flex items-center justify-between gap-4 bg-[var(--bg-surface-2)]/30 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isPaidSuccess
                  ? 'bg-emerald-500/10 text-emerald-500'
                  : isExpired
                  ? 'bg-rose-500/10 text-rose-500'
                  : 'bg-blue-500/10 text-blue-500'
              }`}
            >
              {isPaidSuccess ? (
                <CheckCircle2 className="size-5" />
              ) : isExpired ? (
                <AlertTriangle className="size-5" />
              ) : (
                <CreditCard className="size-5" />
              )}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                {isPaidSuccess
                  ? 'Vé đặt chỗ đã được xác nhận'
                  : isExpired
                  ? 'Thời gian giữ chỗ đã hết hạn'
                  : 'Thanh toán giữ chỗ qua cổng VNPay'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] font-mono">
                Mã đặt chỗ: <span className="font-bold text-[var(--text-main)]">{activeBooking.bookingCode}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            aria-label="Đóng cửa sổ thanh toán"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* SUCCESS STATE */}
          {isPaidSuccess ? (
            <div className="text-center space-y-5 animate-in fade-in duration-300">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shadow-md">
                <CheckCircle2 className="size-9" />
              </div>

              <div>
                <h3 className="text-xl font-bold text-emerald-500">Đặt chỗ thành công!</h3>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                  Vị trí ô đỗ đã được bảo lưu riêng cho phương tiện của bạn. Vui lòng xuất trình mã QR này khi vào bãi.
                </p>
              </div>

              {/* QR Voucher Check-in */}
              <div className="p-5 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-main)] max-w-sm mx-auto flex flex-col items-center shadow-inner">
                <div className="text-xs font-semibold text-[var(--text-muted)] mb-2 uppercase tracking-wider">
                  Mã QR Check-in vào bãi
                </div>
                <div className="w-48 h-48 rounded-xl bg-white p-3 flex flex-col items-center justify-center shadow-md border border-zinc-200">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                      activeBooking.qrCheckinCode
                    )}`}
                    alt="Mã QR Check-in"
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="text-[10px] text-zinc-500 font-mono mt-1 font-bold">
                    {activeBooking.qrCheckinCode}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] mt-3">
                  Quét tại cổng barrier để nhận diện ô đỗ tự động
                </span>
              </div>

              {/* Summary Card */}
              <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] text-left text-xs sm:text-sm space-y-2">
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
                  <span className="font-semibold">{activeBooking.lotName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Vị trí ô đỗ:</span>
                  <span className="font-bold text-[var(--primary)] font-mono text-base">
                    {activeBooking.slotCode} ({activeBooking.floorName})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Biển số xe:</span>
                  <span className="font-bold font-mono">{activeBooking.licensePlate}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Thời gian đặt:</span>
                  <span className="font-medium font-mono">
                    {formatToDdMmYy(activeBooking.startDate || (activeBooking as any).date)} ({activeBooking.startTime} – {activeBooking.endTime})
                  </span>
                </div>
                <div className="flex justify-between py-1 text-emerald-500 font-bold">
                  <span>Tổng tiền đã thanh toán:</span>
                  <span>{activeBooking.totalFee.toLocaleString('vi-VN')} đ</span>
                </div>
              </div>
            </div>
          ) : isExpired ? (
            /* EXPIRED STATE */
            <div className="text-center space-y-4 py-6">
              <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
                <AlertTriangle className="size-8" />
              </div>
              <h3 className="text-lg font-bold text-rose-500">Đơn đặt chỗ đã hết hạn</h3>
              <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                Thời gian giữ chỗ 15 phút đã kết thúc. Vị trí ô đỗ {activeBooking.slotCode} đã được tự động mở lại cho khách hàng khác trên hệ thống.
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
            /* PENDING PAYMENT STATE (WITH 15M COUNTDOWN & VNPAY) */
            <div className="space-y-5">
              {/* 15m Countdown Banner */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-3 text-amber-500">
                <div className="flex items-center gap-2.5">
                  <Clock className="size-5 shrink-0 animate-pulse" />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider">Thời gian giữ chỗ còn lại</div>
                    <div className="text-[11px] text-amber-500/80">
                      Đặt chỗ chỉ được giữ tối đa 15 phút khi chưa thanh toán
                    </div>
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-mono font-bold tracking-widest px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/30">
                  {formattedTime}
                </div>
              </div>

              {/* Order Summary Card */}
              <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] text-xs sm:text-sm space-y-2">
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
                  <span className="font-semibold">{activeBooking.lotName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Vị trí ô đỗ:</span>
                  <span className="font-bold text-[var(--primary)] font-mono text-base">
                    {activeBooking.slotCode} ({activeBooking.floorName})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Biển số xe:</span>
                  <span className="font-bold font-mono">{activeBooking.licensePlate}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                  <span className="text-[var(--text-muted)]">Thời gian đặt:</span>
                  <span className="font-medium font-mono">
                    {formatToDdMmYy(activeBooking.startDate || (activeBooking as any).date)} ({activeBooking.startTime} – {activeBooking.endTime})
                  </span>
                </div>
                <div className="flex justify-between py-1 items-baseline">
                  <span className="font-bold">Tổng thanh toán:</span>
                  <span className="font-bold font-mono text-xl text-blue-600 dark:text-blue-400">
                    {activeBooking.totalFee.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              </div>

              {/* VNPay Checkout Button */}
              <div className="pt-1">
                <VnpayCheckoutButton
                  amount={activeBooking.totalFee}
                  orderReferenceId={activeBooking.bookingCode}
                  orderInfo={`Thanh toan giu cho o ${activeBooking.slotCode} tai ${activeBooking.lotName}`}
                  paymentType={PaymentType.SessionFee}
                  redirectAfterSuccess="/booking?tab=history"
                  sourceTitle="Trang đặt chỗ"
                  className="w-full !py-3.5 !rounded-xl !text-base"
                  buttonText={`Thanh toán ${activeBooking.totalFee.toLocaleString('vi-VN')} đ qua VNPay`}
                />
              </div>

              {/* Sandbox Testing Guide Card (Sprint 4) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <CreditCard size={14} /> Thông tin Thẻ Test VNPay Sandbox
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-bold">
                    Ngân hàng NCB
                  </span>
                </div>

                <div className="space-y-2 bg-white/70 dark:bg-slate-900/70 p-3 rounded-xl border border-amber-500/20 text-slate-700 dark:text-slate-300">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Số thẻ:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold">9704198526191432198</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('9704198526191432198', 'Số thẻ')}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        title="Sao chép số thẻ"
                      >
                        {copiedField === 'Số thẻ' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Tên chủ thẻ:</span>
                    <span className="font-bold">NGUYEN VAN A</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Ngày phát hành:</span>
                    <span className="font-bold">07/15</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Mã OTP:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">123456</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('123456', 'OTP')}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        title="Sao chép OTP"
                      >
                        {copiedField === 'OTP' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-amber-700/90 dark:text-amber-400/90 leading-relaxed">
                  👉 Khi chuyển sang cổng VNPay, quý khách chọn <strong>Ngân hàng NCB</strong>, nhập thông tin trên và điền OTP <code>123456</code> để thanh toán thành công.
                </p>
              </div>

              {/* Security Banner */}
              <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] pt-1">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>Bảo mật giao dịch bằng chuẩn HMAC-SHA512 qua VNPay Sandbox</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-[var(--border-main)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {isPaidSuccess ? (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-sm font-bold transition-all shadow-md cursor-pointer"
              >
                Hoàn tất & Đóng
              </button>
            </div>
          ) : isExpired ? (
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
      </div>
    </div>
  );
};

export default BookingPaymentModal;
