import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Gift,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  TicketPercent,
  ArrowRight,
  Copy,
  Check,
  Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import type { LoyaltyVoucherPackage, RedeemedVoucher } from '@/domain/entities/wallet.entity';
import { LOYALTY_VOUCHER_PACKAGES } from '../mockParkingVouchers';

interface RedeemConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVouchers?: () => void;
}

export const RedeemConfirmModal: React.FC<RedeemConfirmModalProps> = ({
  isOpen,
  onClose,
  onOpenVouchers,
}) => {
  const navigate = useNavigate();
  const { wallet, redeemVoucher, isActionLoading, error } = useWalletStore();
  const [selectedPackage, setSelectedPackage] = useState<LoyaltyVoucherPackage | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [issuedVoucher, setIssuedVoucher] = useState<RedeemedVoucher | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const currentPoints = wallet?.points ?? 0;
  const currentTier = wallet?.tier || 'Standard';

  const handleSelectPackage = (pkg: LoyaltyVoucherPackage) => {
    if (currentPoints < pkg.pointsCost) {
      toast.error(
        `Bạn cần thêm ${(pkg.pointsCost - currentPoints).toLocaleString('vi-VN')} điểm để đổi voucher này.`
      );
      return;
    }
    setSelectedPackage(pkg);
    setIsConfirming(true);
  };

  const handleConfirmRedeem = async () => {
    if (!selectedPackage) return;

    const res = await redeemVoucher({
      voucherAmount: selectedPackage.discountAmount,
      tierKey: selectedPackage.tierKey,
    });

    if (res.success && res.voucher) {
      toast.success(
        `Đã đổi ${selectedPackage.pointsCost} điểm lấy ${selectedPackage.title} (${res.voucher.code})!`
      );
      setIssuedVoucher(res.voucher);
      setIsConfirming(false);
    } else {
      toast.error(res.error || error || 'Đổi voucher thất bại.');
    }
  };

  const handleCopyVoucherCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success(`Đã sao chép mã ${code}`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error('Không thể sao chép tự động. Vui lòng chọn mã thủ công.');
    }
  };

  const handleResetAndClose = () => {
    setSelectedPackage(null);
    setIsConfirming(false);
    setIssuedVoucher(null);
    setCopiedCode(false);
    onClose();
  };

  const handleViewVouchers = () => {
    handleResetAndClose();
    onOpenVouchers?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="redeem-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6 shadow-2xl text-[var(--text-main)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)]">
              <Gift size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="redeem-modal-title" className="font-semibold text-base text-[var(--text-main)]">
                  Đổi điểm lấy Voucher
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                  Hạng {currentTier}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Điểm khả dụng:{' '}
                <strong className="text-[var(--primary)] tabular-nums">
                  {currentPoints.toLocaleString('vi-VN')} pts
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Đóng"
            className="p-2 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {issuedVoucher ? (
          <div className="py-5 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold text-base text-[var(--text-main)]">
                Đổi voucher thành công!
              </h4>
              <p className="text-xs text-[var(--text-muted)]">
                Voucher <strong className="text-[var(--primary)]">{issuedVoucher.title}</strong> đã được thêm vào Kho Voucher của tài khoản.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3 text-left">
              <div className="min-w-0">
                <span className="text-[11px] text-[var(--text-muted)] block">Mã voucher của bạn</span>
                <span className="text-base font-bold text-[var(--primary)] tracking-wide tabular-nums">
                  {issuedVoucher.code}
                </span>
                <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">
                  Đơn từ {issuedVoucher.minOrderAmount.toLocaleString('vi-VN')} ₫ • HSD:{' '}
                  {new Date(issuedVoucher.expiresAt).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyVoucherCode(issuedVoucher.code)}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] border border-[var(--border-main)] text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
              >
                {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedCode ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>

            <div className="flex gap-2.5">
              {onOpenVouchers ? (
                <button
                  type="button"
                  onClick={handleViewVouchers}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Xem Kho Voucher
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleResetAndClose();
                  navigate('/find');
                }}
                className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Đặt chỗ ngay
              </button>
            </div>
          </div>
        ) : isConfirming && selectedPackage ? (
          <div className="py-5 space-y-4">
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                <TicketPercent size={20} />
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="font-semibold text-sm text-[var(--text-main)]">Xác nhận đổi voucher</h4>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Dùng <strong className="text-[var(--text-main)] tabular-nums">{selectedPackage.pointsCost} điểm</strong> để nhận{' '}
                  <strong className="text-[var(--primary)]">{selectedPackage.title}</strong>.
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {selectedPackage.minOrderText} • Hiệu lực {selectedPackage.validityDays} ngày
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Điểm khả dụng hiện tại</span>
                <span className="font-semibold tabular-nums">{currentPoints.toLocaleString('vi-VN')} pts</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Điểm quy đổi</span>
                <span className="font-semibold text-rose-500 tabular-nums">
                  -{selectedPackage.pointsCost.toLocaleString('vi-VN')} pts
                </span>
              </div>
              <div className="pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between">
                <span className="font-medium text-[var(--text-main)]">Điểm còn lại</span>
                <span className="font-bold text-[var(--primary)] tabular-nums">
                  {(currentPoints - selectedPackage.pointsCost).toLocaleString('vi-VN')} pts
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-[var(--text-muted)] px-1">
              <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
              <span>Voucher chỉ dùng để giảm giá khi đặt chỗ, không quy đổi thành tiền mặt. Điểm xét hạng thẻ vẫn được giữ nguyên.</span>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={isActionLoading}
                onClick={() => setIsConfirming(false)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-sm font-medium cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isActionLoading}
                onClick={handleConfirmRedeem}
                className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {isActionLoading ? 'Đang xử lý...' : 'Xác nhận đổi'}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-4 space-y-3 overflow-y-auto">
            <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--primary)]/8 border border-[var(--primary)]/20 text-[11px] text-[var(--text-muted)] leading-relaxed">
              Tỷ lệ quy đổi: <strong className="text-[var(--text-main)]">10 điểm = 1.000 ₫</strong> giá trị voucher • Hạn dùng 30 ngày • Giữ nguyên điểm xét hạng thẻ.
            </div>

            {LOYALTY_VOUCHER_PACKAGES.map((pkg) => {
              const canAfford = currentPoints >= pkg.pointsCost;
              const missingPoints = Math.max(0, pkg.pointsCost - currentPoints);
              return (
                <button
                  key={pkg.tierKey}
                  type="button"
                  onClick={() => handleSelectPackage(pkg)}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    canAfford
                      ? 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--primary)]'
                      : 'bg-[var(--bg-surface-2)]/50 border-[var(--border-main)] opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                      <TicketPercent size={19} />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm text-[var(--text-main)]">
                          {pkg.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--primary)]/15 text-[var(--primary)] inline-flex items-center gap-0.5">
                          <Sparkles size={10} /> {pkg.badge}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-snug">{pkg.description}</p>
                      <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} /> HSD {pkg.validityDays} ngày
                        </span>
                        <span>•</span>
                        <span>{pkg.minOrderText}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className="px-2.5 py-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs font-bold text-[var(--primary)] tabular-nums inline-flex items-center gap-1">
                      <span>{pkg.pointsCost} pts</span>
                      <ArrowRight size={13} />
                    </span>
                    {!canAfford && (
                      <span className="text-[10px] text-rose-500 font-medium tabular-nums">
                        Thiếu {missingPoints.toLocaleString('vi-VN')} pts
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
