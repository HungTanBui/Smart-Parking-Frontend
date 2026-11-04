import React from 'react';
import { FileClock, History } from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { formatMinutes, formatTime, formatWorkDate } from './shiftFormat';
import {
  FaceBadge,
  OutsideGeofenceNote,
  PhaseBadge,
  ReviewBadge,
  WorkedMinutes,
} from './ShiftStatusBadges';

export interface AttendanceHistoryProps {
  items: ShiftAssignment[];
  loading?: boolean;
  error?: string | null;
  onCorrection: (shift: ShiftAssignment) => void;
}

/** Ca đã kết thúc: giờ vào/ra thực tế, số phút làm, trạng thái duyệt và nút Giải trình. */
export const AttendanceHistory: React.FC<AttendanceHistoryProps> = ({
  items,
  loading,
  error,
  onCorrection,
}) => {
  const empty = !loading && !error && items.length === 0;

  return (
    <section
      aria-labelledby="attendance-history-title"
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 id="attendance-history-title" className="text-sm font-semibold text-[var(--text-main)]">
            Lịch sử chấm công
          </h2>
        </div>
        <span className="text-xs text-[var(--text-muted)]">30 ngày gần nhất</span>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">Đang tải lịch sử…</p>
      ) : error ? (
        <p role="alert" className="py-4 text-center text-sm text-[var(--status-occ)]">
          {error}
        </p>
      ) : empty ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">
          Chưa có ca nào kết thúc trong 30 ngày gần nhất.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border-main)]">
          {items.map((shift) => {
            const attendance = shift.attendance;
            // Chỉ giải trình ca đã/đang diễn ra; bỏ qua ca đã bị huỷ phân công.
            const canCorrect =
              shift.phase === 'Finished' || shift.phase === 'MissingClockOut' || shift.phase === 'Absent';
            return (
              <li key={shift.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      {shift.shiftName}
                      <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                        {formatWorkDate(shift.workDate)}
                      </span>
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Ca {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}
                      {shift.lotName ? ` · ${shift.lotName}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <PhaseBadge phase={shift.phase} />
                    {attendance && <ReviewBadge status={attendance.reviewStatus} />}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-1.5">
                    <span className="block text-[var(--text-muted)]">Vào ca</span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {formatTime(attendance?.clockInAt)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-1.5">
                    <span className="block text-[var(--text-muted)]">Ra ca</span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {formatTime(attendance?.clockOutAt)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-1.5">
                    <span className="block text-[var(--text-muted)]">Đã làm</span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {attendance ? formatMinutes(attendance.workedMinutes) : '—'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-1.5">
                    <span className="block text-[var(--text-muted)]">Ban đêm</span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {attendance ? formatMinutes(attendance.nightMinutes) : '—'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    {attendance ? <FaceBadge face={attendance.clockInFace} /> : <WorkedMinutes label="Chưa chấm công" />}
                    {shift.isLate && (
                      <span className="text-xs text-[var(--status-res)]">Muộn {shift.lateMinutes} phút</span>
                    )}
                    {shift.isEarlyLeave && (
                      <span className="text-xs text-[var(--status-res)]">
                        Ra sớm {shift.earlyLeaveMinutes} phút
                      </span>
                    )}
                    {(attendance?.clockInOutsideGeofence || attendance?.clockOutOutsideGeofence) && (
                      <OutsideGeofenceNote />
                    )}
                  </div>
                  {canCorrect && (
                    <button
                      type="button"
                      onClick={() => onCorrection(shift)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                    >
                      <FileClock className="size-3.5" aria-hidden="true" />
                      Giải trình
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default AttendanceHistory;
