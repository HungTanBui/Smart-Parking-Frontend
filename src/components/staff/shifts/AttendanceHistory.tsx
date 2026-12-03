import React, { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, FileClock, History } from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { formatMinutes, formatTime, formatWorkDate } from './shiftFormat';
import {
  FaceBadge,
  OutsideGeofenceNote,
  PhaseBadge,
  ReviewBadge,
  WorkedMinutes,
} from './ShiftStatusBadges';
import { pageOf, useFitRows } from '@/components/manager/shifts/useFitRows';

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
  // Số ca mỗi trang vừa phần màn hình còn lại, để trang không phải cuộn dọc.
  const fit = useFitRows<HTMLUListElement>({ rowSelector: 'li', fallbackRow: 112, reserve: 125, min: 1 });
  const [page, setPage] = useState(1);
  const paged = pageOf(items, page, fit.count);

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
        <ul ref={fit.ref} className="flex flex-col divide-y divide-[var(--border-main)]">
          {paged.items.map((shift) => {
            const attendance = shift.attendance;
            // Chỉ giải trình ca đã/đang diễn ra; bỏ qua ca đã bị huỷ phân công.
            const canCorrect =
              shift.phase === 'Finished' || shift.phase === 'MissingClockOut' || shift.phase === 'Absent';
            return (
              <li key={shift.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-base font-bold text-[var(--text-main)]">
                    {shift.shiftName}
                    <span className="ml-2 font-normal text-[var(--text-muted)]">{formatWorkDate(shift.workDate)}</span>
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <PhaseBadge phase={shift.phase} />
                    {attendance && <ReviewBadge status={attendance.reviewStatus} />}
                  </div>
                </div>

                <div className="grid grid-cols-[auto_1fr] gap-x-4 text-sm tabular-nums">
                  <div className="flex flex-col border-r border-[var(--border-main)] pr-4">
                    <span className="text-xs text-[var(--text-muted)]">Giờ làm</span>
                    <span className="text-[var(--text-main)]">
                      Vào <b>{formatTime(attendance?.clockInAt)}</b> → Ra <b>{formatTime(attendance?.clockOutAt)}</b>
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs text-[var(--text-muted)]">Tổng</span>
                    <span className="text-[var(--text-main)]">
                      <b>{attendance ? formatMinutes(attendance.workedMinutes) : '—'}</b>
                      {attendance && attendance.nightMinutes > 0 && (
                        <span className="ml-2 border-l border-[var(--border-main)] pl-2 text-[var(--text-muted)]">
                          Đêm {formatMinutes(attendance.nightMinutes)}
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    {attendance ? <FaceBadge face={attendance.clockInFace} /> : <WorkedMinutes label="Chưa chấm công" />}
                    {shift.isLate && (
                      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                        <AlertTriangle className="size-3.5" aria-hidden="true" />
                        Vào muộn {shift.lateMinutes} phút
                      </span>
                    )}
                    {shift.isEarlyLeave && (
                      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                        <AlertTriangle className="size-3.5" aria-hidden="true" />
                        Ra sớm {shift.earlyLeaveMinutes} phút
                      </span>
                    )}
                    {(attendance?.clockInOutsideGeofence || attendance?.clockOutOutsideGeofence) && <OutsideGeofenceNote />}
                  </div>
                  {canCorrect && (
                    <button
                      type="button"
                      onClick={() => onCorrection(shift)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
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
      {!loading && !error && paged.totalPages > 1 && (
        <nav className="flex items-center justify-between border-t border-[var(--border-main)] pt-2.5 text-xs" aria-label="Trang lịch sử">
          <span className="text-[var(--text-muted)]">{paged.totalCount} ca</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage(paged.page - 1)}
              disabled={paged.page <= 1}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Trang trước"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[44px] text-center font-semibold tabular-nums">
              {paged.page} / {paged.totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(paged.page + 1)}
              disabled={paged.page >= paged.totalPages}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Trang sau"
            >
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </section>
  );
};

export default AttendanceHistory;
