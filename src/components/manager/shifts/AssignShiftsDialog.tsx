import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, CalendarDays } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, SelectInput, TextArea } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX } from '@/components/manager/staffFormat';
import { formatDate, todayVn, weekdayDateLabel } from '@/components/manager/shifts/shiftFormat';
import type { LotPosition, ScheduleStaff, Shift } from '@/domain/entities/shift.entity';
import { ApiError } from '@/services/api/apiClient';

interface AssignShiftsDialogProps {
  /** Các ngày của tuần đang xem ("yyyy-MM-dd", T2 → CN). */
  weekDates: string[];
  /** Ca đang hoạt động của bãi. */
  shifts: Shift[];
  /** Nhân viên đang trực tại bãi. */
  staff: ScheduleStaff[];
  /** Vị trí làm việc đang dùng của bãi. */
  positions: LotPosition[];
  defaultStaffUserId?: string;
  /** Ca của ô được bấm (nếu có). */
  defaultShiftId?: string;
  /** Ngày của ô được bấm (nếu có). */
  defaultDate?: string;
  onSubmit: (request: {
    shiftId: string;
    staffUserId: string;
    dates: string[];
    positionId: string;
    note?: string;
  }) => Promise<number>;
  onAssigned: (count: number) => void;
  onClose: () => void;
}

/**
 * Phân công một ca cho một nhân viên trong nhiều ngày của tuần đang xem.
 * Mọi kiểm tra (trùng ca, ngày đã qua, nhân viên không trực bãi) do server quyết định – lỗi hiện nguyên văn.
 */
export const AssignShiftsDialog: React.FC<AssignShiftsDialogProps> = ({
  weekDates,
  shifts,
  staff,
  positions,
  defaultStaffUserId,
  defaultShiftId,
  defaultDate,
  onSubmit,
  onAssigned,
  onClose,
}) => {
  const activeShifts = useMemo(() => shifts.filter((s) => s.isActive), [shifts]);
  const [shiftId, setShiftId] = useState(
    activeShifts.some((x) => x.id === defaultShiftId) ? (defaultShiftId as string) : (activeShifts[0]?.id ?? '')
  );
  const [staffUserId, setStaffUserId] = useState(defaultStaffUserId ?? staff[0]?.staffUserId ?? '');
  const activePositions = useMemo(() => positions.filter((p) => p.isActive), [positions]);
  const [positionId, setPositionId] = useState(activePositions[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [dates, setDates] = useState<string[]>(defaultDate ? [defaultDate] : weekDates.slice(0, 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDate = (date: string) =>
    setDates((prev) => (prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date].sort()));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftId) {
      setError('Vui lòng chọn ca làm việc.');
      return;
    }
    if (!staffUserId) {
      setError('Vui lòng chọn nhân viên.');
      return;
    }
    if (!positionId) {
      setError('Vui lòng chọn vị trí làm việc.');
      return;
    }
    if (dates.length === 0) {
      setError('Chọn ít nhất một ngày áp dụng.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await onSubmit({
        shiftId,
        staffUserId,
        dates,
        positionId,
        note: note.trim() ? note.trim() : undefined,
      });
      onAssigned(created);
    } catch (err) {
      // SHIFT_OVERLAP / SHIFT_DATE_IN_PAST: the server message names the offending date
      toast.error(errorText(err, 'Không phân công được. Vui lòng thử lại.'));
      setError(errorText(err, 'Không phân công được. Vui lòng thử lại.'));
      if (err instanceof ApiError && err.code === 'SHIFT_DATE_IN_PAST') {
        setDates((prev) => prev.filter((d) => d >= todayVn()));
      }
      setBusy(false);
    }
  };

  if (activeShifts.length === 0) {
    return (
      <ManagerDialog
        title="Phân công ca"
        onClose={onClose}
        footer={
          <SecondaryButton onClick={onClose} disabled={busy}>
            Đóng
          </SecondaryButton>
        }
      >
        <p className="flex items-start gap-2 text-sm text-[var(--text-muted)] leading-relaxed">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-[var(--status-res-text)]" aria-hidden="true" />
          Bãi chưa có ca nào đang hoạt động. Tạo ca ở tab "Ca làm" rồi quay lại phân công.
        </p>
      </ManagerDialog>
    );
  }

  return (
    <ManagerDialog
      title="Phân công ca"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="assign-shifts-form" disabled={busy || staff.length === 0}>
            {busy ? 'Đang phân công...' : 'Phân công'}
          </PrimaryButton>
        </>
      }
    >
      <form id="assign-shifts-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Notice type="error" text={error} />}

        <Field label="Ca làm" htmlFor="assign-shift" required>
          <SelectInput
            id="assign-shift"
            value={shiftId}
            onChange={(e) => setShiftId(e.target.value)}
            disabled={busy}
          >
            {activeShifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.startTime}–{s.endTime}
                {s.breakStartTime ? ` · nghỉ ${s.breakStartTime}–${s.breakEndTime}` : ''})
              </option>
            ))}
          </SelectInput>
        </Field>

        <Field label="Nhân viên" htmlFor="assign-staff" required>
          <SelectInput
            id="assign-staff"
            value={staffUserId}
            onChange={(e) => setStaffUserId(e.target.value)}
            disabled={busy}
          >
            {staff.length === 0 && <option value="">Bãi chưa có nhân viên đang trực</option>}
            {staff.map((s) => (
              <option key={s.staffUserId} value={s.staffUserId}>
                {s.fullName ?? 'Không rõ tên'}
              </option>
            ))}
          </SelectInput>
        </Field>

        <Field label="Vị trí" htmlFor="assign-position" required>
          <SelectInput
            id="assign-position"
            value={positionId}
            onChange={(e) => setPositionId(e.target.value)}
            disabled={busy}
          >
            {activePositions.length === 0 && <option value="">Bãi chưa có vị trí – thêm ở tab "Vị trí"</option>}
            {activePositions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>

        <fieldset className="flex flex-col gap-2 min-w-0">
          <legend className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] mb-1">
            <CalendarDays size={13} aria-hidden="true" />
            Áp dụng cho các ngày<span className="text-red-500"> *</span>
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {weekDates.map((date) => {
              const checked = dates.includes(date);
              return (
                <label
                  key={date}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                    checked
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                  title={formatDate(date)}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDate(date)}
                    disabled={busy}
                    className="accent-[var(--primary)]"
                    aria-label={`Ngày ${formatDate(date)}`}
                  />
                  {weekdayDateLabel(date)}
                </label>
              );
            })}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">Đã chọn {dates.length} ngày · không phân công được vào ngày đã qua.</span>
        </fieldset>

        <Field label="Ghi chú" htmlFor="assign-shift-note" hint={`Không bắt buộc · ${note.length}/${NOTE_MAX}`}>
          <TextArea
            id="assign-shift-note"
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            placeholder="Ví dụ: giữ làn A, bàn giao ca trước 15 phút"
          />
        </Field>
      </form>
    </ManagerDialog>
  );
};

export default AssignShiftsDialog;
