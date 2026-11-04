import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import {
  isOvernightShift,
  shiftLengthMinutes,
} from '@/components/manager/shifts/shiftFormat';
import type { Shift, ShiftFormValues } from '@/domain/entities/shift.entity';

const NAME_MAX = 50;
const BREAK_MAX = 180;
const MAX_SHIFT_MINUTES = 16 * 60;
const MIN_SHIFT_MINUTES = 60;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Kiểm tra biểu mẫu ca; trả lỗi theo từng trường. */
const validate = (values: ShiftFormValues): Partial<Record<keyof ShiftFormValues | 'form', string>> => {
  const errors: Partial<Record<keyof ShiftFormValues | 'form', string>> = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Vui lòng nhập tên ca.';
  else if (name.length > NAME_MAX) errors.name = `Tên ca tối đa ${NAME_MAX} ký tự.`;

  if (!TIME_PATTERN.test(values.startTime)) errors.startTime = 'Giờ bắt đầu không hợp lệ.';
  if (!TIME_PATTERN.test(values.endTime)) errors.endTime = 'Giờ kết thúc không hợp lệ.';

  const length = shiftLengthMinutes(values.startTime, values.endTime);
  if (!errors.startTime && !errors.endTime) {
    if (length < MIN_SHIFT_MINUTES) errors.form = 'Thời lượng ca phải từ 1 giờ đến 16 giờ.';
    else if (length > MAX_SHIFT_MINUTES) errors.form = 'Thời lượng ca phải từ 1 giờ đến 16 giờ.';
  }

  if (!Number.isInteger(values.breakMinutes) || values.breakMinutes < 0 || values.breakMinutes > BREAK_MAX) {
    errors.breakMinutes = `Giờ nghỉ phải từ 0 đến ${BREAK_MAX} phút.`;
  } else if (length > 0 && values.breakMinutes >= length) {
    errors.breakMinutes = 'Giờ nghỉ phải ngắn hơn thời lượng ca.';
  }
  return errors;
};

interface ShiftFormDialogProps {
  /** Ca đang sửa; bỏ trống = tạo ca mới. */
  shift?: Shift | null;
  onSubmit: (values: ShiftFormValues) => Promise<void>;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Tạo / sửa một ca: tên, giờ bắt đầu – kết thúc, giờ nghỉ. */
export const ShiftFormDialog: React.FC<ShiftFormDialogProps> = ({ shift, onSubmit, onSaved, onClose }) => {
  const [values, setValues] = useState<ShiftFormValues>({
    name: shift?.name ?? '',
    startTime: shift?.startTime ?? '06:00',
    endTime: shift?.endTime ?? '14:00',
    breakMinutes: shift?.breakMinutes ?? 30,
  });
  const [breakInput, setBreakInput] = useState(String(shift?.breakMinutes ?? 30));
  const [errors, setErrors] = useState<Partial<Record<keyof ShiftFormValues | 'form', string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof ShiftFormValues>(key: K, value: ShiftFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const length = shiftLengthMinutes(values.startTime, values.endTime);
  const overnight = isOvernightShift(values.startTime, values.endTime);
  const paidMinutes = length - (Number.isFinite(values.breakMinutes) ? values.breakMinutes : 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = validate(values);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...values, name: values.name.trim() });
      onSaved(shift ? 'Đã cập nhật ca làm việc.' : 'Đã tạo ca làm việc.');
    } catch (err) {
      setError(errorText(err, 'Không lưu được ca làm việc. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title={shift ? 'Sửa ca làm việc' : 'Tạo ca làm việc'}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="shift-form" disabled={busy}>
            {busy ? 'Đang lưu...' : shift ? 'Lưu ca' : 'Tạo ca'}
          </PrimaryButton>
        </>
      }
    >
      <form id="shift-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Notice type="error" text={error} />}
        {errors.form && <Notice type="error" text={errors.form} />}

        <Field label="Tên ca" htmlFor="shift-name" required error={errors.name} hint={`Tối đa ${NAME_MAX} ký tự`}>
          <TextInput
            id="shift-name"
            value={values.name}
            maxLength={NAME_MAX}
            onChange={(e) => set('name', e.target.value)}
            disabled={busy}
            invalid={Boolean(errors.name)}
            placeholder="Ví dụ: Ca sáng"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Giờ bắt đầu" htmlFor="shift-start" required error={errors.startTime}>
            <TextInput
              id="shift-start"
              type="time"
              value={values.startTime}
              onChange={(e) => set('startTime', e.target.value)}
              disabled={busy}
              invalid={Boolean(errors.startTime)}
            />
          </Field>
          <Field label="Giờ kết thúc" htmlFor="shift-end" required error={errors.endTime}>
            <TextInput
              id="shift-end"
              type="time"
              value={values.endTime}
              onChange={(e) => set('endTime', e.target.value)}
              disabled={busy}
              invalid={Boolean(errors.endTime)}
            />
          </Field>
        </div>

        {overnight && length > 0 && (
          <p className="flex items-center gap-1.5 text-[11px] text-[var(--status-res)]">
            <AlertTriangle size={13} aria-hidden="true" />
            Ca qua đêm: kết thúc vào ngày hôm sau.
          </p>
        )}

        <Field
          label="Giờ nghỉ (phút)"
          htmlFor="shift-break"
          error={errors.breakMinutes}
          hint={length > 0 ? `Thời lượng ${Math.floor(length / 60)}g${length % 60 ? ` ${length % 60}p` : ''} · có lương ${Math.max(0, paidMinutes)} phút` : undefined}
        >
          <TextInput
            id="shift-break"
            type="number"
            min={0}
            max={BREAK_MAX}
            step={5}
            value={breakInput}
            onChange={(e) => {
              setBreakInput(e.target.value);
              set('breakMinutes', e.target.value === '' ? Number.NaN : Number(e.target.value));
            }}
            disabled={busy}
            invalid={Boolean(errors.breakMinutes)}
          />
        </Field>
      </form>
    </ManagerDialog>
  );
};

export default ShiftFormDialog;
