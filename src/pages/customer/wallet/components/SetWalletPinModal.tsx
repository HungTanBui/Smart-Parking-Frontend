import React, { useState } from 'react';
import { X, KeyRound, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

interface SetWalletPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SetWalletPinModal: React.FC<SetWalletPinModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { fetchWallet } = useWalletStore();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (pin.length !== 6 || !/^\d{6}$/.test(pin)) {
      toast.error('Mã PIN phải bao gồm đúng 6 chữ số');
      return;
    }

    if (pin !== confirmPin) {
      toast.error('Mã xác nhận PIN không khớp với mã PIN đã nhập');
      return;
    }

    setIsLoading(true);
    try {
      const res = await walletService.apiSetPin({
        pin,
        confirmPin,
      });

      if (res.success) {
        toast.success('Thiết lập mã PIN ví thành công! Ví của bạn đã được kích hoạt đầy đủ.');
        await fetchWallet({ force: true });
        if (onSuccess) onSuccess();
        handleReset();
      } else {
        toast.error(res.message || 'Thiết lập mã PIN thất bại');
      }
    } catch (err: any) {
      toast.error(err.message || 'Đã có lỗi xảy ra khi cài đặt mã PIN');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
              <KeyRound size={20} />
            </div>
            <div>
              <h3 className="font-medium text-sm text-[var(--text-main)]">Thiết lập mã PIN ví</h3>
              <p className="text-xs text-[var(--text-muted)]">Kích hoạt bảo mật trước khi sử dụng ví</p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="p-1.5 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <ShieldCheck size={16} className="shrink-0 mt-0.5 text-amber-500" />
            <div>
              <span className="font-medium">Yêu cầu bảo mật:</span> Bạn cần thiết lập mã PIN 6 số để xác thực các giao dịch nạp, rút, chuyển tiền và thanh toán hạn mức cao.
            </div>
          </div>

          {/* New PIN */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[var(--text-main)] uppercase tracking-wider">
                Mã PIN mới (6 chữ số)
              </label>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center gap-1 cursor-pointer"
              >
                {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showPin ? 'Ẩn' : 'Hiện'}</span>
              </button>
            </div>
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              autoFocus
              placeholder="••••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full px-4 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-center tracking-[0.5em] text-lg font-semibold text-[var(--text-main)] focus:outline-none tabular-nums placeholder:tracking-normal placeholder:font-normal"
            />
          </div>

          {/* Confirm PIN */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-1.5">
              Xác nhận lại mã PIN
            </label>
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              placeholder="••••••"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full px-4 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-center tracking-[0.5em] text-lg font-semibold text-[var(--text-main)] focus:outline-none tabular-nums placeholder:tracking-normal placeholder:font-normal"
            />
            {confirmPin.length > 0 && pin !== confirmPin && (
              <div className="flex items-center gap-1 text-[11px] font-medium text-rose-500 mt-1.5">
                <AlertCircle size={13} />
                <span>Mã xác nhận không khớp</span>
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading || pin.length !== 6 || pin !== confirmPin}
              className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Đang kích hoạt...' : 'Kích hoạt mã PIN ví'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

