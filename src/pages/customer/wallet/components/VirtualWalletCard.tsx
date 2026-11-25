import React from 'react';
import { Eye, EyeOff, Lock, Wallet, PlusCircle, ChevronRight } from 'lucide-react';
import { WalletInfo } from '@/domain/entities/wallet.entity';

interface VirtualWalletCardProps {
  wallet: WalletInfo | null;
  isLoading?: boolean;
  onToggleHideBalance: () => void;
  onOpenSettings?: () => void;
  onOpenTopup?: () => void;
  onOpenWithdraw?: () => void;
}

export const VirtualWalletCard: React.FC<VirtualWalletCardProps> = ({
  wallet,
  isLoading = false,
  onToggleHideBalance,
  onOpenSettings,
  onOpenTopup,
  onOpenWithdraw,
}) => {
  if (isLoading || !wallet) {
    return (
      <div className="w-full h-full min-h-[220px] rounded-3xl p-6 bg-[var(--bg-surface-2)] animate-pulse border border-[var(--border-main)] flex flex-col justify-between shadow-xl">
        <div className="flex justify-between items-center">
          <div className="h-6 w-32 bg-[var(--bg-surface-3)] rounded-lg"></div>
          <div className="h-6 w-28 bg-[var(--bg-surface-3)] rounded-full"></div>
        </div>
        <div className="space-y-2">
          <div className="h-10 w-48 bg-[var(--bg-surface-3)] rounded-lg"></div>
          <div className="h-4 w-64 bg-[var(--bg-surface-3)] rounded"></div>
        </div>
        <div className="flex justify-between items-center pt-3 border-t border-[var(--border-main)]">
          <div className="h-4 w-8 bg-[var(--bg-surface-3)] rounded-full"></div>
          <div className="h-8 w-32 bg-[var(--bg-surface-3)] rounded-2xl"></div>
        </div>
      </div>
    );
  }

  const isLowBalance = wallet.balance < wallet.lowBalanceThreshold;
  const isLocked = wallet.status === 'locked';
  const isNoPin = !wallet.hasPin;

  return (
    <div
      className="relative w-full h-full min-h-[220px] rounded-3xl p-5 sm:p-6 text-white shadow-xl shadow-emerald-950/25 flex flex-col justify-between overflow-hidden select-none transition-all group"
      style={{ background: 'var(--wallet-card-bg)' }}
    >
      {/* Top Header: Balance Label & Status Pill */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white/20 border border-white/25 flex items-center justify-center text-white shrink-0 shadow-xs">
            <Wallet size={14} />
          </div>
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white/95">
            SỐ DƯ KHẢ DỤNG
          </span>
        </div>

        {/* Status Pill Badge */}
        <div className="px-3 py-1 rounded-full bg-white/20 border border-white/25 text-white text-[11px] sm:text-xs font-medium flex items-center gap-1.5 backdrop-blur-xs shadow-xs">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isLocked
                ? 'bg-rose-400'
                : isNoPin
                ? 'bg-amber-300 animate-pulse'
                : isLowBalance
                ? 'bg-amber-300'
                : 'bg-emerald-200'
            }`}
          />
          <span>
            {isLocked
              ? 'Ví tạm khóa'
              : isNoPin
              ? 'Chưa đặt mã PIN'
              : isLowBalance
              ? 'Số dư thấp'
              : 'Sẵn sàng thanh toán'}
          </span>
        </div>
      </div>

      {/* Center Hero: Amount & Convenient Eye Toggle Button - Căn giữa card */}
      <div className="relative z-10 my-auto py-2 flex items-center justify-center">
        <div className="flex items-center gap-2.5">
          <div className="flex items-baseline gap-1">
            <span className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight tabular-nums leading-none">
              {wallet.hideBalance ? '••••••••' : wallet.balance.toLocaleString('vi-VN')}
            </span>
            <span className="text-2xl sm:text-3xl font-bold text-white/95 underline decoration-2 underline-offset-4 leading-none">
              đ
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleHideBalance}
            className="text-white/80 hover:text-white transition-colors cursor-pointer p-1.5 rounded-xl hover:bg-white/15 active:scale-95 focus:outline-none focus:ring-1 focus:ring-white/40"
            aria-label={wallet.hideBalance ? 'Hiện số dư ví' : 'Ẩn số dư ví'}
            title={wallet.hideBalance ? 'Hiện số dư ví' : 'Ẩn số dư ví'}
          >
            {wallet.hideBalance ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
      </div>

      {/* Bottom Footer: Action Buttons */}
      <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-end">
        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onOpenTopup && (
            <button
              type="button"
              onClick={onOpenTopup}
              className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-white hover:bg-slate-100 text-emerald-800 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-md shadow-emerald-950/20 transition-all cursor-pointer"
            >
              <PlusCircle size={15} className="text-emerald-700" />
              <span>Nạp tiền ngay</span>
            </button>
          )}

          {onOpenWithdraw && (
            <button
              type="button"
              onClick={onOpenWithdraw}
              className="text-white hover:text-white/80 font-semibold text-xs sm:text-sm flex items-center gap-0.5 transition-colors cursor-pointer px-1 py-1"
            >
              <span>Chuyển / Rút</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Locked Overlay if status === 'locked' */}
      {isLocked && (
        <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center text-white">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 mb-2 shadow-lg">
            <Lock size={24} />
          </div>
          <div className="font-bold text-base text-rose-300">Ví đang tạm khóa</div>
          <p className="text-xs text-white/70 max-w-[260px] mt-1 mb-3">
            Các giao dịch thanh toán và nạp rút bị vô hiệu hóa để bảo đảm an toàn.
          </p>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/20 transition-all cursor-pointer"
            >
              Mở khóa ví
            </button>
          )}
        </div>
      )}
    </div>
  );
};
