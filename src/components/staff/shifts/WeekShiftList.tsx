import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { ATTENDANCE_PHASE_LABELS, type AttendancePhase, type ShiftAssignment } from '@/domain/entities/shift.entity';
import { shiftTone, type ShiftTone } from '@/components/manager/shifts/shiftFormat';
import { ShiftService } from '@/services/api/shift.service';
import { formatTime, vnToday } from './shiftFormat';
import ShiftDetailDialog from './ShiftDetailDialog';

export interface WeekShiftListProps {
  /** Ca của tuần hiện tại (trang đã tải sẵn). */
  shifts: ShiftAssignment[];
  loading?: boolean;
  className?: string;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Cùng màu với lịch phân công của quản lý. */
const TONE: Record<ShiftTone, { chip: string; bar: string; label: string }> = {
  morning: { chip: 'bg-amber-400/30 border-amber-500/70', bar: 'bg-amber-500', label: 'Ca sáng' },
  afternoon: { chip: 'bg-orange-400/30 border-orange-500/70', bar: 'bg-orange-500', label: 'Ca chiều' },
  night: { chip: 'bg-indigo-400/30 border-indigo-500/70', bar: 'bg-indigo-500', label: 'Ca tối' },
};

const PHASE_DOT: Record<AttendancePhase, string> = {
  Upcoming: 'bg-slate-400',
  Open: 'bg-sky-500',
  Working: 'bg-sky-500',
  Finished: 'bg-[var(--status-avail)]',
  Absent: 'bg-[var(--status-occ)]',
  MissingClockOut: 'bg-[var(--status-res)]',
};

const LEGEND: { phase: AttendancePhase; label: string }[] = [
  { phase: 'Upcoming', label: 'Sắp tới' },
  { phase: 'Working', label: 'Đang mở / đang làm' },
  { phase: 'Finished', label: 'Đã xong' },
  { phase: 'Absent', label: 'Vắng' },
  { phase: 'MissingClockOut', label: 'Thiếu giờ ra' },
];

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const ddmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

const Dot: React.FC<{ phase: AttendancePhase }> = ({ phase }) => (
  <span className={`size-2 shrink-0 rounded-full ${PHASE_DOT[phase] ?? PHASE_DOT.Upcoming}`} aria-hidden="true" />
);

/** Lịch ca của tôi theo tuần: dòng là ca, cột là ngày (giống lịch phân công của quản lý). */
export const WeekShiftList: React.FC<WeekShiftListProps> = ({ shifts, loading, className = '' }) => {
  const today = vnToday();
  const thisMonday = mondayOf(today);
  const [monday, setMonday] = useState(thisMonday);
  const [other, setOther] = useState<{ monday: string; shifts: ShiftAssignment[] } | null>(null);
  const [otherError, setOtherError] = useState<string | null>(null);
  const isThisWeek = monday === thisMonday;
  const [detail, setDetail] = useState<ShiftAssignment | null>(null);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);

  // Tuần khác tuần hiện tại: tự tải.
  useEffect(() => {
    if (isThisWeek) return;
    let cancelled = false;
    setOtherError(null);
    ShiftService.getMyShifts(monday, addDays(monday, 6))
      .then((data) => !cancelled && setOther({ monday, shifts: data }))
      .catch(() => !cancelled && setOtherError('Không tải được lịch ca của tuần này.'));
    return () => {
      cancelled = true;
    };
  }, [monday, isThisWeek]);

  const weekShifts = isThisWeek ? shifts : other?.monday === monday ? other.shifts : null;
  const busy = isThisWeek ? loading : weekShifts === null && !otherError;

  /** Mỗi ca tôi làm trong tuần là một dòng, xếp theo giờ bắt đầu. */
  const rows = useMemo(() => {
    const map = new Map<string, { id: string; name: string; start: string; hours: string; breakLabel: string | null }>();
    (weekShifts ?? []).forEach((s) => {
      if (map.has(s.shiftId)) return;
      map.set(s.shiftId, {
        id: s.shiftId,
        name: s.shiftName,
        start: formatTime(s.startsAt),
        hours: `${formatTime(s.startsAt)}–${formatTime(s.endsAt)}`,
        breakLabel: s.breakStartsAt && s.breakEndsAt ? `nghỉ ${formatTime(s.breakStartsAt)}–${formatTime(s.breakEndsAt)}` : null,
      });
    });
    return [...map.values()].sort((a, b) => a.start.localeCompare(b.start));
  }, [weekShifts]);

  const lotName = weekShifts?.find((s) => s.lotName)?.lotName ?? null;
  const navClass =
    'inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)]';

  return (
    <section
      aria-labelledby="week-shifts-title"
      className={`flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarDays className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 id="week-shifts-title" className="text-sm font-semibold text-[var(--text-main)]">
            {isThisWeek ? 'Ca làm tuần này' : 'Ca làm theo tuần'}
          </h2>
          {weekShifts && <span className="text-xs text-[var(--text-muted)]">· {weekShifts.length} ca</span>}
          {lotName && (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <MapPin className="size-3" aria-hidden="true" />
              {lotName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMonday(addDays(monday, -7))} className={navClass} aria-label="Tuần trước">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-[120px] text-center text-xs font-semibold tabular-nums" aria-live="polite">
            {ddmm(days[0])} – {ddmm(days[6])}
          </span>
          <button type="button" onClick={() => setMonday(addDays(monday, 7))} className={navClass} aria-label="Tuần sau">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
          {!isThisWeek && (
            <button
              type="button"
              onClick={() => setMonday(thisMonday)}
              className="ml-1 cursor-pointer rounded-lg border border-[var(--border-main)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--bg-surface-2)]"
            >
              Tuần này
            </button>
          )}
        </div>
      </div>

      {busy ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">Đang tải lịch ca…</p>
      ) : otherError && !isThisWeek ? (
        <p role="alert" className="py-6 text-center text-sm text-[var(--status-occ)]">
          {otherError}
        </p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">Tuần này bạn chưa được phân ca nào.</p>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-main)]">
          <div className="flex-1 overflow-x-auto">
            <table className="h-full w-full min-w-[680px] table-fixed border-collapse text-left text-xs">
              <caption className="sr-only">Lịch ca của tôi theo ca và ngày</caption>
              <colgroup>
                <col className="w-32" />
                {days.map((d) => (
                  <col key={d} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th scope="col" className="px-3 py-2.5">Ca</th>
                  {days.map((date, i) => (
                    <th
                      key={date}
                      scope="col"
                      aria-current={date === today ? 'date' : undefined}
                      className={`px-2 py-2.5 text-center ${date === today ? 'bg-[var(--primary-soft)] text-[var(--primary)]' : ''}`}
                    >
                      {WEEKDAYS[i]} {ddmm(date)}
                      {date === today && <span className="block text-[10px] font-semibold normal-case">Hôm nay</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-main)]">
                {rows.map((row) => {
                  const tone = TONE[shiftTone(row.start)];
                  return (
                    <tr key={row.id} className="align-top">
                      <th scope="row" className="px-3 py-2.5 font-normal">
                        <div className="flex gap-2">
                          <span className={`w-1 self-stretch rounded-full ${tone.bar}`} aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[var(--text-main)]">{row.name}</div>
                            <div className="text-[11px] font-semibold tabular-nums">{row.hours}</div>
                            {row.breakLabel && (
                              <div className="text-[10px] tabular-nums text-[var(--text-muted)]">{row.breakLabel}</div>
                            )}
                          </div>
                        </div>
                      </th>
                      {days.map((date) => {
                        const cell = (weekShifts ?? []).filter((s) => s.shiftId === row.id && s.workDate === date);
                        return (
                          <td key={date} className={`p-1.5 ${date === today ? 'bg-[var(--primary-soft)]/40' : ''}`}>
                            {cell.map((s) => (
                              <button
                                type="button"
                                key={s.id}
                                onClick={() => setDetail(s)}
                                className={`flex h-12 cursor-pointer text-left transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-[var(--primary)] w-full min-w-0 flex-col justify-center rounded-lg border px-2 text-[11px] leading-tight ${tone.chip}`}
                                title={`${s.shiftName} ${ddmm(date)} · ${s.position} · ${ATTENDANCE_PHASE_LABELS[s.phase] ?? s.phase}`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--text-main)]">
                                  <Dot phase={s.phase} />
                                  <span className="truncate">{s.position}</span>
                                </span>
                                <span className="block truncate pl-3.5 text-[10px] text-[var(--text-muted)]">
                                  {ATTENDANCE_PHASE_LABELS[s.phase] ?? s.phase}
                                </span>
                              </button>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-2 text-[11px] text-[var(--text-muted)]"
            aria-label="Chú thích"
          >
            {(['morning', 'afternoon', 'night'] as ShiftTone[]).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <span className={`size-3 rounded border ${TONE[t].chip}`} aria-hidden="true" />
                {TONE[t].label}
              </span>
            ))}
            <span className="h-3 w-px bg-[var(--border-main)]" aria-hidden="true" />
            {LEGEND.map((item) => (
              <span key={item.phase} className="inline-flex items-center gap-1.5">
                <Dot phase={item.phase} />
                {item.label}
              </span>
            ))}
          </div>
        </div>
      )}
    {detail && <ShiftDetailDialog shift={detail} onClose={() => setDetail(null)} />}
    </section>
  );
};

export default WeekShiftList;
