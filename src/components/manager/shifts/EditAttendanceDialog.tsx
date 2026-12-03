import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { History, RefreshCw } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX } from '@/components/manager/staffFormat';
import { formatDateTime, formatTime, isoToVnInput, vnInputToIso } from '@/components/manager/shifts/shiftFormat';
import {
  ATTENDANCE_CHANGE_SOURCE_LABELS,
  type AttendanceChange,
  type AttendanceRow,
} from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

const REASON_MIN = 5;

interface EditAttendanceDialogProps {
  lotId: string;
  row: AttendanceRow;
  onSubmit: (request: { clockInAt: string | null; clockOutAt: string | null; reason: string }) => Promise<void>;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Quản lý sửa giờ vào / ra của một dòng chấm công (bắt buộc lý do) và xem lịch sử sửa. */
export const EditAttendanceDialog: React.FC<EditAttendanceDialogProps> = ({ lotId, row, onSubmit, onSaved, onClose }) => {
  const [clockIn, setClockIn] = useState(isoToVnInput(row.clockInAt));
  const [clockOut, setClockOut] = useState(isoToVnInput(row.clockOutAt));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<AttendanceChange[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadHistory = () => {
    setHistoryError(null);
    setHistory(null);
    ShiftService.getAttendanceHistory(lotId, row.assignmentId)
      .then(setHistory)
      .catch((err) => setHistoryError(errorText(err, 'Không tải được lịch sử sửa giờ.')));
  };

  // First load only: later reloads are user actions, so no synchronous setState inside the effect
  useEffect(() => {
    let cancelled = false;
    ShiftService.getAttendanceHistory(lotId, row.assignmentId)
      .then((changes) => {
        if (!cancelled) setHistory(changes);
      })
      .catch((err) => {
        if (!cancelled) setHistoryError(errorText(err, 'Không tải được lịch sử sửa giờ.'));
      });
    return () => {
      cancelled = true;
    };
  }, [lotId, row.assignmentId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    const newIn = vnInputToIso(clockIn);
    const newOut = vnInputToIso(clockOut);
    if (!newIn && !newOut) {
      setError('Nhập ít nhất giờ vào hoặc giờ ra.');
      return;
    }
    if (newIn && newOut && newIn > newOut) {
      setError('Giờ vào phải trước giờ ra.');
      return;
    }
    if (trimmed.length < REASON_MIN || trimmed.length > NOTE_MAX) {
      setError(`Vui lòng nhập lý do (${REASON_MIN}–${NOTE_MAX} ký tự).`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ clockInAt: newIn, clockOutAt: newOut, reason: trimmed });
      onSaved('Đã sửa giờ chấm công.');
    } catch (err) {
      toast.error(errorText(err, 'Không sửa được giờ chấm công. Vui lòng thử lại.'));
      setError(errorText(err, 'Không sửa được giờ chấm công. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Sửa giờ chấm công"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="edit-attendance-form" disabled={busy || row.isLocked}>
            {busy ? 'Đang lưu...' : 'Lưu giờ'}
          </PrimaryButton>
        </>
      }
    >
      <form id="edit-attendance-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-bold">{row.fullName ?? 'Không rõ tên'}</span>
          <span className="text-xs text-[var(--text-muted)]">
            {row.shiftName} · {formatDateTime(row.startsAt)}–{formatTime(row.endsAt)}
          </span>
        </div>

        {row.isLocked && <Notice type="error" text="Kỳ công này đã chốt nên không sửa được giờ chấm công." />}
        {error && <Notice type="error" text={error} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Giờ vào (VN)" htmlFor="edit-clock-in">
            <TextInput
              id="edit-clock-in"
              type="datetime-local"
              value={clockIn}
              onChange={(e) => setClockIn(e.target.value)}
              disabled={busy || row.isLocked}
            />
          </Field>
          <Field label="Giờ ra (VN)" htmlFor="edit-clock-out">
            <TextInput
              id="edit-clock-out"
              type="datetime-local"
              value={clockOut}
              onChange={(e) => setClockOut(e.target.value)}
              disabled={busy || row.isLocked}
            />
          </Field>
        </div>

        <Field label="Lý do sửa" htmlFor="edit-reason" required hint={`${REASON_MIN}–${NOTE_MAX} ký tự · ${reason.length}/${NOTE_MAX}`}>
          <textarea
            id="edit-reason"
            rows={2}
            maxLength={NOTE_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy || row.isLocked}
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            placeholder="Ví dụ: sửa theo bảng chấm công giấy của ca trực"
          />
        </Field>
      </form>

      <div className="flex items-center gap-2 pt-1 border-t border-[var(--border-main)]">
        <History size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
        <span className="text-xs font-bold">Lịch sử sửa giờ</span>
        <button type="button" onClick={loadHistory} className="ml-auto text-[11px] text-[var(--primary)] font-semibold cursor-pointer" aria-label="Tải lại lịch sử">
          Làm mới
        </button>
      </div>

      {historyError ? (
        <Notice type="error" text={historyError} />
      ) : history === null ? (
        <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
          <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
          Đang tải lịch sử...
        </div>
      ) : history.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Chưa có lần sửa giờ nào.</p>
      ) : (
        <ol className="flex flex-col gap-2 max-h-48 overflow-y-auto">
          {history.map((change) => (
            <li key={change.id} className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold">{ATTENDANCE_CHANGE_SOURCE_LABELS[change.source] ?? change.source}</span>
                <time dateTime={change.changedAt} className="text-[var(--text-muted)] tabular-nums">
                  {formatDateTime(change.changedAt)}
                </time>
              </div>
              <div className="mt-1 tabular-nums">
                Vào {formatTime(change.oldClockIn)} → {formatTime(change.newClockIn)} · Ra {formatTime(change.oldClockOut)} →{' '}
                {formatTime(change.newClockOut)}
              </div>
              <div className="mt-0.5 text-[var(--text-muted)]">Lý do: {change.reason}</div>
            </li>
          ))}
        </ol>
      )}
    </ManagerDialog>
  );
};

export default EditAttendanceDialog;
