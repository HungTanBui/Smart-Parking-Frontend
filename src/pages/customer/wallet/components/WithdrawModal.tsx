import React, { useState } from 'react';
import { X, Landmark, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BANKS = [
  { code: 'MB', name: 'Ngân hàng Quân Đội (MBBank)' },
  { code: 'VCB', name: 'Ngân hàng Ngoại Thương (Vietcombank)' },
  { code: 'TCB', name: 'Ngân hàng Kỹ Thương (Techcombank)' },
  { code: 'ACB', name: 'Ngân hàng Á Châu (ACB)' },
  { code: 'VPB', name: 'Ngân hàng Việt Nam Thịnh Vượng (VPBank)' },
];

export const WithdrawModal: React.FC<WithdrawModalProps> = ({ isOpen, onClose }) => {
  const { wallet, withdraw, isActionLoading } = useWalletStore();
  const [bankCode, setBankCode] = useState(BANKS[0].code);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [pin, setPin] = useState('');

  if (!isOpen || !wallet) return null;

  const withdrawable = wallet.withdrawableBalance;
  const currentAmount = Number(amountStr.replace(/\D/g, '')) || 0;

  const handleSetPercent = (pct: number) => {
    const val = Math.floor((withdrawable * pct) / 100);
    setAmountStr(val > 0 ? val.toLocaleString('vi-VN') : '');
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!accountNumber.trim() || !accountName.trim()) {
      toast.error('Vui lòng nhập đầy đủ số tài khoản và tên người thụ hưởng');
      return;
    }

    if (currentAmount < 50000) {
      toast.error('Số tiền rút tối thiểu là 50.000 đ');
      return;
    }

    if (currentAmount > withdrawable) {
      toast.error(`Số tiền rút vượt quá số dư được phép rút (${withdrawable.toLocaleString('vi-VN')} đ)`);
      return;
    }

    if (pin.length < 6) {
      toast.error('Vui lòng nhập mã PIN ví gồm 6 chữ số (Mặc định: 123456)');
      return;
    }

    const selectedBank = BANKS.find((b) => b.code === bankCode);
    const res = await withdraw({
      amount: currentAmount,
      bankCode,
      bankName: selectedBank?.name || bankCode,
      accountNumber: accountNumber.trim(),
      accountName: accountName.trim().toUpperCase(),
      pin,
    });

    if (res.success) {
      toast.success(
        `Yêu cầu rút ${currentAmount.toLocaleString('vi-VN')} đ đã được tiếp nhận và đang xử lý! (Trạng thái Pending)`
      );
      onClose();
    } else {
      toast.error(res.error?.message || 'Rút tiền thất bại');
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
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Landmark size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-[var(--text-main)]">Rút tiền về tài khoản ngân hàng</h3>
              <p className="text-xs text-[var(--text-muted)]">Chuyển tiền nhanh 24/7 đến tài khoản chính chủ</p>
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

        {/* Form Body */}
        <form onSubmit={handleWithdraw} className="p-5 overflow-y-auto space-y-4">
          {/* Số dư có thể rút */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
            <div>
              <span className="text-[var(--text-muted)] block">Số dư có thể rút:</span>
              <span className="text-lg font-black text-[var(--text-main)] tabular-nums">
                {withdrawable.toLocaleString('vi-VN')} ₫
              </span>
            </div>
            {wallet.balance > withdrawable && (
              <span className="text-[11px] text-amber-400 max-w-[150px] text-right font-medium">
                (Không bao gồm {(wallet.balance - withdrawable).toLocaleString('vi-VN')} ₫ tiền thưởng khuyến mãi)
              </span>
            )}
          </div>

          {/* Chọn ngân hàng */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-1.5">
              Ngân hàng thụ hưởng
            </label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-semibold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            >
              {BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Số tài khoản */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-1.5">
              Số tài khoản ngân hàng
            </label>
            <input
              type="text"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\s+/g, ''))}
              placeholder="VD: 1029384756"
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          {/* Tên chủ tài khoản */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-1.5">
              Tên chủ tài khoản (Viết in hoa không dấu)
            </label>
            <input
              type="text"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value.toUpperCase())}
              placeholder="VD: NGUYEN VAN A"
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-bold uppercase text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          {/* Số tiền cần rút */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                Số tiền muốn rút (Tối thiểu 50.000 đ)
              </label>
            </div>
            <div className="relative">
              <input
                type="text"
                required
                value={amountStr}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setAmountStr(val ? Number(val).toLocaleString('vi-VN') : '');
                }}
                placeholder="VD: 100.000"
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] tabular-nums"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-muted)]">
                ₫
              </span>
            </div>

            {/* Quick percent buttons */}
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => handleSetPercent(25)}
                className="flex-1 py-1 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
              >
                25%
              </button>
              <button
                type="button"
                onClick={() => handleSetPercent(50)}
                className="flex-1 py-1 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => handleSetPercent(100)}
                className="flex-1 py-1 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-semibold text-[var(--primary)] cursor-pointer"
              >
                Tất cả (100%)
              </button>
            </div>
          </div>

          {/* Mã PIN xác thực */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-1.5">
              Nhập mã PIN ví (Mặc định: 123456)
            </label>
            <input
              type="password"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-center tracking-widest text-lg font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          {/* Submit button */}
          <button
            type="submit"
            disabled={isActionLoading || currentAmount < 50000 || currentAmount > withdrawable}
            className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50 mt-2"
          >
            {isActionLoading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <>
                <ShieldCheck size={18} />
                <span>Xác nhận rút {currentAmount > 0 ? `${currentAmount.toLocaleString('vi-VN')} ₫` : ''}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

