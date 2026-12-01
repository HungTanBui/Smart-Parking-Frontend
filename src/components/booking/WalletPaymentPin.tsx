import { LockKeyhole } from 'lucide-react';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { useId, useRef, useState } from 'react';
import type { ChangeEvent, ClipboardEvent } from 'react';

interface WalletPaymentPinProps {
  amount?: number;
  vehiclePlate?: string;
  transferRecipient?: string;
  onConfirm: (pin: string) => string | void | Promise<string | void>;
  onClose: () => void;
}

export function WalletPaymentPin({ amount, transferRecipient, vehiclePlate, onConfirm, onClose }: WalletPaymentPinProps) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const action = vehiclePlate ? 'bật Auto-pay' : transferRecipient ? 'chuyển tiền' : 'thanh toán';
  const title = vehiclePlate ? 'Bật Auto-pay' : transferRecipient ? 'Xác nhận chuyển tiền SPACEIN PAY' : 'Xác nhận thanh toán SPACEIN PAY';

  const handlePinChange = async (nextValue: string) => {
    if (submittingRef.current) return;
    setValue(nextValue);
    setError(null);
    if (nextValue.length !== 6) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const pinError = await onConfirm(nextValue);
      if (pinError) {
        setError(pinError);
      } else {
        onClose();
      }
    } catch {
      setError(vehiclePlate ? 'Chưa thể bật Auto-pay. Vui lòng thử lại.' : `Không thể xác nhận ${action}. Vui lòng kiểm tra giao dịch trước khi thử lại.`);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setValue('');
    }
  };

  const handlePinInput = (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const next = field.value;
    const { inputType, data } = event.nativeEvent as InputEvent;
    const cursor = field.selectionStart ?? next.length;
    const before = next.slice(0, cursor - 1);
    const after = next.slice(cursor);
    // Accept a single typed digit only when the rest comes from the PIN already entered.
    const typedDigit = inputType === 'insertText' && data != null && /^[0-9]$/.test(data)
      && next[cursor - 1] === data && before.length + after.length <= value.length
      && value.startsWith(before) && value.endsWith(after);
    const deleted = inputType?.startsWith('delete') && next.length < value.length
      && value.startsWith(next.slice(0, cursor)) && value.endsWith(after);

    if (!submittingRef.current && /^[0-9]{0,6}$/.test(next) && (typedDigit || deleted)) {
      void handlePinChange(next);
    } else {
      field.value = value;
    }
  };

  const handlePinPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text').trim();
    if (submittingRef.current || !/^[0-9]{1,6}$/.test(pasted)) return;

    const field = event.currentTarget;
    const start = field.selectionStart ?? value.length;
    const end = field.selectionEnd ?? value.length;
    const next = value.slice(0, start) + pasted + value.slice(end);
    if (next.length <= 6) void handlePinChange(next);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <AccessibleDialog label={title} onClose={() => {
        if (!submittingRef.current) onClose();
      }}
        className="max-h-dvh w-full max-w-sm overflow-auto rounded-t-3xl bg-[var(--bg-surface)] p-6 text-center text-[var(--text-main)] shadow-2xl sm:rounded-3xl">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="mb-6 mt-2">
          {amount != null && <p className="text-2xl font-bold tabular-nums">{amount.toLocaleString('vi-VN')} ₫</p>}
          {vehiclePlate && <p className="text-sm text-[var(--text-muted)]">Cho phép tự động trừ phí gửi xe của {vehiclePlate} từ ví SPACEIN khi xe ra bãi.</p>}
          {transferRecipient && <p className="mt-1 break-words text-sm text-[var(--text-muted)]">{transferRecipient}</p>}
        </div>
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
              value={value} readOnly={submitting} onChange={handlePinInput} onPaste={handlePinPaste}
              aria-invalid={Boolean(error)} aria-describedby={inputId + '-help'}
              className="absolute inset-0 h-full w-full cursor-text opacity-0" />
          </div>
          <p id={inputId + '-help'} role={error ? 'alert' : 'status'}
            className={`mt-3 text-xs ${error ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]'}`}>
            {error || (submitting
              ? `Đang xử lý ${action}…`
              : vehiclePlate ? 'Nhập mã PIN 6 chữ số để bật Auto-pay.' : `Nhập đúng 6 chữ số để tự động ${action}.`)}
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
