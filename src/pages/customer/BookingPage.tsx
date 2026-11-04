import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Clock,
  Car,
  ShieldCheck,
  CreditCard,
  Building2,
  Copy,
  Check,
  ChevronRight,
  Sparkles,
  Wallet,
  AlertTriangle,
  ArrowRight,
  PlusCircle,
  Loader2,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { VnpayCheckoutButton } from '@/components/payment/VnpayCheckoutButton';
import { PaymentType } from '@/services/api/payment.service';
import { useWalletStore } from '@/stores/useWalletStore';
import { TopupModal } from '@/pages/customer/wallet/components/TopupModal';
import { toast } from 'sonner';

export const BookingPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  // Spot & Lot info from query params or sensible defaults
  const lotName = searchParams.get('lotName') || 'Central Park Plaza';
  const lotAddress = searchParams.get('lotAddress') || '12 Lê Duẩn, Bến Nghé, Quận 1, TP. HCM';
  const spotId = searchParams.get('spotId') || 'A-12';
  const floorName = searchParams.get('floor') || 'Tầng 1 (Khu A)';

  const navigate = useNavigate();
  const { wallet, fetchWallet, pay, isActionLoading } = useWalletStore();
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'vnpay'>('wallet');
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);

  const [licensePlate, setLicensePlate] = useState('51K-888.88');
  const [vehicleType, setVehicleType] = useState('car4');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const amount = 50000; // 50,000 VND

  React.useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const hasSufficientBalance = (wallet?.balance || 0) >= amount;
  const missingAmount = Math.max(0, amount - (wallet?.balance || 0));

  const handleWalletPay = async () => {
    if (!wallet) return;

    if (!hasSufficientBalance) {
      setIsTopupModalOpen(true);
      return;
    }

    const res = await pay({
      amount,
      orderReferenceId: bookingReference,
      title: 'Đặt trước chỗ đỗ xe',
      description: `Thanh toán giữ chỗ ${spotId} tại ${lotName}`,
      lotName,
      plateNumber: licensePlate,
    });

    if (res.success) {
      toast.success(`Thanh toán thành công ${amount.toLocaleString('vi-VN')} đ bằng Ví SPACEIN!`);
      navigate('/history');
    } else {
      toast.error(res.error?.message || 'Thanh toán thất bại');
    }
  };
  const [bookingReference] = useState(
    () => `BOOK-${spotId}-${Math.floor(100000 + Math.random() * 900000)}`
  );

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success(`Đã sao chép ${field}: ${text}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      <LotDetailHeader activeTab="booking" />

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 lg:p-8 pb-24 md:pb-8">
        {/* Breadcrumb / Title */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mb-1">
              <Link to="/find" className="hover:text-[var(--primary)] transition-colors">Bãi đỗ</Link>
              <ChevronRight size={12} />
              <span className="text-[var(--text-main)] font-medium">Đặt chỗ & Thanh toán</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--text-main)] flex items-center gap-2">
              Xác nhận Đặt chỗ
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Trực tuyến
              </span>
            </h1>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Booking Details Form (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Lot and Spot Summary */}
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] font-medium">
                    <Building2 size={14} className="text-[var(--primary)]" />
                    <span>Bãi đỗ xe đã chọn</span>
                  </div>
                  <h2 className="text-lg font-bold text-[var(--text-main)] mt-0.5">{lotName}</h2>
                  <p className="text-xs text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                    <MapPin size={12} className="shrink-0 text-slate-400" />
                    <span>{lotAddress}</span>
                  </p>
                </div>
                <Link
                  to="/find"
                  className="text-xs font-semibold text-[var(--primary)] hover:underline whitespace-nowrap pt-1"
                >
                  Đổi bãi
                </Link>
              </div>

              {/* Spot badge & Floor */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                  <span className="text-[11px] text-[var(--text-muted)] block font-medium">Vị trí ô đỗ</span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl font-black text-[var(--primary)]">{spotId}</span>
                    <span className="text-xs text-[var(--text-muted)]">{floorName}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                  <span className="text-[11px] text-[var(--text-muted)] block font-medium">Thời gian giữ chỗ</span>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-main)] mt-0.5">
                    <Clock size={15} className="text-amber-500" />
                    <span>90 phút</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Vehicle info */}
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <Car size={16} className="text-[var(--primary)]" />
                Thông tin phương tiện
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="license-plate-input" className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                    Biển số xe đỗ <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="license-plate-input"
                    type="text"
                    value={licensePlate}
                    onChange={(e) => setLicensePlate(e.target.value.toUpperCase())}
                    placeholder="VD: 51K-888.88"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-bold text-sm tracking-wider focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label htmlFor="vehicle-type-select" className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                    Loại phương tiện
                  </label>
                  <select
                    id="vehicle-type-select"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-medium text-sm focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                  >
                    <option value="car4">Ô tô 4 - 7 chỗ</option>
                    <option value="ev">Ô tô điện (EV)</option>
                    <option value="suv">Xe bán tải / SUV</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 3. Payment Method Selection */}
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <CreditCard size={16} className="text-[var(--primary)]" />
                Phương thức thanh toán
              </h3>

              {/* Tùy chọn 1: SPACEIN PAY (Khuyên dùng) */}
              <div
                onClick={() => setPaymentMethod('wallet')}
                className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${paymentMethod === 'wallet'
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]/20 shadow-xs'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 hover:border-[var(--border-accent)]'
                  }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
                      <Wallet size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-main)]">SPACEIN PAY</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-xs">
                          Khuyên dùng • 1 Chạm
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2">
                        <span>Số dư ví:</span>
                        <span className="font-bold text-[var(--text-main)] tabular-nums">
                          {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
                        </span>
                        {hasSufficientBalance ? (
                          <span className="text-[10px] font-semibold text-[var(--status-avail)]">
                            (Đủ số dư)
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-rose-500">
                            (Thiếu {missingAmount.toLocaleString('vi-VN')} ₫)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${paymentMethod === 'wallet'
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border-main)]'
                      }`}
                  >
                    {paymentMethod === 'wallet' && <Check size={12} strokeWidth={3} />}
                  </div>
                </div>

                {/* Inline warning and topup trigger if wallet selected but insufficient balance */}
                {paymentMethod === 'wallet' && !hasSufficientBalance && (
                  <div className="mt-3 pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-amber-500">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>Cần nạp thêm để thanh toán</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsTopupModalOpen(true);
                      }}
                      className="px-3 py-1 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center gap-1 shadow-xs hover:opacity-95 transition-all cursor-pointer"
                    >
                      <PlusCircle size={13} />
                      <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} ₫</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Tùy chọn 2: VNPay Sandbox Option */}
              <div
                onClick={() => setPaymentMethod('vnpay')}
                className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${paymentMethod === 'vnpay'
                    ? 'border-blue-500/80 bg-blue-50/50 dark:bg-blue-950/20 shadow-xs'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 hover:border-[var(--border-accent)]'
                  }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5 shrink-0">
                      <img src="https://sandbox.vnpayment.vn/paymentv2/Images/brands/logo.svg" alt="VNPay" className="w-full h-full object-contain" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                      <span className="font-black text-blue-600 text-[10px]">VNPAY</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-main)]">Cổng thanh toán VNPay</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                          Sandbox
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Thẻ ATM nội địa (NCB) • Quét mã VNPAY-QR
                      </p>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${paymentMethod === 'vnpay'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-[var(--border-main)]'
                      }`}
                  >
                    {paymentMethod === 'vnpay' && <Check size={12} strokeWidth={3} />}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Checkout Summary & Test Sandbox Card (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            {/* Price & Checkout Card */}
            <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-md space-y-5">
              <h3 className="text-sm font-bold text-[var(--text-main)] uppercase tracking-wider text-[var(--text-muted)]">
                Chi tiết thanh toán
              </h3>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Phí giữ chỗ trước</span>
                  <span className="font-medium text-[var(--text-main)]">20.000 đ</span>
                </div>
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Phí đỗ tiêu chuẩn (90p)</span>
                  <span className="font-medium text-[var(--text-main)]">30.000 đ</span>
                </div>
                <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400 font-medium pt-1">
                  <span className="flex items-center gap-1">
                    <Sparkles size={12} /> Ưu đãi đặt trước
                  </span>
                  <span>Miễn phí hủy trong 15p</span>
                </div>

                <div className="pt-3 border-t border-[var(--border-main)] flex justify-between items-baseline">
                  <span className="font-bold text-[var(--text-main)]">Tổng thanh toán</span>
                  <div className="text-right">
                    <div className="text-2xl font-black text-[var(--primary)]">
                      {amount.toLocaleString('vi-VN')} đ
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">(Đã bao gồm thuế & phí)</span>
                  </div>
                </div>
              </div>

              {/* Checkout Button */}
              <div className="pt-2">
                {paymentMethod === 'wallet' ? (
                  hasSufficientBalance ? (
                    <button
                      type="button"
                      disabled={isActionLoading}
                      onClick={handleWalletPay}
                      className="w-full py-3.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isActionLoading ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <>
                          <Wallet size={18} />
                          <span>Thanh toán {amount.toLocaleString('vi-VN')} đ bằng Ví SPACEIN</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsTopupModalOpen(true)}
                      className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                    >
                      <PlusCircle size={18} />
                      <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} đ vào ví</span>
                    </button>
                  )
                ) : (
                  <VnpayCheckoutButton
                    amount={amount}
                    orderReferenceId={bookingReference}
                    orderInfo={`Thanh toan giu cho o ${spotId} tai ${lotName}`}
                    paymentType={PaymentType.SessionFee}
                    redirectAfterSuccess="/history"
                    sourceTitle="Trang đặt chỗ"
                    className="w-full !py-3.5 !rounded-xl !text-base"
                    buttonText={`Thanh toán ${amount.toLocaleString('vi-VN')} đ qua VNPay`}
                  />
                )}
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] pt-1">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>Bảo mật giao dịch bằng chuẩn HMAC-SHA512</span>
              </div>
            </div>

            {/* Sandbox Testing Guide Card (Extremely helpful for quick evaluation) */}
            <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <CreditCard size={14} /> Thông tin Thẻ Test VNPay Sandbox
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                  Ngân hàng NCB
                </span>
              </div>

              <div className="space-y-2 bg-white/70 dark:bg-slate-900/70 p-3 rounded-xl border border-amber-500/20 text-slate-700 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Số thẻ:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">9704198526191432198</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('9704198526191432198', 'Số thẻ')}
                      className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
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
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">123456</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('123456', 'OTP')}
                      className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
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
          </div>
        </div>
      </main>

      {/* Modal nạp tiền trực tiếp tại trang Đặt chỗ */}
      <TopupModal
        isOpen={isTopupModalOpen}
        onClose={() => {
          setIsTopupModalOpen(false);
          fetchWallet();
        }}
        defaultAmount={Math.max(50000, missingAmount)}
      />
    </div>
  );
};

export default BookingPage;
