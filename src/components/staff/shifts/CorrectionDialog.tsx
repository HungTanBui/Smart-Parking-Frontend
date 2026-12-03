import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Info, Loader2, Send, X } from 'lucide-react';
import { ShiftService } from '@/services/api/shift.service';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import {
  describeShiftError,
  formatDateTime,
  type ShiftError,
  formatTime,
  toVnLocalInputValue,
  vnLocalInputToUtcIso,
} from './shiftFormat';

export interface CorrectionDialogProps {
  assignment: ShiftAssignment;
  onClose: () => void;
  /** Lưu thành công – trang hiện thông báo và làm mới lịch sử. */
  onSubmitted: (message: string) => void;
}

const REASON_MIN = 5;
const REASON_MAX = 500;

/**
 * Gửi "Giải trình" cho một ca đã qua / đang diễn ra: giờ vào / ra mong muốn (giờ VN) và lý do.
 * Giờ gửi lên là ISO UTC; bỏ trống một ô nghĩa là giữ nguyên giờ đó.
 */
export const CorrectionDialog: React.FC<CorrectionDialogProps> = ({
  assignment,
  onClose,
  onSubmitted,
}) => {
  const attendance = assignment.attendance;
  const [clockInValue, setClockInValue] = useState(
    attendance?.clockInAt ? toVnLocalInputValue(new Date(attendance.clockInAt)) : ''
  );
  const [clockOutValue, setClockOutValue] = useState(
    attendance?.clockOutAt ? toVnLocalInputValue(new Date(attendance.clockOutAt)) : ''
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ShiftError | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    reasonRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const reasonLength = reason.trim().length;
  const canSubmit = useMemo(
    () =>
      !busy &&
      (clockInValue !== '' || clockOutValue !== '') &&
      reasonLength >= REASON_MIN &&
      reasonLength <= REASON_MAX,
    [busy, clockInValue, clockOutValue, reasonLength]
  );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const requestedClockIn = clockInValue ? vnLocalInputToUtcIso(clockInValue) : null;
      const requestedClockOut = clockOutValue ? vnLocalInputToUtcIso(clockOutValue) : null;
      if ((clockInValue && !requestedClockIn) || (clockOutValue && !requestedClockOut)) {
        setError({ message: 'Giờ nhập vào không hợp lệ.' });
        setBusy(false);
        return;
      }
      const created = await ShiftService.submitCorrection(assignment.id, {
        requestedClockIn,
        requestedClockOut,
        reason: reason.trim(),
      });
      onSubmitted(
        created
          ? 'Đã gửi giải trình. Quản lý bãi sẽ xem xét và duyệt.'
          : 'Máy chủ không trả về giải trình vừa gửi.'
      );
    } catch (submitError) {
      setError(describeShiftError(submitError, 'Không gửi được giải trình.'));
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={() => !busy && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="correction-dialog-title"
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-main)] px-5 py-4">
          <div>
            <h2 id="correction-dialog-title" className="text-base font-bold">
              Giải trình chấm công
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {assignment.shiftName} · đúng ca {formatTime(assignment.startsAt)}–{formatTime(assignment.endsAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng"
            className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-main)] disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <div className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--text-muted)]">
            <p>Giờ vào hiện tại: {formatDateTime(attendance?.clockInAt)}</p>
            <p>Giờ ra hiện tại: {formatDateTime(attendance?.clockOutAt)}</p>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[var(--text-main)]">Giờ vào mong muốn (giờ Việt Nam)</span>
            <input
              type="datetime-local"
              value={clockInValue}
              onChange={(event) => setClockInValue(event.target.value)}
              disabled={busy}
              className="h-10 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-main)] focus:border-[var(--primary)] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[var(--text-main)]">Giờ ra mong muốn (giờ Việt Nam)</span>
            <input
              type="datetime-local"
              value={clockOutValue}
              onChange={(event) => setClockOutValue(event.target.value)}
              disabled={busy}
              className="h-10 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-main)] focus:border-[var(--primary)] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[var(--text-main)]">
              Lý do <span className="font-normal text-[var(--text-muted)]">(5–500 ký tự)</span>
            </span>
            <textarea
              ref={reasonRef}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              maxLength={REASON_MAX}
              disabled={busy}
              placeholder="Ví dụ: quên chấm công ra vì hết ca đông khách…"
              className="resize-none rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
            />
            <span className="text-right text-[11px] text-[var(--text-muted)]">{reasonLength}/500</span>
          </label>

          <p className="inline-flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Cần ít nhất một giờ vào hoặc giờ ra. Giờ phải nằm trong khoảng 2 giờ trước khi ca bắt đầu và 4 giờ sau khi ca kết thúc.
          </p>

          {error && (
            <div className="flex flex-col gap-1.5">
              <p role="alert" className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--status-occ)]">
                {error.message}
              </p>
              {error.hint && <p className="px-3 text-xs text-[var(--text-muted)]">{error.hint}</p>}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-main)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="cursor-pointer rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] disabled:opacity-50"
          >
            Huỷ
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            Gửi giải trình
          </button>
        </div>
      </form>
    </div>
  );
};

export default CorrectionDialog;
