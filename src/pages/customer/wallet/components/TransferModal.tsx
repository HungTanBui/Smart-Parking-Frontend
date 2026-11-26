import React, { useState, useEffect } from 'react';
import { X, Send, User, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import { walletService } from '@/services/api/wallet.service';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({ isOpen, onClose }) => {
  const { wallet, transfer, isActionLoading } = useWalletStore();
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [transferredTx, setTransferredTx] = useState<any>(null);

  useEffect(() => {
    const cleanPhone = recipientPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setIsLookingUp(false);
      setRecipientName('');
      return;
    }
    let cancelled = false;
    setIsLookingUp(true);
    const timer = window.setTimeout(() => {
      walletService
        .lookupRecipient(cleanPhone)
        .then((res) => {
          if (cancelled) return;
          setIsLookingUp(false);
          if (res.ok) {
            setRecipientName(res.data.fullName);
          } else {
            setRecipientName('');
          }
        })
        .catch(() => {
          if (cancelled) return;
          setIsLookingUp(false);
          setRecipientName('');
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [recipientPhone]);

  if (!isOpen || !wallet) return null;

  const currentAmount = Number(amountStr.replace(/\D/g, '')) || 0;
  const isSufficient = currentAmount <= wallet.balance;

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!recipientPhone.trim() || recipientPhone.length < 9) {
      toast.error('Vui lòng nhập số điện thoại người nhận hợp lệ');
      return;
    }

    if (currentAmount < 10000) {
      toast.error('Số tiền chuyển tối thiểu là 10.000 ₫');
      return;
    }

    if (!isSufficient) {
      toast.error('Số dư ví không đủ để thực hiện chuyển tiền');
      return;
    }

    const res = await transfer({
      amount: currentAmount,
      recipientPhone,
      recipientName: recipientName || 'Hội viên SPACEIN',
      note: note.trim() || undefined,
      pin,
    });

    if (res.success && res.transaction) {
      setTransferredTx(res.transaction);
      setIsSuccess(true);
      toast.success('Chuyển tiền thành công!');
    } else {
      toast.error(res.error?.message || 'Chuyển tiền thất bại');
    }
  };

  const handleReset = () => {
    setIsSuccess(false);
    setTransferredTx(null);
    setRecipientPhone('');
    setRecipientName('');
    setAmountStr('');
    setNote('');
    setPin('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-500">
              <Send size={18} />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[var(--text-main)]">Chuyển tiền ví SPACEIN</h3>
              <p className="text-xs text-[var(--text-muted)]">Miễn phí chuyển tức thì 24/7</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Đóng"
            className="p-1.5 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {isSuccess ? (
          /* Success Screen */
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle2 size={36} />
            </div>
            <div>
              <h4 className="font-semibold text-base text-[var(--text-main)]">Chuyển tiền thành công!</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Đã chuyển đến {recipientName ? `${recipientName} (${recipientPhone})` : recipientPhone}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs text-left space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Số tiền đã chuyển:</span>
                <span className="font-semibold text-[var(--text-main)] text-sm tabular-nums">
                  {transferredTx?.amount ? Math.abs(transferredTx.amount).toLocaleString('vi-VN') : currentAmount.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Mã giao dịch:</span>
                <span className="font-medium text-[var(--text-main)]">{transferredTx?.code}</span>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="w-full py-3 rounded-2xl bg-[var(--primary)] text-[var(--on-primary)] font-medium text-sm shadow-md cursor-pointer"
            >
              Hoàn tất
            </button>
          </div>
        ) : (
          /* Transfer Form */
          <form onSubmit={handleTransfer} className="p-5 space-y-4 overflow-y-auto">
            {/* Balance banner */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Số dư khả dụng:</span>
              <span className="font-semibold text-[var(--status-avail-text)] text-sm tabular-nums">
                {wallet.balance.toLocaleString('vi-VN')} ₫
              </span>
            </div>

            {/* Recipient Phone */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
                Số điện thoại người nhận
              </label>
              <div className="relative">
                <input
                  type="tel"
                  required
                  placeholder="VD: 0912 345 678"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-sm font-medium text-[var(--text-main)] focus:outline-none"
                />
                <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
              {isLookingUp && (
                <div className="text-[11px] text-[var(--text-muted)] mt-1 animate-pulse">
                  Đang tra cứu tài khoản SPACEIN...
                </div>
              )}
              {recipientName && !isLookingUp && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-1.5 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>Người nhận: <strong>{recipientName}</strong></span>
                </div>
              )}
            </div>

            {/* Amount */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
                Số tiền chuyển (Tối thiểu 10.000 ₫)
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="VD: 50.000"
                  value={amountStr}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    setAmountStr(val ? Number(val).toLocaleString('vi-VN') : '');
                  }}
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-sm font-semibold text-[var(--text-main)] focus:outline-none tabular-nums"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-[var(--text-muted)]">
                  ₫
                </span>
              </div>
              {!isSufficient && currentAmount > 0 && (
                <div className="flex items-center gap-1 text-[11px] font-medium text-rose-500 mt-1">
                  <AlertCircle size={12} />
                  <span>Số tiền chuyển vượt quá số dư ví</span>
                </div>
              )}
            </div>

            {/* Note */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
                Lời nhắn (Tùy chọn)
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder="VD: Gửi tiền đỗ xe hôm nay"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-4 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-xs text-[var(--text-main)] focus:outline-none"
              />
            </div>

            {/* PIN */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
                Mã PIN ví (6 số)
              </label>
              <input
                type="password"
                maxLength={6}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-center tracking-widest text-sm font-medium text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            {/* Submit button */}
            <button
              type="submit"
              disabled={isActionLoading || currentAmount < 10000 || !isSufficient}
              className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isActionLoading ? 'Đang chuyển...' : 'Xác nhận chuyển tiền'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
