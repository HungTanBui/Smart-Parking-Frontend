import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

interface ForgotWalletPinFormProps {
  onDone: () => void;
  onCancel: () => void;
}

const inputClass =
  'w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-center font-bold tracking-[0.3em] text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)]';
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/** Forgot-PIN: the only way to reopen a wallet locked by wrong PINs (the backend unlocks it on reset). */
export const ForgotWalletPinForm: React.FC<ForgotWalletPinFormProps> = ({ onDone, onCancel }) => {
  const { fetchWallet } = useWalletStore();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sendRef = useRef<HTMLButtonElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (sentTo ? otpRef : sendRef).current?.focus();
  }, [sentTo]);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await walletService.apiForgotPin({ channel: 'Email' });
      setSentTo(res.data?.sentTo || 'email của tài khoản');
    } catch (err) {
      setError((err as Error).message || 'Không gửi được mã xác nhận. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const resetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp) || !/^\d{6}$/.test(newPin)) {
      setError('Mã xác nhận và mã PIN mới đều phải gồm 6 chữ số.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Mã PIN xác nhận không khớp.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await walletService.apiResetPin({ otp, newPin, confirmNewPin: confirmPin });
      await fetchWallet({ force: true });
      toast.success('Đã đặt lại mã PIN và mở khóa ví.');
      onDone();
    } catch (err) {
      setError((err as Error).message || 'Không đặt lại được mã PIN. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="forgot-pin-title"
      className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-3"
    >
      <h4 id="forgot-pin-title" className="font-bold text-sm text-[var(--text-main)]">
        Quên mã PIN
      </h4>

      {!sentTo ? (
        <>
          <p className="text-[var(--text-muted)]">
            Chúng tôi sẽ gửi mã xác nhận 6 số tới email của tài khoản. Đặt lại PIN thành công sẽ tự mở khóa ví.
          </p>
          <div className="flex gap-2">
            <button
              ref={sendRef}
              type="button"
              disabled={busy}
              onClick={sendCode}
              className="px-3 py-1.5 rounded-xl font-bold bg-[var(--primary)] text-[var(--on-primary)] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang gửi...' : 'Gửi mã xác nhận'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl font-bold text-[var(--text-main)] border border-[var(--border-main)] cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={resetPin} className="space-y-2.5" noValidate>
          <p role="status" className="text-[var(--text-muted)]">
            Đã gửi mã xác nhận tới {sentTo}.
          </p>
          <div>
            <label htmlFor="forgot-pin-otp" className="block font-bold text-[var(--text-main)] mb-1">
              Mã xác nhận (6 số)
            </label>
            <input
              id="forgot-pin-otp"
              ref={otpRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(digits(e.target.value))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="forgot-pin-new" className="block font-bold text-[var(--text-main)] mb-1">
              Mã PIN mới (6 số)
            </label>
            <input
              id="forgot-pin-new"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(digits(e.target.value))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="forgot-pin-confirm" className="block font-bold text-[var(--text-main)] mb-1">
              Nhập lại mã PIN mới
            </label>
            <input
              id="forgot-pin-confirm"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(digits(e.target.value))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-1.5 rounded-xl font-bold bg-[var(--primary)] text-[var(--on-primary)] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang xử lý...' : 'Đặt lại mã PIN'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={sendCode}
              className="px-3 py-1.5 rounded-xl font-bold text-[var(--text-main)] border border-[var(--border-main)] disabled:opacity-50 cursor-pointer"
            >
              Gửi lại mã
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl font-bold text-[var(--text-main)] border border-[var(--border-main)] cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="font-semibold text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </section>
  );
};
