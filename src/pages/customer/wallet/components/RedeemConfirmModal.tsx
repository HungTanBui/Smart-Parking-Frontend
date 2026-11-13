import React, { useState } from 'react';
import {
  X,
  Gift,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Ticket,
  Wallet,
  ArrowRight,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';

interface RedeemConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RewardOption {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  type: 'voucher' | 'balance';
  valueText: string;
  badge: string;
}

const REWARDS: RewardOption[] = [
  {
    id: 'park20k',
    title: 'Voucher giảm 20.000 đ đỗ xe',
    description: 'Áp dụng cho mọi bãi đỗ xe thuộc hệ thống SPACEIN',
    pointsCost: 200,
    type: 'voucher',
    valueText: '20.000 đ',
    badge: 'Phổ biến nhất',
  },
  {
    id: 'park50k',
    title: 'Voucher giảm 50.000 đ đỗ xe',
    description: 'Áp dụng cho vé ngày hoặc lượt đỗ từ 3 giờ trở lên',
    pointsCost: 500,
    type: 'voucher',
    valueText: '50.000 đ',
    badge: 'Tiết kiệm cao',
  },
  {
    id: 'wallet100k',
    title: 'Nạp 100.000 đ vào Ví SPACEIN',
    description: 'Cộng trực tiếp vào số dư khả dụng dùng thanh toán mọi dịch vụ',
    pointsCost: 1000,
    type: 'balance',
    valueText: '100.000 đ',
    badge: 'Quy đổi tiền mặt',
  },
];

export const RedeemConfirmModal: React.FC<RedeemConfirmModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { wallet, redeemReward, isActionLoading } = useWalletStore();
  const [selectedReward, setSelectedReward] = useState<RewardOption | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [successResult, setSuccessResult] = useState<{ voucherCode?: string; reward: RewardOption } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const currentPoints = wallet?.points ?? 0;

  const handleSelectReward = (reward: RewardOption) => {
    if (currentPoints < reward.pointsCost) {
      toast.error('Số điểm tích lũy của bạn không đủ để đổi ưu đãi này.');
      return;
    }
    setSelectedReward(reward);
    setIsConfirming(true);
  };

  const handleConfirmRedeem = async () => {
    if (!selectedReward) return;

    const res = await redeemReward({
      id: selectedReward.id,
      title: selectedReward.title,
      points: selectedReward.pointsCost,
    });

    if (res.success) {
      toast.success(`Đổi thành công ${selectedReward.title}!`);
      setSuccessResult({
        voucherCode: res.voucherCode,
        reward: selectedReward,
      });
      setIsConfirming(false);
    } else {
      toast.error(res.error || 'Đổi ưu đãi thất bại, vui lòng thử lại.');
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success('Đã sao chép mã ưu đãi!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClose = () => {
    setSelectedReward(null);
    setIsConfirming(false);
    setSuccessResult(null);
    setCopied(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="redeem-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6 shadow-2xl text-[var(--text-main)]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-xs">
              <Gift size={20} />
            </div>
            <div>
              <h2 id="redeem-modal-title" className="text-sm sm:text-base font-medium text-[var(--text-main)]">
                Đổi ưu đãi điểm thưởng
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Dùng điểm tích lũy SPACEIN Points nhận voucher &amp; quà tặng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Success View */}
        {successResult ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h3 className="text-base font-medium text-[var(--text-main)]">
                Đổi ưu đãi thành công!
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                Bạn đã đổi thành công <span className="font-medium text-[var(--text-main)]">{successResult.reward.title}</span>
              </p>
            </div>

            {successResult.voucherCode && (
              <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] max-w-xs mx-auto">
                <span className="text-[11px] text-[var(--text-muted)] block mb-1">Mã ưu đãi của bạn</span>
                <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-3 py-2 rounded-xl border border-[var(--border-main)]">
                  <span className="font-semibold text-sm sm:text-sm text-[var(--primary)] tracking-wider">
                    {successResult.voucherCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(successResult.voucherCode!)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors cursor-pointer"
                    title="Sao chép mã"
                  >
                    {copied ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-sm transition-all cursor-pointer shadow-md"
            >
              Hoàn tất
            </button>
          </div>
        ) : isConfirming && selectedReward ? (
          /* Confirmation Dialog Step */
          <div className="py-4 space-y-4">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
              <AlertCircle size={20} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">
                <span className="font-medium block mb-1">Xác nhận đổi ưu đãi</span>
                Bạn có chắc chắn muốn dùng <span className="font-medium text-amber-500">{selectedReward.pointsCost} điểm</span> để đổi{' '}
                <span className="font-medium">{selectedReward.title}</span> không? Điểm sau khi đổi sẽ được trừ trực tiếp vào số dư điểm thưởng và không hoàn lại.
              </div>
            </div>

            {/* Summary calculation card */}
            <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2 text-xs">
              <div className="flex justify-between items-center text-[var(--text-muted)]">
                <span>Số điểm hiện tại:</span>
                <span className="font-medium text-[var(--text-main)] tabular-nums">{currentPoints.toLocaleString('vi-VN')} pts</span>
              </div>
              <div className="flex justify-between items-center text-rose-500 font-medium">
                <span>Điểm trừ để đổi quà:</span>
                <span className="tabular-nums">-{selectedReward.pointsCost.toLocaleString('vi-VN')} pts</span>
              </div>
              <div className="pt-2 border-t border-[var(--border-main)] flex justify-between items-center font-medium text-[var(--text-main)]">
                <span>Điểm còn lại sau đổi:</span>
                <span className="text-amber-500 tabular-nums">{(currentPoints - selectedReward.pointsCost).toLocaleString('vi-VN')} pts</span>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirming(false)}
                disabled={isActionLoading}
                className="flex-1 py-2.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] font-medium text-xs sm:text-sm transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmRedeem}
                disabled={isActionLoading}
                className="flex-1 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-white font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isActionLoading ? 'Đang xử lý...' : 'Xác nhận đổi'}
              </button>
            </div>
          </div>
        ) : (
          /* Selection Step */
          <div className="py-4 space-y-4">
            {/* User points bar */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-[var(--bg-surface-2)] to-emerald-500/10 border border-amber-500/25 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-amber-500" />
                <span className="text-xs text-[var(--text-muted)] font-medium">Điểm hiện có của bạn:</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-base font-semibold text-[var(--text-main)] tabular-nums">{currentPoints.toLocaleString('vi-VN')}</span>
                <span className="text-xs font-medium text-amber-500">pts</span>
              </div>
            </div>

            {/* Rewards list */}
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {REWARDS.map((item) => {
                const canAfford = currentPoints >= item.pointsCost;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 ${canAfford
                        ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-amber-500/50 shadow-xs'
                        : 'bg-[var(--bg-surface-2)]/50 border-[var(--border-main)] opacity-60'
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
                        {item.type === 'voucher' ? <Ticket size={20} /> : <Wallet size={20} />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-xs sm:text-sm text-[var(--text-main)]">
                            {item.title}
                          </span>

                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectReward(item)}
                      disabled={!canAfford}
                      className={`shrink-0 px-3 py-1.5 rounded-xl font-medium text-xs flex items-center gap-1 transition-all cursor-pointer ${canAfford
                          ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                          : 'bg-slate-500/20 text-[var(--text-muted)] cursor-not-allowed'
                        }`}
                    >
                      <span>{item.pointsCost} pts</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

