import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  ArrowRight,
  RotateCcw,
  Receipt,
  Calendar,
  CreditCard,
  Building2,
  ShieldCheck,
  ShieldAlert,
  Home,
  Printer
} from 'lucide-react';
import {
  paymentService,
  PaymentTransactionResult,
  getVnpayResponseDescription
} from '@/services/api/payment.service';
import { bookingService } from '@/services/api/booking.service';
import { VatInvoiceModal } from '@/components/payment/VatInvoiceModal';
import { calculateInclusiveVat, isWalletTopupPaymentType } from '@/utils/vat';

type ReturnPhase = 'verifying' | 'success' | 'failed' | 'tampered';

interface SavedPaymentContext {
  orderReferenceId?: string;
  paymentType?: number;
  redirectAfterSuccess?: string;
  sourceTitle?: string;
}

export const VnpayReturnPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const rawResponseCode = searchParams.get('vnp_ResponseCode');

  const [phase, setPhase] = useState<ReturnPhase>(() => {
    if (!location.search || !rawResponseCode) return 'failed';
    return 'verifying';
  });

  const [transaction, setTransaction] = useState<PaymentTransactionResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>(() => {
    if (!location.search || !rawResponseCode) {
      return 'Không tìm thấy thông tin phản hồi từ cổng thanh toán VNPay.';
    }
    return '';
  });

  const [savedContext] = useState<SavedPaymentContext | null>(() => {
    try {
      const stored = sessionStorage.getItem('payment_context');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Paid at the gateway but the booking could not be confirmed: must be visible, never swallowed.
  const [confirmWarning, setConfirmWarning] = useState<string>('');

  const [isVatModalOpen, setIsVatModalOpen] = useState<boolean>(false);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState<boolean>(false);

  // Prevent double invocation in React StrictMode
  const verifiedRef = useRef(false);

  const handlePrintReceipt = async () => {
    if (!transaction?.id) return;
    setIsPrintingReceipt(true);
    try {
      const res = await paymentService.getReceiptHtml(transaction.id).catch(() => null);
      if (res && res.success && res.data) {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(res.data);
          printWindow.document.close();
          printWindow.focus();
          setTimeout(() => {
            printWindow.print();
          }, 300);
        } else {
          window.print();
        }
      } else {
        window.print();
      }
    } catch {
      window.print();
    } finally {
      setIsPrintingReceipt(false);
    }
  };

  useEffect(() => {
    if (verifiedRef.current) return;
    verifiedRef.current = true;

    // If query params are invalid, initial state already handles it
    if (!location.search || !rawResponseCode) return;

    // Call Backend Payment Service to verify HMAC-SHA512 checksum and update DB
    paymentService
      .processVnpayReturn(location.search)
      .then((res) => {
        if (res.success && res.data) {
          setTransaction(res.data);
          // Only the status the backend verified decides; vnp_ResponseCode in the URL can be edited by anyone.
          const isSuccess =
            res.data.status === 'Completed' ||
            // Completed and Success share value 2 in the backend enum, so either name may come back.
            (res.data.status as unknown) === 'Success' ||
            (res.data.status as unknown) === 2 ||
            (res.data.status as unknown) === '2';

          if (isSuccess) {
            setPhase('success');
            // Clean up session context on successful completion
            sessionStorage.removeItem('payment_context');
            const paymentType = res.data.paymentType as unknown;
            const isBookingPayment = !paymentType || paymentType === 'BookingDeposit' || paymentType === 3;
            if (res.data.orderReferenceId && isBookingPayment) {
              bookingService.confirmPayment(res.data.orderReferenceId).catch(() => {
                setConfirmWarning(
                  'Đã thanh toán nhưng chưa xác nhận được đặt chỗ. Vui lòng mở Lịch sử đặt chỗ hoặc liên hệ hỗ trợ.'
                );
              });
            }
          } else {
            setPhase('failed');
            setErrorMessage(
              res.data.failureReason || getVnpayResponseDescription(rawResponseCode)
            );
          }
        } else {
          setPhase('failed');
          setErrorMessage(res.message || getVnpayResponseDescription(rawResponseCode));
        }
      })
      .catch((err: any) => {
        // Check if error is related to Checksum verification failure
        const errorText = err?.message || '';
        if (errorText.toLowerCase().includes('checksum') || errorText.toLowerCase().includes('chữ ký')) {
          setPhase('tampered');
          setErrorMessage('Chữ ký bảo mật (Checksum) không hợp lệ. Giao dịch có dấu hiệu bị can thiệp trái phép.');
        } else {
          setPhase('failed');
          setErrorMessage(errorText || getVnpayResponseDescription(rawResponseCode));
        }
      });
  }, [location.search, rawResponseCode]);

  const formatCurrency = (amount?: number | null) => {
    if (typeof amount !== 'number') return '0 đ';
    return `${amount.toLocaleString('vi-VN')} đ`;
  };

  const formatDateTime = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  const handleReturnToTarget = () => {
    if (savedContext?.redirectAfterSuccess) {
      navigate(savedContext.redirectAfterSuccess, { replace: true });
    } else {
      if (transaction?.paymentType === 'WalletTopup') {
        navigate('/wallet', { replace: true });
      } else {
        navigate('/bookings', { replace: true });
      }
    }
  };

  const handleRetryPayment = () => {
    if (savedContext?.redirectAfterSuccess) {
      navigate(savedContext.redirectAfterSuccess, { replace: true });
    } else {
      navigate('/find', { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="w-full max-w-lg bg-[var(--bg-surface)] rounded-3xl shadow-xl border border-[var(--border-main)] p-6 sm:p-8 relative overflow-hidden">
        {/* Top ambient color bar */}
        <div
          className={`absolute top-0 left-0 right-0 h-2.5 transition-colors duration-500 ${
            phase === 'verifying'
              ? 'bg-blue-500 animate-pulse'
              : phase === 'success'
              ? 'bg-emerald-500'
              : phase === 'tampered'
              ? 'bg-red-600'
              : 'bg-rose-500'
          }`}
        />

        {/* 1. VERIFYING PHASE */}
        {phase === 'verifying' && (
          <div className="py-10 text-center space-y-6">
            <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-blue-200 dark:border-blue-900/50 animate-ping opacity-30" />
              <div className="relative w-20 h-20 rounded-full bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400">
                <Loader2 className="w-10 h-10 animate-spin" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Đang đối soát giao dịch...
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Hệ thống đang xác thực chữ ký bảo mật và cập nhật kết quả từ cổng VNPay Sandbox. Vui lòng giữ nguyên màn hình.
              </p>
            </div>
          </div>
        )}

        {/* 2. SUCCESS PHASE */}
        {phase === 'success' && (() => {
          const isTopup = isWalletTopupPaymentType(transaction?.paymentType ?? savedContext?.paymentType);
          const vatBreakdown = !isTopup && transaction?.amount ? calculateInclusiveVat(transaction.amount) : null;
          return (
          <div className="space-y-6">
            <div className="text-center space-y-3">
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-200 dark:border-emerald-800/80">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" /> Giao dịch hợp lệ &amp; thành công
              </span>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {isTopup ? 'Nạp tiền vào ví thành công!' : 'Thanh toán thành công!'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isTopup
                  ? 'Số dư ví SPACEIN PAY của bạn đã được cập nhật. Giao dịch nạp ví không áp dụng VAT và không gửi hóa đơn qua email.'
                  : 'Giao dịch của bạn đã được ghi nhận trên hệ thống Smart Parking.'}
              </p>
            </div>

            {confirmWarning && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{confirmWarning}</span>
              </div>
            )}

            {/* Amount display */}
            <div className="bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl p-5 text-center border border-emerald-100 dark:border-emerald-900/40">
              <span className="text-xs font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {isTopup ? 'Số tiền nạp ví' : 'Số tiền thanh toán'}
              </span>
              <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {formatCurrency(transaction?.amount)}
              </div>
            </div>

            {/* Receipt Details Card */}
            <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 space-y-3.5 text-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-700/60 font-medium text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Receipt className="w-4 h-4 text-emerald-500" /> Biên nhận thanh toán
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                  VNPay Sandbox
                </span>
              </div>

              {vatBreakdown && (
                <div className="space-y-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/60 text-xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span>Tiền trước thuế</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatCurrency(vatBreakdown.preTaxAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span>Thuế VAT (10%)</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatCurrency(vatBreakdown.vatAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                    <span>Tổng cộng</span>
                    <span className="tabular-nums">{formatCurrency(vatBreakdown.totalAmount)}</span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Mã giao dịch</span>
                <span className="font-sans font-semibold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">
                  {transaction?.transactionReference || '—'}
                </span>
              </div>

              {transaction?.gatewayTransactionNo && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Mã GD VNPay</span>
                  <span className="font-sans text-slate-700 dark:text-slate-300 text-xs sm:text-sm">
                    {transaction.gatewayTransactionNo}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400" /> Ngân hàng
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {transaction?.bankCode || 'NCB'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-slate-400" /> Phương thức
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {transaction?.cardType || 'Thẻ ATM nội địa'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400" /> Thời gian hoàn tất
                </span>
                <span className="text-slate-700 dark:text-slate-300 text-xs sm:text-sm">
                  {formatDateTime(transaction?.completedAt)}
                </span>
              </div>

              {transaction?.orderReferenceId && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-slate-700/60 text-xs">
                  <span className="text-slate-400">Đơn hàng tham chiếu:</span>
                  <span className="font-sans text-slate-600 dark:text-slate-400">
                    {transaction.orderReferenceId}
                  </span>
                </div>
              )}
            </div>

            {/* E-Receipt and VAT Invoice Quick Actions */}
            <div className={`grid ${isTopup ? 'grid-cols-1' : 'grid-cols-2'} gap-3 pt-1`}>
              <button
                type="button"
                onClick={handlePrintReceipt}
                disabled={isPrintingReceipt}
                className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-100 font-semibold text-xs transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
              >
                {isPrintingReceipt ? <Loader2 className="w-4 h-4 animate-spin text-emerald-500" /> : <Printer className="w-4 h-4 text-emerald-500" />}
                <span>{isPrintingReceipt ? 'Đang chuẩn bị...' : 'In biên lai'}</span>
              </button>

              {!isTopup && (
                <button
                  type="button"
                  onClick={() => setIsVatModalOpen(true)}
                  className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold text-xs transition-colors border border-blue-200 dark:border-blue-800/60 cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-blue-500" />
                  <span>Xuất hóa đơn VAT</span>
                </button>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleReturnToTarget}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
              >
                <span>
                  {savedContext?.sourceTitle
                    ? `Quay lại ${savedContext.sourceTitle}`
                    : isTopup
                    ? 'Về ví của tôi'
                    : 'Xem lịch sử / Chi tiết phiên đỗ'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <Link
                to="/"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 font-medium text-sm transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Về trang chủ</span>
              </Link>
            </div>
          </div>
          );
        })()}

        {/* 3. FAILED / CANCELLED PHASE */}
        {phase === 'failed' && (
          <div className="space-y-6">
            <div className="text-center space-y-3">
              <div className="mx-auto w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-sm border border-rose-200 dark:border-rose-800/80">
                {rawResponseCode === '24' ? (
                  <AlertTriangle className="w-10 h-10 text-amber-500" />
                ) : (
                  <XCircle className="w-10 h-10" />
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                {rawResponseCode === '24' ? 'Giao dịch đã hủy' : 'Thanh toán thất bại'}
              </span>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {rawResponseCode === '24'
                  ? 'Giao dịch bị hủy'
                  : 'Thanh toán không thành công'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                {errorMessage || getVnpayResponseDescription(rawResponseCode)}
              </p>
            </div>

            {/* Error info card */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-4 border border-slate-200 dark:border-slate-800 text-xs space-y-2 text-slate-500 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>Mã phản hồi VNPay:</span>
                <span className="font-sans font-bold text-slate-800 dark:text-slate-200">
                  {rawResponseCode || 'N/A'}
                </span>
              </div>
              {transaction?.transactionReference && (
                <div className="flex items-center justify-between">
                  <span>Mã tham chiếu:</span>
                  <span className="font-sans text-slate-700 dark:text-slate-300">
                    {transaction.transactionReference}
                  </span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleRetryPayment}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-md shadow-blue-500/20 transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Thực hiện lại thanh toán</span>
              </button>

              <Link
                to="/"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 font-medium text-sm transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Về trang chủ</span>
              </Link>
            </div>
          </div>
        )}

        {/* 4. TAMPERED CHECKSUM ALERT */}
        {phase === 'tampered' && (
          <div className="space-y-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-red-100 dark:bg-red-950/60 flex items-center justify-center text-red-600 dark:text-red-400 shadow-sm border border-red-200 dark:border-red-800">
              <ShieldAlert className="w-10 h-10" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-red-600 dark:text-red-400">
                Cảnh báo an toàn dữ liệu
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Chữ ký kiểm tra tính toàn vẹn (HMAC-SHA512) từ URL trả về không khớp với khóa bảo mật hệ thống. Giao dịch này không được công nhận để bảo vệ an toàn tài khoản của bạn.
              </p>
            </div>

            <div className="pt-2">
              <Link
                to="/"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold shadow-md transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Quay về trang chủ an toàn</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      {isVatModalOpen && transaction && (
        <VatInvoiceModal
          paymentId={transaction.id}
          isOpen={isVatModalOpen}
          onClose={() => setIsVatModalOpen(false)}
        />
      )}
    </div>
  );
};

export default VnpayReturnPage;
