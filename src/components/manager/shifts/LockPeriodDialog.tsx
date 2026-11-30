import React, { useState } from 'react';
import { toast } from 'sonner';
import { Field, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import { rangeError } from '@/components/manager/shifts/shiftFormat';

const LOCK_MAX_DAYS = 62;

interface LockPeriodDialogProps {
  defaultFrom: string;
  defaultTo: string;
  onSubmit: (from: string, to: string) => Promise<void>;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Chốt kỳ công: từ ngày – đến ngày, tối đa 62 ngày; kỳ có dòng chờ duyệt sẽ bị server từ chối. */
export const LockPeriodDialog: React.FC<LockPeriodDialogProps> = ({ defaultFrom, defaultTo, onSubmit, onDone, onClose }) => {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = rangeError(from, to, LOCK_MAX_DAYS);
    if (invalid) {
      setFieldError(invalid);
      return;
    }
    setFieldError(null);
    setBusy(true);
    setError(null);
    try {
      await onSubmit(from, to);
      onDone('Đã chốt kỳ công.');
    } catch (err) {
      toast.error(errorText(err, 'Không chốt được kỳ công. Vui lòng thử lại.'));
      setError(errorText(err, 'Không chốt được kỳ công. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Chốt kỳ công"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="lock-period-form" disabled={busy}>
            {busy ? 'Đang chốt...' : 'Chốt kỳ'}
          </PrimaryButton>
        </>
      }
    >
      <form id="lock-period-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Notice type="error" text={error} />}
        <p className="text-sm leading-relaxed">
          Chốt công từ ngày <span className="font-semibold">{from || '—'}</span> đến <span className="font-semibold">{to || '—'}</span>?
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Từ ngày" htmlFor="lock-from" required error={fieldError ?? undefined}>
            <input
              id="lock-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setFieldError(null);
              }}
              disabled={busy}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </Field>
          <Field label="Đến ngày" htmlFor="lock-to" required>
            <input
              id="lock-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setFieldError(null);
              }}
              disabled={busy}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </Field>
        </div>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Kỳ công đã chốt sẽ không sửa giờ được nữa. Chỉ chốt được khi không còn dòng chấm công hay giải trình nào chờ duyệt.
        </p>
      </form>
    </ManagerDialog>
  );
};

export default LockPeriodDialog;
