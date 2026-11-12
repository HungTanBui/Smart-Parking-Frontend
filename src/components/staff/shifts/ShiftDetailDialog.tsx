import React from 'react';
import { AlertTriangle, CalendarClock, Clock, Coffee, LogIn, LogOut, MapPin, Moon, ScanFace, StickyNote } from 'lucide-react';
import ShiftDialog from '@/components/manager/shifts/ShiftDialog';
import {
  ATTENDANCE_PHASE_LABELS,
  ATTENDANCE_REVIEW_STATUS_LABELS,
  FACE_CHECK_LABELS,
  type ShiftAssignment,
} from '@/domain/entities/shift.entity';
import { formatMinutes, formatTime, formatWorkDate, phaseBadgeClass, reviewBadgeClass } from './shiftFormat';

export interface ShiftDetailDialogProps {
  shift: ShiftAssignment;
  onClose: () => void;
}

/** Một dòng thông tin có icon, giống thẻ "Ca hiện tại". */
const Line: React.FC<{ icon: React.ElementType; children: React.ReactNode }> = ({ icon: Icon, children }) => (
  <div className="flex items-center gap-2 text-[var(--text-muted)]">
    <Icon size={18} className="shrink-0" aria-hidden="true" />
    <span className="text-[var(--text-main)]">{children}</span>
  </div>
);

/** Chi tiết một ca của nhân viên, cùng kiểu với thẻ ca hiện tại. */
export const ShiftDetailDialog: React.FC<ShiftDetailDialogProps> = ({ shift, onClose }) => {
  const a = shift.attendance;
  const hasBreak = Boolean(shift.breakStartsAt && shift.breakEndsAt);
  const warnings = [
    shift.isLate ? `Vào ca muộn ${shift.lateMinutes} phút` : null,
    shift.isEarlyLeave ? `Ra ca sớm ${shift.earlyLeaveMinutes} phút` : null,
    a && (a.clockInOutsideGeofence || a.clockOutOutsideGeofence) ? 'Chấm công ngoài phạm vi bãi' : null,
  ].filter((w): w is string => w !== null);

  return (
    <ShiftDialog title="Chi tiết ca trực" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {/* Nhãn trạng thái + vị trí trực */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${phaseBadgeClass(shift.phase)}`}>
              <CalendarClock size={14} aria-hidden="true" />
              {ATTENDANCE_PHASE_LABELS[shift.phase] ?? shift.phase}
            </span>
            {a && (
              <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${reviewBadgeClass(a.reviewStatus)}`}>
                {ATTENDANCE_REVIEW_STATUS_LABELS[a.reviewStatus] ?? a.reviewStatus}
              </span>
            )}
          </div>
          <span className="shrink-0 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
            {shift.position}
          </span>
        </div>

        {/* Tên ca + giờ, bãi, nghỉ */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xl font-bold text-[var(--text-main)]">{shift.shiftName}</h3>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Line icon={CalendarClock}>
              {formatWorkDate(shift.workDate)} • {formatTime(shift.startsAt)} - {formatTime(shift.endsAt)}
            </Line>
            {shift.lotName && <Line icon={MapPin}>{shift.lotName}</Line>}
          </div>
          {hasBreak && (
            <Line icon={Coffee}>
              Nghỉ giữa ca: {formatTime(shift.breakStartsAt)} - {formatTime(shift.breakEndsAt)}
            </Line>
          )}
          {shift.note && <Line icon={StickyNote}>{shift.note}</Line>}
        </div>

        {/* Cảnh báo */}
        {warnings.map((w) => (
          <div
            key={w}
            className="inline-flex w-fit items-center gap-2 rounded-xl bg-red-100 px-3 py-2 font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300"
          >
            <AlertTriangle size={18} className="shrink-0 text-red-500" aria-hidden="true" />
            {w}
          </div>
        ))}

        {/* Chấm công */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-main)] p-3">
          {a ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Line icon={LogIn}>Vào: {a.clockInAt ? formatTime(a.clockInAt) : '—'}</Line>
                <Line icon={LogOut}>Ra: {a.clockOutAt ? formatTime(a.clockOutAt) : '—'}</Line>
                <Line icon={Clock}>Đã làm {formatMinutes(a.workedMinutes)}</Line>
                {a.nightMinutes > 0 && <Line icon={Moon}>Làm đêm {formatMinutes(a.nightMinutes)}</Line>}
              </div>
              <Line icon={ScanFace}>
                Khuôn mặt – vào: {FACE_CHECK_LABELS[a.clockInFace] ?? a.clockInFace}, ra: {FACE_CHECK_LABELS[a.clockOutFace] ?? a.clockOutFace}
              </Line>
            </>
          ) : (
            <p className="text-[var(--text-muted)]">Chưa có dữ liệu chấm công cho ca này.</p>
          )}
        </div>
      </div>
    </ShiftDialog>
  );
};

export default ShiftDetailDialog;
