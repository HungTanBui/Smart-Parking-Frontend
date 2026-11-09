import React from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { formatTime, formatWorkDate, vnToday } from './shiftFormat';
import { PhaseBadge, PositionBadge } from './ShiftStatusBadges';

export interface WeekShiftListProps {
  shifts: ShiftAssignment[];
  loading?: boolean;
}

/** Danh sách ca của tuần: mỗi ngày một nhóm, ca hôm nay được đánh dấu. */
export const WeekShiftList: React.FC<WeekShiftListProps> = ({ shifts, loading }) => {
  const today = vnToday();

  return (
    <section
      aria-labelledby="week-shifts-title"
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5"
    >
      <div className="flex items-center gap-2">
        <CalendarDays className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
        <h2 id="week-shifts-title" className="text-sm font-semibold text-[var(--text-main)]">
          Ca làm tuần này
        </h2>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">Đang tải lịch ca…</p>
      ) : shifts.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">
          Tuần này bạn chưa được phân ca nào.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shifts.map((shift) => {
            const isToday = shift.workDate === today;
            return (
              <li
                key={shift.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  isToday
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]'
                }`}
              >
                <div className="flex min-w-0 flex-col">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    {formatWorkDate(shift.workDate)}
                    {isToday ? ' · Hôm nay' : ''}
                  </span>
                  <span className="truncate text-sm font-semibold text-[var(--text-main)]">
                    {shift.shiftName} · {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}
                  </span>
                  {shift.breakStartsAt && shift.breakEndsAt && (
                    <span className="text-xs tabular-nums text-[var(--text-muted)]">
                      Nghỉ {formatTime(shift.breakStartsAt)}–{formatTime(shift.breakEndsAt)}
                    </span>
                  )}
                  {shift.lotName && (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <MapPin className="size-3" aria-hidden="true" />
                      {shift.lotName}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <PositionBadge position={shift.position} />
                  <PhaseBadge phase={shift.phase} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default WeekShiftList;
