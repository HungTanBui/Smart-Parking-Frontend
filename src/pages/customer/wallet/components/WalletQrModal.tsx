import React, { useState, useEffect } from 'react';
import { X, QrCode, Copy, Check, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { WalletInfo } from '@/domain/entities/wallet.entity';
import { WalletQrDto, walletService } from '@/services/api/wallet.service';

interface WalletQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallet: WalletInfo | null;
  userName?: string;
}

export const WalletQrModal: React.FC<WalletQrModalProps> = ({
  isOpen,
  onClose,
  wallet,
  userName = 'Khách hàng SPACEIN',
}) => {
  const [copied, setCopied] = useState(false);
  const [backendQr, setBackendQr] = useState<WalletQrDto | null>(null);

  useEffect(() => {
    if (isOpen) {
      walletService
        .getWalletQr()
        .then((res) => {
          if (res.ok) setBackendQr(res.data);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen || !wallet) return null;

  const qrData = backendQr?.qrData || `SPACEIN-WALLET:${wallet.id}:${wallet.cardNumber.replace(/\s+/g, '')}`;
  const qrUrl = backendQr?.qrUrl || `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrData)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(wallet.cardNumber);
    setCopied(true);
    toast.success('Đã sao chép mã số thẻ ví');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2 text-left">
            <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <QrCode size={18} />
            </div>
            <div>
              <div className="text-sm font-medium text-[var(--text-main)]">Mã QR Định Danh Ví</div>
              <div className="text-[11px] text-[var(--text-muted)]">Quét tại trạm soát vé khi ra vào bãi</div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* QR Code Container */}
        <div className="flex flex-col items-center justify-center p-5 bg-white dark:bg-slate-900 rounded-3xl border border-[var(--border-main)] shadow-inner">
          <div className="w-52 h-52 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-md">
            <img src={qrUrl} alt="Mã QR Ví" className="w-full h-full object-contain" />
          </div>
          <div className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
            {userName} • Hạng {wallet.tier}
          </div>
        </div>

        {/* Card Number display */}
        <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
          <div>
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block">Mã thẻ thành viên</span>
            <span className="font-medium text-sm text-[var(--text-main)]">{wallet.cardNumber}</span>
          </div>

          <button
            onClick={handleCopy}
            className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--primary)] cursor-pointer transition-colors"
            title="Sao chép"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        </div>

        <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-center gap-1.5">
          <ShieldCheck size={14} className="text-[var(--primary)] shrink-0" />
          <span>Mã QR tự động làm mới để chống gian lận &amp; chụp lén</span>
        </div>
      </div>
    </div>
  );
};
