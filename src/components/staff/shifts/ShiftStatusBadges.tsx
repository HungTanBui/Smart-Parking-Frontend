import React from 'react';
import { Clock3, MapPinOff, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import {
  ATTENDANCE_PHASE_LABELS,
  ATTENDANCE_REVIEW_STATUS_LABELS,
  FACE_CHECK_LABELS,
  SHIFT_POSITION_LABELS,
  type AttendancePhase,
  type AttendanceReviewStatus,
  type FaceCheck,
  type ShiftPosition,
} from '@/domain/entities/shift.entity';
import { phaseBadgeClass, reviewBadgeClass } from './shiftFormat';

/** Nhãn trạng thái ca (Sắp tới / Đang mở chấm công / Đang làm / …). */
export const PhaseBadge: React.FC<{ phase: AttendancePhase }> = ({ phase }) => (
  <span
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${phaseBadgeClass(phase)}`}
  >
    {ATTENDANCE_PHASE_LABELS[phase]}
  </span>
);

/** Nhãn duyệt chấm công (Tự duyệt / Chờ duyệt / Đã duyệt). */
export const ReviewBadge: React.FC<{ status: AttendanceReviewStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${reviewBadgeClass(status)}`}
  >
    {status === 'PendingReview' && <ShieldQuestion className="mr-1 size-3" aria-hidden="true" />}
    {ATTENDANCE_REVIEW_STATUS_LABELS[status]}
  </span>
);

/** Nhãn vị trí trực. */
export const PositionBadge: React.FC<{ position: ShiftPosition }> = ({ position }) => (
  <span className="inline-flex items-center rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] whitespace-nowrap">
    {SHIFT_POSITION_LABELS[position]}
  </span>
);

/** Nhãn kết quả khuôn mặt kèm icon. */
export const FaceBadge: React.FC<{ face: FaceCheck }> = ({ face }) => {
  if (face === 'Matched') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[var(--status-avail)]">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        {FACE_CHECK_LABELS[face]}
      </span>
    );
  }
  if (face === 'NotChecked') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
        <ShieldQuestion className="size-3.5" aria-hidden="true" />
        {FACE_CHECK_LABELS[face]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-[var(--status-res)]">
      <ShieldAlert className="size-3.5" aria-hidden="true" />
      {FACE_CHECK_LABELS[face]}
    </span>
  );
};

/** Nhãn cảnh báo vị trí ngoài bãi. */
export const OutsideGeofenceNote: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--status-res)]">
    <MapPinOff className="size-3.5" aria-hidden="true" />
    {children ?? 'Ngoài phạm vi bãi'}
  </span>
);

/** Giờ làm đã tính (workedMinutes) kèm icon đồng hồ. */
export const WorkedMinutes: React.FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
    <Clock3 className="size-3.5" aria-hidden="true" />
    {label}
  </span>
);
