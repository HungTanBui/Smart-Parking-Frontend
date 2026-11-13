import React, { useRef, useState } from 'react';
import { X, SlidersHorizontal, Lock, Unlock, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import { ForgotWalletPinForm } from './ForgotWalletPinForm';

interface WalletSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WalletSettingsModal: React.FC<WalletSettingsModalProps> = ({ isOpen, onClose }) => {
  const { wallet, toggleLockWallet, setLowBalanceThreshold, setLimits, isActionLoading } = useWalletStore();

  const [threshold, setThreshold] = useState<number>(wallet?.lowBalanceThreshold ?? 50000);
  const [perTxnLimit, setPerTxnLimit] = useState<number>(wallet?.limits?.perTransaction ?? 1000000);
  const [perDayLimit, setPerDayLimit] = useState<number>(wallet?.limits?.perDay ?? 5000000);
  const [unlockPin, setUnlockPin] = useState('');
  const [isForgotPinOpen, setIsForgotPinOpen] = useState(false);
  const forgotPinButtonRef = useRef<HTMLButtonElement>(null);

  if (!isOpen || !wallet) return null;

  const isLocked = wallet.status === 'locked';

  const handleSaveSettings = async () => {
    await setLowBalanceThreshold(threshold);
    await setLimits({ perTransaction: perTxnLimit, perDay: perDayLimit });
    toast.success('Đã cập nhật cài đặt bảo mật và hạn mức ví!');
    onClose();
  };

  const closeForgotPin = () => {
    setIsForgotPinOpen(false);
    // The form unmounts, so put focus back on the button that opened it.
    setTimeout(() => forgotPinButtonRef.current?.focus());
  };

  const handleToggleLock = async () => {
    // A wallet without a PIN has nothing to guess, so the backend unlocks it without one.
    if (isLocked && wallet.hasPin && !/^\d{6}$/.test(unlockPin)) {
      toast.error('Vui lòng nhập mã PIN 6 số để mở khóa ví.');
      return;
    }
    const ok = await toggleLockWallet(!isLocked, isLocked ? unlockPin : undefined);
    setUnlockPin('');
    if (ok) {
      toast.info(isLocked ? 'Đã mở khóa SPACEIN PAY.' : 'Đã tạm khóa SPACEIN PAY.');
    } else if (useWalletStore.getState().lockErrorCode === 'WALLET_LOCKED') {
      // Too many wrong PINs: only forgot-PIN can reopen the wallet, so take the user straight there.
      toast.error(useWalletStore.getState().error || 'Ví bị khóa do nhập sai mã PIN quá số lần cho phép.');
      setIsForgotPinOpen(true);
    } else {
      toast.error(
        useWalletStore.getState().error ||
          'Không đổi được trạng thái ví. Nếu ví bị khóa do nhập sai PIN, hãy dùng chức năng quên PIN.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <SlidersHorizontal size={20} />
            </div>
            <div>
              <h3 className="font-medium text-sm text-[var(--text-main)]">Cài đặt &amp; Hạn mức Ví</h3>
              <p className="text-xs text-[var(--text-muted)]">Bảo mật giao dịch, kiểm soát chi tiêu &amp; cảnh báo</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Tạm khóa / Mở khóa ví */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${isLocked ? 'bg-rose-500/15 text-rose-500' : 'bg-emerald-500/15 text-emerald-500'
                  }`}
              >
                {isLocked ? <Lock size={20} /> : <Unlock size={20} />}
              </div>
              <div>
                <div className="font-medium text-sm text-[var(--text-main)]">
                  {isLocked ? 'Trạng thái: Đang tạm khóa' : 'Trạng thái: Đang hoạt động'}
                </div>
                <div className="text-[var(--text-muted)] mt-0.5">
                  {isLocked ? 'Các giao dịch bị tạm ngưng' : 'Thanh toán &amp; nạp rút bình thường'}
                </div>
              </div>
            </div>

            {isLocked && (
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={unlockPin}
                onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN 6 số"
                aria-label="Mã PIN để mở khóa ví"
                className="w-24 px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-center font-medium text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
              />
            )}
            <button
              type="button"
              disabled={isActionLoading}
              onClick={handleToggleLock}
              className={`px-3 py-1.5 rounded-xl font-medium cursor-pointer transition-colors ${isLocked
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                  : 'bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 border border-rose-500/30'
                }`}
            >
              {isLocked ? 'Mở khóa' : 'Tạm khóa'}
            </button>
          </div>

          {wallet.hasPin &&
            (isForgotPinOpen ? (
              <ForgotWalletPinForm onDone={closeForgotPin} onCancel={closeForgotPin} />
            ) : (
              <button
                ref={forgotPinButtonRef}
                type="button"
                onClick={() => setIsForgotPinOpen(true)}
                className="font-medium text-[var(--primary)] underline underline-offset-2 cursor-pointer"
              >
                {isLocked ? 'Quên mã PIN? Đặt lại để mở khóa ví' : 'Quên mã PIN?'}
              </button>
            ))}

          {/* Ngưỡng cảnh báo số dư thấp */}
          <div>
            <label className="block font-medium text-[var(--text-main)] uppercase tracking-wider mb-2">
              Ngưỡng cảnh báo số dư thấp
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[30000, 50000, 100000].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setThreshold(t)}
                  className={`py-2 px-3 rounded-xl border text-center font-medium cursor-pointer transition-all tabular-nums ${threshold === t
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
                    }`}
                >
                  {t.toLocaleString('vi-VN')} ₫
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
              Hệ thống sẽ hiển thị biểu tượng nhắc nhở trên Header khi số dư thấp hơn ngưỡng này.
            </p>
          </div>

          {/* Hạn mức mỗi giao dịch */}
          <div>
            <label className="block font-medium text-[var(--text-main)] uppercase tracking-wider mb-2">
              Hạn mức thanh toán không cần PIN
            </label>
            <select
              value={perTxnLimit}
              onChange={(e) => setPerTxnLimit(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-medium text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            >
              <option value={500000}>500.000 ₫ / giao dịch</option>
              <option value={1000000}>1.000.000 ₫ / giao dịch (Khuyên dùng)</option>
              <option value={2000000}>2.000.000 ₫ / giao dịch</option>
            </select>
            <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
              Giao dịch vượt quá số tiền này sẽ yêu cầu nhập mã PIN bảo mật 6 số.
            </p>
          </div>

          {/* Hạn mức chi tiêu ngày */}
          <div>
            <label className="block font-medium text-[var(--text-main)] uppercase tracking-wider mb-2">
              Hạn mức chi tiêu tối đa trong 1 ngày
            </label>
            <select
              value={perDayLimit}
              onChange={(e) => setPerDayLimit(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-medium text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            >
              <option value={2000000}>2.000.000 ₫ / ngày</option>
              <option value={5000000}>5.000.000 ₫ / ngày (Mặc định)</option>
              <option value={10000000}>10.000.000 ₫ / ngày</option>
            </select>
          </div>

          {/* Nút lưu cài đặt */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="w-full py-3 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-sm flex items-center justify-center gap-2 shadow-md shadow-[var(--primary-glow)] transition-all cursor-pointer"
            >
              <Check size={16} />
              <span>Lưu thay đổi cài đặt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

