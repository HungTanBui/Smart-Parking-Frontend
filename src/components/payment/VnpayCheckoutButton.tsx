import React, { useState } from 'react';
import { Loader2, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { paymentService, PaymentType } from '@/services/api/payment.service';

export interface VnpayCheckoutButtonProps {
  amount: number;
  orderReferenceId: string;
  orderInfo: string;
  paymentType?: PaymentType;
  redirectAfterSuccess?: string;
  sourceTitle?: string;
  className?: string;
  buttonText?: string;
  disabled?: boolean;
}

export const VnpayCheckoutButton: React.FC<VnpayCheckoutButtonProps> = ({
  amount,
  orderReferenceId,
  orderInfo,
  paymentType = PaymentType.SessionFee,
  redirectAfterSuccess = '/history',
  sourceTitle,
  className = '',
  buttonText,
  disabled = false
}) => {
  const [loading, setLoading] = useState(false);

  const handleCheckout = async () => {
    if (loading || disabled || amount <= 0) return;

    try {
      setLoading(true);

      // Save payment context into sessionStorage to return smoothly after VNPay redirect
      try {
        sessionStorage.setItem(
          'payment_context',
          JSON.stringify({
            orderReferenceId,
            paymentType,
            redirectAfterSuccess,
            sourceTitle
          })
        );
      } catch {
        // Ignore sessionStorage errors
      }

      const res = await paymentService.createVnpayPaymentUrl({
        amount,
        orderInfo,
        paymentType,
        orderReferenceId
      });

      if (res.success && res.data?.paymentUrl) {
        toast.info('Đang chuyển hướng tới cổng thanh toán VNPay...');
        window.location.href = res.data.paymentUrl;
      } else {
        toast.error(res.message || 'Không thể tạo liên kết thanh toán VNPay.');
        setLoading(false);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Đã xảy ra lỗi khi kết nối với cổng thanh toán.');
      setLoading(false);
    }
  };

  const displayText =
    buttonText || `Thanh toán ${amount.toLocaleString('vi-VN')} đ qua VNPay`;

  return (
    <button
      type="button"
      onClick={handleCheckout}
      disabled={disabled || loading || amount <= 0}
      className={`relative inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl font-semibold text-sm transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white shadow-blue-500/25 ${className}`}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-white" />
          <span>Đang tạo liên kết VNPay...</span>
        </>
      ) : (
        <>
          <CreditCard className="w-4 h-4 text-blue-200" />
          <span>{displayText}</span>
        </>
      )}
    </button>
  );
};

export default VnpayCheckoutButton;

