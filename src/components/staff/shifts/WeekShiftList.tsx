import React from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { formatTime, vnToday } from './shiftFormat';
import { PhaseBadge, PositionBadge } from './ShiftStatusBadges';

export interface WeekShiftListProps {
  shifts: ShiftAssignment[];
  loading?: boolean;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Bảy ngày (T2 → CN) của tuần chứa ngày `today`. */
const weekOf = (today: string) => {
  const offset = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

/** Ca của tuần dạng 7 cột theo ngày (ngày không có ca ghi "Nghỉ"); ngày hôm nay được tô. */
export const WeekShiftList: React.FC<WeekShiftListProps> = ({ shifts, loading }) => {
  const today = vnToday();
  const days = weekOf(today);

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
        {!loading && <span className="text-xs text-[var(--text-muted)]">· {shifts.length} ca</span>}
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">Đang tải lịch ca…</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {days.map((date, index) => {
            const isToday = date === today;
            const dayShifts = shifts.filter((s) => s.workDate === date);
            return (
              <li
                key={date}
                className={`flex min-h-[112px] flex-col gap-1.5 rounded-xl border p-2.5 ${
                  isToday
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]'
                }`}
              >
                <span className={`text-xs font-bold ${isToday ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'}`}>
                  {WEEKDAYS[index]} {date.slice(8, 10)}/{date.slice(5, 7)}
                  {isToday ? ' · Hôm nay' : ''}
                </span>
                {dayShifts.length === 0 ? (
                  <span className="my-auto text-center text-xs text-[var(--text-muted)]">Nghỉ</span>
                ) : (
                  dayShifts.map((shift) => (
                    <div key={shift.id} className="flex flex-col gap-1">
                      <span className="text-sm font-semibold leading-tight text-[var(--text-main)]">{shift.shiftName}</span>
                      <span className="text-xs font-semibold tabular-nums text-[var(--text-main)]">
                        {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}
                      </span>
                      {shift.breakStartsAt && shift.breakEndsAt && (
                        <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                          Nghỉ {formatTime(shift.breakStartsAt)}–{formatTime(shift.breakEndsAt)}
                        </span>
                      )}
                      {shift.lotName && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                          <MapPin className="size-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{shift.lotName}</span>
                        </span>
                      )}
                      <div className="mt-1 flex flex-wrap gap-1">
                        <PositionBadge position={shift.position} />
                        <PhaseBadge phase={shift.phase} />
                      </div>
                    </div>
                  ))
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default WeekShiftList;
