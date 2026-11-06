import React from 'react';
import { PlusCircle, Landmark, QrCode, SlidersHorizontal } from 'lucide-react';

interface QuickActionButtonsProps {
  onOpenTopup: () => void;
  onOpenWithdraw: () => void;
  onOpenQr: () => void;
  onOpenSettings: () => void;
  isLocked?: boolean;
}

export const QuickActionButtons: React.FC<QuickActionButtonsProps> = ({
  onOpenTopup,
  onOpenWithdraw,
  onOpenQr,
  onOpenSettings,
  isLocked = false,
}) => {
  const actions = [
    {
      id: 'topup',
      label: 'Nạp tiền',
      description: 'Cộng số dư tức thì',
      icon: PlusCircle,
      primary: true,
      onClick: onOpenTopup,
      disabled: false,
    },
    {
      id: 'withdraw',
      label: 'Rút tiền',
      description: 'Về tài khoản ngân hàng',
      icon: Landmark,
      primary: false,
      onClick: onOpenWithdraw,
      disabled: isLocked,
    },
    {
      id: 'qr',
      label: 'Mã QR Ví',
      description: 'Quét tại trạm soát vé',
      icon: QrCode,
      primary: false,
      onClick: onOpenQr,
      disabled: isLocked,
    },
    {
      id: 'settings',
      label: 'Cài đặt ví',
      description: 'Hạn mức & bảo mật',
      icon: SlidersHorizontal,
      primary: false,
      onClick: onOpenSettings,
      disabled: false,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.id}
            type="button"
            disabled={act.disabled}
            onClick={act.onClick}
            className={`p-3.5 sm:p-4 rounded-2xl flex flex-col items-center text-center transition-all duration-200 cursor-pointer min-h-[52px] group focus:outline-none focus:ring-2 focus:ring-[var(--primary)] border ${
              act.primary
                ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] border-[var(--primary)] shadow-md shadow-[var(--primary-glow)] hover:scale-[1.02] active:scale-[0.98]'
                : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)] shadow-sm hover:scale-[1.01] active:scale-[0.99]'
            } ${act.disabled ? 'opacity-50 cursor-not-allowed hover:scale-100' : ''}`}
          >
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-2 transition-transform group-hover:scale-110 ${
                act.primary
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--primary)] border border-[var(--border-main)]'
              }`}
            >
              <Icon size={22} />
            </div>

            <span className="font-bold text-xs sm:text-sm tracking-tight">{act.label}</span>
            <span
              className={`text-[11px] mt-0.5 line-clamp-1 ${
                act.primary ? 'text-white/80' : 'text-[var(--text-muted)]'
              }`}
            >
              {act.description}
            </span>
          </button>
        );
      })}
    </div>
  );
};

