import { LockKeyhole } from 'lucide-react';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { useId, useRef, useState } from 'react';

interface WalletPaymentPinProps {
  amount: number;
  onConfirm: (pin: string) => string | void | Promise<string | void>;
  onClose: () => void;
}

export function WalletPaymentPin({ amount, onConfirm, onClose }: WalletPaymentPinProps) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handlePinChange = async (nextValue: string) => {
    if (submittingRef.current) return;
    const pin = nextValue.replace(/\D/g, '').slice(0, 6);
    setValue(pin);
    setError(null);
    if (pin.length !== 6) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const pinError = await onConfirm(pin);
      if (pinError) {
        setError(pinError);
      } else {
        onClose();
      }
    } catch {
      setError('Không thể xác nhận thanh toán. Vui lòng kiểm tra giao dịch trước khi thử lại.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setValue('');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <AccessibleDialog label="Xác nhận thanh toán SPACEIN PAY" onClose={() => {
        if (!submittingRef.current) onClose();
      }}
        className="max-h-dvh w-full max-w-sm overflow-auto rounded-t-3xl bg-[var(--bg-surface)] p-6 text-center text-[var(--text-main)] shadow-2xl sm:rounded-3xl">
        <h2 className="text-lg font-semibold">Xác nhận thanh toán SPACEIN PAY</h2>
        <p className="mb-6 mt-2 text-2xl font-bold tabular-nums">{amount.toLocaleString('vi-VN')} ₫</p>
        <div>
          <div className="mb-3 flex items-center justify-center gap-2 text-sm font-semibold text-[var(--text-main)]">
            <LockKeyhole aria-hidden="true" className="size-4 text-[var(--primary)]" />
            <label htmlFor={inputId}>Mã PIN Ví SPACEIN</label>
          </div>
          <div className="group relative mx-auto grid w-full max-w-64 grid-cols-6 gap-1.5">
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index} aria-hidden="true"
                className={`grid h-11 place-items-center rounded-xl border bg-[var(--bg-surface-2)] transition-colors ${
                  error ? 'border-[var(--danger-text)]' : index === Math.min(value.length, 5)
                    ? 'border-[var(--border-main)] group-focus-within:border-[var(--primary)] group-focus-within:ring-1 group-focus-within:ring-[var(--primary)]'
                    : 'border-[var(--border-main)]'
                }`}>
                {index < value.length && <span className="size-2.5 rounded-full bg-[var(--text-main)]" />}
              </span>
            ))}
            <input id={inputId} type="password" inputMode="numeric" autoComplete="off"
              value={value} readOnly={submitting} onChange={event => void handlePinChange(event.target.value)}
              aria-invalid={Boolean(error)} aria-describedby={inputId + '-help'}
              className="absolute inset-0 h-full w-full cursor-text opacity-0" />
          </div>
          <p id={inputId + '-help'} role={error ? 'alert' : 'status'}
            className={`mt-3 text-xs ${error ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]'}`}>
            {error || (submitting ? 'Đang xử lý thanh toán…' : 'Thanh toán tự động khi nhập đúng 6 chữ số.')}
          </p>
          <button type="button" onClick={onClose} disabled={submitting}
            className="mt-6 w-full rounded-full border border-[var(--border-main)] px-4 py-3 text-sm font-semibold disabled:opacity-45">
            Quay lại
          </button>
        </div>
      </AccessibleDialog>
    </div>
  );
}
