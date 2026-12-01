import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, User, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import { walletService, type WalletRecipientDto } from '@/services/api/wallet.service';
import { WalletPaymentPin } from '@/components/booking/WalletPaymentPin';
import type { WalletTransaction } from '@/domain/entities/wallet.entity';

const recipientPhonePattern = /^\+?\d{8,15}$/;

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({ isOpen, onClose }) => {
  const { wallet, transfer, isActionLoading } = useWalletStore();
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipient, setRecipient] = useState<WalletRecipientDto | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [transferredTx, setTransferredTx] = useState<WalletTransaction | null>(null);

  useEffect(() => {
    if (!isOpen || !recipientPhonePattern.test(recipientPhone)) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await walletService.lookupRecipient(recipientPhone);
        if (cancelled) return;
        if (result.ok) {
          setRecipient(result.data);
        } else {
          setLookupError(result.error.message);
        }
      } catch {
        if (!cancelled) setLookupError('Không thể tra cứu người nhận. Vui lòng thử lại.');
      } finally {
        if (!cancelled) setIsLookingUp(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, recipientPhone]);

  if (!isOpen || !wallet) return null;

  const currentAmount = Number(amountStr.replace(/\D/g, '')) || 0;
  const isSufficient = currentAmount <= wallet.balance;

  const recipientName = recipient?.fullName;

  const handleReviewTransfer = (e: React.FormEvent) => {
    e.preventDefault();

    if (isActionLoading || confirming) return;

    if (!recipientPhonePattern.test(recipientPhone)) {
      toast.error('Vui lòng nhập số điện thoại người nhận hợp lệ');
      return;
    }

    if (!Number.isSafeInteger(currentAmount)) {
      toast.error('Số tiền chuyển không hợp lệ');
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

    if (isLookingUp || !recipient?.isWalletActive) return;

    setConfirming(true);
  };

  const handleTransfer = async (pin: string) => {
    if (!recipient || isActionLoading) return;
    const res = await transfer({
      amount: currentAmount,
      recipientPhone,
      recipientUserId: recipient.userId,
      recipientName: recipient.fullName,
      note: note.trim() || undefined,
      pin,
    });

    if (res.success && res.transaction) {
      setTransferredTx(res.transaction);
      setIsSuccess(true);
      toast.success('Chuyển tiền thành công!');
    } else if (res.error?.code === 'PIN_INVALID') {
      return res.error.message;
    } else {
      toast.error(res.error?.message || 'Chuyển tiền thất bại');
    }
  };

  const handleReset = () => {
    setIsSuccess(false);
    setTransferredTx(null);
    setRecipientPhone('');
    setRecipient(null);
    setLookupError('');
    setIsLookingUp(false);
    setAmountStr('');
    setNote('');
    setConfirming(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div inert={confirming} className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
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
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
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
          <form onSubmit={handleReviewTransfer} className="p-5 space-y-4 overflow-y-auto">
            {/* Balance banner */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Số dư khả dụng:</span>
              <span className="font-semibold text-[var(--status-avail-text)] text-sm tabular-nums">
                {wallet.balance.toLocaleString('vi-VN')} ₫
              </span>
            </div>

            {/* Recipient Phone */}
            <div>
              <label htmlFor="wallet-transfer-phone" className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
                Số điện thoại người nhận
              </label>
              <div className="overflow-hidden rounded-xl border border-[var(--border-main)] focus-within:border-[var(--primary)]">
                <div className="relative">
                  <input
                    id="wallet-transfer-phone"
                    type="tel"
                    required
                    placeholder="VD: 0912 345 678"
                    value={recipientPhone}
                    onChange={(e) => {
                      const phone = e.target.value.replace(/[^\d+]/g, '');
                      if (phone === recipientPhone) return;
                      setRecipientPhone(phone);
                      setRecipient(null);
                      setLookupError('');
                      setIsLookingUp(recipientPhonePattern.test(phone));
                    }}
                    className="w-full pl-10 pr-4 py-2.5 bg-[var(--bg-surface-2)] text-sm font-medium text-[var(--text-main)] focus:outline-none"
                  />
                  <User size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>
                {recipient?.isWalletActive && !isLookingUp && (
                  <p role="status" className="break-words border-t border-[var(--border-main)] py-2.5 pl-10 pr-4 text-sm font-normal text-[var(--text-main)]">
                    Người nhận: {recipientName}
                  </p>
                )}
              </div>
              {isLookingUp && (
                <div className="text-[11px] text-[var(--text-muted)] mt-1 animate-pulse">
                  Đang tra cứu tài khoản SPACEIN...
                </div>
              )}
              {(lookupError || recipient?.isWalletActive === false) && (
                <p role="alert" className="mt-1 text-xs text-[var(--danger-text)]">
                  {lookupError || 'Ví của người nhận đang bị khóa.'}
                </p>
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

            {/* Submit button */}
            <button
              type="submit"
              disabled={isActionLoading || isLookingUp || !recipient?.isWalletActive || currentAmount < 10000 || !isSufficient}
              className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isActionLoading ? 'Đang chuyển...' : 'Tiếp tục'}
            </button>
          </form>
        )}
      </div>
      {confirming && recipient && createPortal(
        <WalletPaymentPin
          amount={currentAmount}
          transferRecipient={recipient.fullName + ' · ' + recipientPhone}
          onClose={() => setConfirming(false)}
          onConfirm={handleTransfer}
        />,
        document.body,
      )}
    </div>
  );
};
