import React, { useState } from 'react';
import {
  X,
  Gift,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Wallet,
  ArrowRight,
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
  bonusVnd: number;
  valueText: string;
  badge: string;
}

const REWARD_PACKAGES: RewardOption[] = [
  {
    id: 'redeem-100',
    title: 'Đổi 10.000 đ vào Ví SPACEIN',
    description: 'Quy đổi 100 điểm thưởng thành 10.000 đ số dư khả dụng trong ví',
    pointsCost: 100,
    bonusVnd: 10000,
    valueText: '10.000 đ',
    badge: 'Khởi đầu',
  },
  {
    id: 'redeem-200',
    title: 'Đổi 20.000 đ vào Ví SPACEIN',
    description: 'Quy đổi 200 điểm thưởng thành 20.000 đ dùng thanh toán gửi xe & vé tháng',
    pointsCost: 200,
    bonusVnd: 20000,
    valueText: '20.000 đ',
    badge: 'Phổ biến nhất',
  },
  {
    id: 'redeem-500',
    title: 'Đổi 50.000 đ vào Ví SPACEIN',
    description: 'Quy đổi 500 điểm thưởng thành 50.000 đ vào số dư ví ngay lập tức',
    pointsCost: 500,
    bonusVnd: 50000,
    valueText: '50.000 đ',
    badge: 'Tiết kiệm',
  },
  {
    id: 'redeem-1000',
    title: 'Đổi 100.000 đ vào Ví SPACEIN',
    description: 'Quy đổi 1.000 điểm thưởng thành 100.000 đ cộng trực tiếp vào ví',
    pointsCost: 1000,
    bonusVnd: 100000,
    valueText: '100.000 đ',
    badge: 'Giá trị cao',
  },
];

export const RedeemConfirmModal: React.FC<RedeemConfirmModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { wallet, redeemPoints, isActionLoading, error } = useWalletStore();
  const [selectedReward, setSelectedReward] = useState<RewardOption | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [successReward, setSuccessReward] = useState<RewardOption | null>(null);

  if (!isOpen) return null;

  const currentPoints = wallet?.points ?? 0;

  const handleSelectReward = (reward: RewardOption) => {
    if (currentPoints < reward.pointsCost) {
      toast.error('Số điểm tích lũy của bạn không đủ để đổi gói này.');
      return;
    }
    setSelectedReward(reward);
    setIsConfirming(true);
  };

  const handleConfirmRedeem = async () => {
    if (!selectedReward) return;

    const ok = await redeemPoints(selectedReward.pointsCost);
    if (ok) {
      toast.success(`Đã đổi ${selectedReward.pointsCost} điểm nhận ${selectedReward.valueText} vào ví!`);
      setSuccessReward(selectedReward);
      setIsConfirming(false);
    } else {
      toast.error(error || 'Quy đổi điểm thưởng thất bại.');
    }
  };

  const handleResetAndClose = () => {
    setSelectedReward(null);
    setIsConfirming(false);
    setSuccessReward(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="redeem-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6 shadow-2xl text-[var(--text-main)] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)]">
              <Gift size={20} />
            </div>
            <div>
              <h3 id="redeem-modal-title" className="font-semibold text-base text-[var(--text-main)]">
                Đổi ưu đãi điểm thưởng
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Tỷ lệ: 100 điểm = 10.000 đ • Hiện có:{' '}
                <strong className="text-[var(--primary)] tabular-nums">
                  {currentPoints.toLocaleString('vi-VN')} pts
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-2 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {successReward ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div>
              <h4 className="font-semibold text-base text-[var(--text-main)]">Quy đổi điểm thành công!</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Đã cộng <strong className="text-emerald-500">{successReward.valueText}</strong> vào số dư Ví SPACEIN của bạn.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-full py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-sm font-semibold cursor-pointer"
            >
              Hoàn tất
            </button>
          </div>
        ) : isConfirming && selectedReward ? (
          <div className="py-5 space-y-4">
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
              <AlertCircle size={20} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-semibold text-sm text-[var(--text-main)]">Xác nhận đổi ưu đãi</h4>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Bạn có chắc chắn muốn dùng{' '}
                  <strong className="text-[var(--text-main)] tabular-nums">
                    {selectedReward.pointsCost} điểm
                  </strong>{' '}
                  để nhận <strong className="text-[var(--primary)]">{selectedReward.valueText}</strong> vào Ví SPACEIN?
                </p>
              </div>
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
          <div className="py-4 space-y-2.5 overflow-y-auto">
            {REWARD_PACKAGES.map((reward) => {
              const canAfford = currentPoints >= reward.pointsCost;
              return (
                <button
                  key={reward.id}
                  type="button"
                  onClick={() => handleSelectReward(reward)}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    canAfford
                      ? 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--primary)]'
                      : 'bg-[var(--bg-surface-2)]/50 border-[var(--border-main)] opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                      <Wallet size={18} />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm">{reward.title}</span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--primary)]/15 text-[var(--primary)] inline-flex items-center gap-0.5">
                          <Sparkles size={10} /> {reward.badge}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">{reward.description}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs font-bold text-[var(--primary)] tabular-nums">
                      {reward.pointsCost} pts
                    </span>
                    <ArrowRight size={14} className="text-[var(--text-muted)]" />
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
