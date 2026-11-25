import React from 'react';
import { Landmark, Send, QrCode, Settings } from 'lucide-react';

interface WalletToolsPanelProps {
  onOpenWithdraw: () => void;
  onOpenTransfer: () => void;
  onOpenQr: () => void;
  onOpenSettings: () => void;
  isLocked?: boolean;
}

export const WalletToolsPanel: React.FC<WalletToolsPanelProps> = ({
  onOpenWithdraw,
  onOpenTransfer,
  onOpenQr,
  onOpenSettings,
  isLocked = false,
}) => {
  const tools = [
    {
      id: 'withdraw',
      label: 'Rút tiền',
      description: 'Về tài khoản ngân hàng',
      icon: Landmark,
      onClick: onOpenWithdraw,
      disabled: isLocked,
    },
    {
      id: 'transfer',
      label: 'Chuyển tiền',
      description: 'Tới SĐT / ví bạn bè',
      icon: Send,
      onClick: onOpenTransfer,
      disabled: isLocked,
    },
    {
      id: 'qr',
      label: 'Mã QR Ví',
      description: 'Nhận tiền & thanh toán',
      icon: QrCode,
      onClick: onOpenQr,
      disabled: isLocked,
    },
    {
      id: 'settings',
      label: 'Cài đặt ví',
      description: 'Hạn mức & bảo mật PIN',
      icon: Settings,
      onClick: onOpenSettings,
      disabled: false,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 h-full">
      {tools.map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.id}
            type="button"
            disabled={act.disabled}
            onClick={act.onClick}
            className={`p-4 sm:p-5 rounded-3xl flex flex-col items-center justify-center text-center transition-all duration-200 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[var(--primary)] border bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--primary)] shadow-xs hover:shadow-md hover:scale-[1.01] active:scale-[0.99] h-full ${
              act.disabled ? 'opacity-50 cursor-not-allowed hover:scale-100 hover:border-[var(--border-main)] hover:shadow-none' : ''
            }`}
          >
            {/* Old Icon Style: Squircle with primary color */}
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5 transition-transform duration-200 group-hover:scale-110 bg-[var(--bg-surface-2)] text-[var(--primary)] border border-[var(--border-main)] group-hover:border-[var(--primary)] group-hover:bg-[var(--primary)] group-hover:text-[var(--on-primary)] shadow-xs shrink-0">
              <Icon size={22} />
            </div>

            <span className="font-bold text-xs sm:text-sm text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors tracking-tight">
              {act.label}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 line-clamp-1">
              {act.description}
            </span>
          </button>
        );
      })}
    </div>
  );
};
