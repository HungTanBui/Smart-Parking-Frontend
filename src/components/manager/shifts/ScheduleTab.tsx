import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus, RefreshCw, Users } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import { staffInitials } from '@/components/manager/staffFormat';
import AssignShiftsDialog from '@/components/manager/shifts/AssignShiftsDialog';
import AssignmentDetailDialog from '@/components/manager/shifts/AssignmentDetailDialog';
import ReplaceStaffDialog from '@/components/manager/shifts/ReplaceStaffDialog';
import VacancyDialog from '@/components/manager/shifts/VacancyDialog';
import ManagerDialog from '@/components/manager/ManagerDialog';
import {
  addDays,
  assignmentBreakLabel,
  assignmentHoursLabel,
  assignmentPaidMinutes,
  currentMonday,
  formatDate,
  formatTime,
  hoursText,
  lateMinutesOf,
  shiftBreakLabel,
  shiftHoursLabel,
  shiftTone,
  type ShiftTone,
  todayVn,
  weekdayDateLabel,
  weekDates,
} from '@/components/manager/shifts/shiftFormat';
import {
  ATTENDANCE_PHASE_LABELS,
  type AssignShiftsRequest,
  type AttendancePhase,
  type ScheduleStaff,
  type ShiftAssignment,
  type Vacancy,
} from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';
import { useAvailableHeight } from '@/components/manager/shifts/useFitRows';

const fetchSchedule = (lotId: string, from: string, to: string) => ShiftService.getSchedule(lotId, from, to);
const fetchShifts = (lotId: string) => ShiftService.getShifts(lotId, false);
const fetchPositions = (lotId: string) => ShiftService.getPositions(lotId, false);

type ViewMode = 'shift' | 'staff';



/** Màu theo loại ca (sáng / chiều / tối) – nhìn là biết ca nào, không trùng màu trạng thái. */
const TONE_CLASS: Record<ShiftTone, { chip: string; bar: string; label: string }> = {
  morning: { chip: 'bg-amber-400/30 border-amber-500/70', bar: 'bg-amber-500', label: 'Ca sáng' },
  afternoon: { chip: 'bg-orange-400/30 border-orange-500/70', bar: 'bg-orange-500', label: 'Ca chiều' },
  night: { chip: 'bg-indigo-400/30 border-indigo-500/70', bar: 'bg-indigo-500', label: 'Ca tối' },
};

/** Chấm trạng thái chấm công: xám sắp tới, xanh dương đang làm, xanh lá xong, đỏ vắng, vàng thiếu giờ ra. */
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

const PhaseDot: React.FC<{ phase: AttendancePhase }> = ({ phase }) => (
  <span
    className={`w-2 h-2 rounded-full shrink-0 ${PHASE_DOT[phase] ?? PHASE_DOT.Upcoming}`}
    title={ATTENDANCE_PHASE_LABELS[phase] ?? phase}
    aria-hidden="true"
  />
);

/** Một dòng ca trong chế độ "Theo ca": lấy từ danh sách ca, hoặc từ phân công khi ca đã ngưng. */
interface ShiftRow {
  id: string;
  name: string;
  hours: string;
  breakLabel: string | null;
  tone: ShiftTone;
  inactive: boolean;
}

interface ScheduleTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

type SelectedChip = { assignment: ShiftAssignment; staffName: string };
type AssignTarget = { staffUserId?: string; shiftId?: string; date?: string };

const selectClass =
  'px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] text-xs font-semibold cursor-pointer hover:border-[var(--primary)]/50';
const navButtonClass =
  'p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] cursor-pointer';
const addButtonClass =
  'w-full py-1 rounded-lg border border-dashed border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)]/50 cursor-pointer flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity';

const LATE_CHIP_CLASS = 'bg-[var(--status-error-bg)] border-[var(--status-error)]/60';
const isLateUnclocked = (a: ShiftAssignment) => Boolean(a.isMissingClockIn) && !a.attendance?.clockInAt && a.phase !== 'Absent';

/**
 * Tab "Lịch phân công". Mặc định "Theo ca": dòng là ca, ô là người trực – thấy ngay ca nào thiếu người.
 * "Theo nhân viên": dòng là người – xem lịch tuần của từng người.
 */
export const ScheduleTab: React.FC<ScheduleTabProps> = ({ lotId, version, onChanged }) => {
  const [monday, setMonday] = useState(() => currentMonday());
  const [localVersion, setLocalVersion] = useState(0);
  const [view, setView] = useState<ViewMode>('shift');
  const [highlight, setHighlight] = useState('');
  // Bảng cuộn bên trong, chừa chỗ cho chú thích và dòng tổng giờ bên dưới.
  const gridBox = useAvailableHeight(view === 'shift' ? 130 : 80);
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [selected, setSelected] = useState<SelectedChip | null>(null);
  const [replacing, setReplacing] = useState<SelectedChip | null>(null);
  const [selectedVacancy, setSelectedVacancy] = useState<Vacancy | null>(null);
  const [openCell, setOpenCell] = useState<{ row: ShiftRow; date: string } | null>(null);

  const dates = useMemo(() => weekDates(monday), [monday]);
  const from = dates[0];
  const to = dates[6];
  const reload = () => setLocalVersion((v) => v + 1);

  const scheduleQuery = useApiQuery([lotId, from, to], fetchSchedule, version + localVersion, 'Không tải được lịch phân công.');
  const shiftsQuery = useApiQuery([lotId], fetchShifts, version + localVersion, 'Không tải được danh sách ca.');
  const positionsQuery = useApiQuery([lotId], fetchPositions, version + localVersion, 'Không tải được danh sách vị trí.');

  const staff: ScheduleStaff[] = useMemo(() => scheduleQuery.data?.staff ?? [], [scheduleQuery.data]);
  const assignments = useMemo(() => scheduleQuery.data?.assignments ?? [], [scheduleQuery.data]);
  const vacancies = useMemo(() => scheduleQuery.data?.vacancies ?? [], [scheduleQuery.data]);
  const warnings = scheduleQuery.data?.warnings ?? [];
  const shifts = useMemo(() => shiftsQuery.data ?? [], [shiftsQuery.data]);
  const positions = positionsQuery.data ?? [];

  const staffName = (staffUserId: string) =>
    staff.find((s) => s.staffUserId === staffUserId)?.fullName ?? 'Không rõ tên';

  const group = (keyOf: (a: ShiftAssignment) => string) => {
    const map = new Map<string, ShiftAssignment[]>();
    assignments.forEach((a) => map.set(keyOf(a), [...(map.get(keyOf(a)) ?? []), a]));
    return map;
  };
  const byStaffAndDate = useMemo(() => group((a) => `${a.staffUserId}|${a.workDate}`), [assignments]); // eslint-disable-line react-hooks/exhaustive-deps
  const byShiftAndDate = useMemo(() => group((a) => `${a.shiftId}|${a.workDate}`), [assignments]); // eslint-disable-line react-hooks/exhaustive-deps

  const vacanciesByShiftAndDate = useMemo(() => {
    const map = new Map<string, Vacancy[]>();
    vacancies.forEach((v) => {
      const key = `${v.shiftId}|${v.workDate}`;
      map.set(key, [...(map.get(key) ?? []), v]);
    });
    return map;
  }, [vacancies]);

  const vacanciesByDate = useMemo(() => {
    const map = new Map<string, number>();
    vacancies.forEach((v) => map.set(v.workDate, (map.get(v.workDate) ?? 0) + 1));
    return map;
  }, [vacancies]);

  /** Ca đang dùng theo giờ bắt đầu, cộng ca đã ngưng nhưng vẫn còn phân công hoặc ca trống trong tuần. */
  const shiftRows: ShiftRow[] = useMemo(() => {
    const rows: ShiftRow[] = [...shifts]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => ({
        id: s.id,
        name: s.name,
        hours: shiftHoursLabel(s),
        breakLabel: shiftBreakLabel(s),
        tone: shiftTone(s.startTime),
        inactive: false,
      }));
    assignments.forEach((a) => {
      if (rows.some((r) => r.id === a.shiftId)) return;
      rows.push({
        id: a.shiftId,
        name: a.shiftName,
        hours: assignmentHoursLabel(a),
        breakLabel: assignmentBreakLabel(a),
        tone: shiftTone(formatTime(a.startsAt)),
        inactive: true,
      });
    });
    vacancies.forEach((v) => {
      if (rows.some((r) => r.id === v.shiftId)) return;
      rows.push({
        id: v.shiftId,
        name: v.shiftName,
        hours: assignmentHoursLabel(v),
        breakLabel: null,
        tone: shiftTone(formatTime(v.startsAt)),
        inactive: true,
      });
    });
    return rows;
  }, [shifts, assignments, vacancies]);

  const weeklyMinutes = useMemo(() => {
    const map = new Map<string, number>();
    assignments.forEach((a) => map.set(a.staffUserId, (map.get(a.staffUserId) ?? 0) + assignmentPaidMinutes(a)));
    return map;
  }, [assignments]);

  const peopleOn = (date: string) => new Set(assignments.filter((a) => a.workDate === date).map((a) => a.staffUserId)).size;

  const assign = async (request: AssignShiftsRequest): Promise<number> => {
    const created = await ShiftService.assignShifts(lotId, request);
    return created.length;
  };

  const remove = async (assignmentId: string, keepVacancy?: boolean) => {
    if (keepVacancy) await ShiftService.removeAssignment(lotId, assignmentId, true);
    else await ShiftService.removeAssignment(lotId, assignmentId);
  };

  const today = todayVn();
  const chipLabel = (a: ShiftAssignment) =>
    `${a.shiftName} ${assignmentHoursLabel(a)} ${a.position} ngày ${formatDate(a.workDate)} của ${staffName(a.staffUserId)}`;
  const dimmed = (a: ShiftAssignment) => (highlight && a.staffUserId !== highlight ? 'opacity-30' : '');
  const dayHeaderClass = (date: string) =>
    `py-3 px-2 text-center font-bold ${date === today ? 'text-[var(--primary)] bg-[var(--primary-soft)]' : ''}`;
  const dayCellClass = (date: string) => `p-1.5 align-top ${date === today ? 'bg-[var(--primary-soft)]/40' : ''}`;

  const dayHeaders = dates.map((date) => {
    const vacancyCount = vacanciesByDate.get(date) ?? 0;
    return (
      <th key={date} scope="col" className={dayHeaderClass(date)} aria-current={date === today ? 'date' : undefined}>
        {weekdayDateLabel(date)}
        {date === today && <span className="block text-[10px] font-semibold normal-case">Hôm nay</span>}
        {vacancyCount > 0 && (
          <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold normal-case bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning)]">
            {vacancyCount} ca thiếu người
          </span>
        )}
      </th>
    );
  });

  const colgroup = (
    <colgroup>
      <col className="w-48" />
      {dates.map((d) => (
        <col key={d} />
      ))}
    </colgroup>
  );

  const shiftView = (
    <table className="w-full min-w-[900px] table-fixed text-left border-collapse text-xs">
      <caption className="sr-only">Lịch phân công theo ca và ngày</caption>
      {colgroup}
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
          <th scope="col" className="py-3 px-4 sticky left-0 bg-[var(--bg-surface-2)]">Ca</th>
          {dayHeaders}
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--border-main)]">
        {shiftRows.map((row) => (
          <tr key={row.id} className="align-top">
            <th scope="row" className="py-3 px-4 font-normal sticky left-0 bg-[var(--bg-surface)]">
              <div className="flex gap-2.5">
                <span className={`w-1 self-stretch rounded-full ${TONE_CLASS[row.tone].bar}`} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {row.name}
                    {row.inactive && <span className="ml-1 text-[10px] font-semibold text-[var(--text-muted)]">(đã ngưng)</span>}
                  </div>
                  <div className="text-[11px] font-semibold tabular-nums">{row.hours}</div>
                  {row.breakLabel && (
                    <div className="text-[10px] font-medium tabular-nums text-[var(--text-muted)]">{row.breakLabel}</div>
                  )}
                </div>
              </div>
            </th>
            {dates.map((date) => {
              const all = byShiftAndDate.get(`${row.id}|${date}`) ?? [];
              const cellVacancies = vacanciesByShiftAndDate.get(`${row.id}|${date}`) ?? [];
              return (
                <td key={date} className={`group ${dayCellClass(date)}`}>
                  <div className="flex flex-col gap-1 min-h-14">
                    {all.length === 1 && (() => {
                      const late = isLateUnclocked(all[0]);
                      const lateMins = late ? lateMinutesOf(all[0]) : 0;
                      return (
                        <button
                          type="button"
                          onClick={() => setSelected({ assignment: all[0], staffName: staffName(all[0].staffUserId) })}
                          className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] leading-tight cursor-pointer hover:brightness-95 transition ${late ? LATE_CHIP_CLASS : TONE_CLASS[row.tone].chip} ${dimmed(all[0])}`}
                          aria-label={chipLabel(all[0])}
                        >
                          <span className="flex items-center gap-1.5 font-semibold">
                            <PhaseDot phase={all[0].phase} />
                            <span className="truncate">{staffName(all[0].staffUserId)}</span>
                          </span>
                          <span className="block pl-3.5 text-[10px] text-[var(--text-muted)] truncate">{all[0].position}</span>
                          {late && (
                            <span className="block pl-3.5 text-[10px] font-bold text-[var(--status-error)]">
                              Chưa chấm công{lateMins > 0 ? ` (${lateMins} phút)` : ''}
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    {all.length > 1 && (() => {
                      // Người đang được tô sáng đứng đầu, còn lại gom thành "+N người khác".
                      const first = all.find((a) => a.staffUserId === highlight) ?? all[0];
                      const dim = highlight && !all.some((a) => a.staffUserId === highlight) ? 'opacity-30' : '';
                      const lateCount = all.filter(isLateUnclocked).length;
                      return (
                        <button
                          type="button"
                          onClick={() => setOpenCell({ row, date })}
                          className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] leading-tight cursor-pointer hover:brightness-95 transition ${lateCount > 0 ? LATE_CHIP_CLASS : TONE_CLASS[row.tone].chip} ${dim}`}
                          aria-label={`${row.name} ngày ${formatDate(date)}: ${all.length} người`}
                        >
                          <span className="flex items-center gap-1.5 font-semibold">
                            <PhaseDot phase={first.phase} />
                            <span className="truncate">{staffName(first.staffUserId)}</span>
                          </span>
                          <span className="block pl-3.5 text-[10px] font-semibold text-[var(--text-muted)]">
                            +{all.length - 1} người khác
                          </span>
                          {lateCount > 0 && (
                            <span className="block pl-3.5 text-[10px] font-bold text-[var(--status-error)]">
                              {lateCount} chưa chấm công
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    {cellVacancies.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVacancy(v)}
                        className="w-full text-left px-2 py-1.5 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[11px] leading-tight cursor-pointer hover:brightness-95 transition"
                        aria-label={`Ca trống ${v.shiftName} ngày ${formatDate(v.workDate)}: ${v.reasonText}`}
                      >
                        <span className="flex items-center gap-1.5 font-semibold text-[var(--warning-card-title)]">
                          <AlertTriangle size={12} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">Thiếu 1 người</span>
                        </span>
                        <span className="block pl-3.5 text-[10px] text-[var(--warning-card-text)] truncate">
                          Lý do: {v.reasonText}
                          {v.formerStaffName ? ` (${v.formerStaffName})` : ''}
                        </span>
                      </button>
                    ))}
                    {all.length === 0 && cellVacancies.length === 0 && !row.inactive && (
                      <span className="text-[10px] text-[var(--text-muted)] italic px-1 group-hover:hidden">Chưa có ai</span>
                    )}
                    {!row.inactive && (
                      <button
                        type="button"
                        onClick={() => setAssignTarget({ shiftId: row.id, date, staffUserId: highlight || undefined })}
                        className={addButtonClass}
                        aria-label={`Phân công ${row.name} ngày ${formatDate(date)}`}
                        title="Phân công ca"
                      >
                        <Plus size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[11px] text-[var(--text-muted)]">
          <th scope="row" className="py-2 px-4 font-bold sticky left-0 bg-[var(--bg-surface-2)]">Số người trực</th>
          {dates.map((date) => (
            <td key={date} className="py-2 px-2 text-center font-semibold tabular-nums">
              {peopleOn(date)}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );

  const staffView = (
    <table className="w-full min-w-[900px] table-fixed text-left border-collapse text-xs">
      <caption className="sr-only">Lịch phân công ca theo nhân viên và ngày</caption>
      {colgroup}
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
          <th scope="col" className="py-3 px-4 sticky left-0 bg-[var(--bg-surface-2)]">Nhân viên</th>
          {dayHeaders}
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--border-main)]">
        {staff.map((person) => (
          <tr key={person.staffUserId} className="align-top">
            <th scope="row" className="py-3 px-4 font-normal sticky left-0 bg-[var(--bg-surface)]">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-[11px] shrink-0 border border-[var(--border-main)]"
                >
                  {staffInitials(person.fullName)}
                </span>
                <div className="min-w-0">
                  <div className={`text-sm font-semibold truncate ${person.fullName ? '' : 'text-[var(--text-muted)] italic'}`}>
                    {staffName(person.staffUserId)}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                    {hoursText(weeklyMinutes.get(person.staffUserId) ?? 0)} / tuần
                  </div>
                </div>
              </div>
            </th>
            {dates.map((date) => {
              const cell = byStaffAndDate.get(`${person.staffUserId}|${date}`) ?? [];
              return (
                <td key={date} className={`group ${dayCellClass(date)}`}>
                  <div className="flex flex-col gap-1 min-h-14">
                    {cell.map((a) => {
                      const breakLabel = assignmentBreakLabel(a);
                      const late = isLateUnclocked(a);
                      const lateMins = late ? lateMinutesOf(a) : 0;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelected({ assignment: a, staffName: staffName(a.staffUserId) })}
                          className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] leading-tight cursor-pointer hover:brightness-95 transition ${late ? LATE_CHIP_CLASS : TONE_CLASS[shiftTone(formatTime(a.startsAt))].chip}`}
                          aria-label={chipLabel(a)}
                        >
                          <span className="flex items-center gap-1.5 font-semibold">
                            <PhaseDot phase={a.phase} />
                            <span className="truncate">{a.shiftName}</span>
                          </span>
                          <span className="block text-[10px] font-semibold tabular-nums">{assignmentHoursLabel(a)}</span>
                          {breakLabel && (
                            <span className="block text-[10px] tabular-nums text-[var(--text-muted)]">{breakLabel}</span>
                          )}
                          <span className="block text-[10px] text-[var(--text-muted)] truncate">{a.position}</span>
                          {late && (
                            <span className="block text-[10px] font-bold text-[var(--status-error)]">
                              Chưa chấm công{lateMins > 0 ? ` (${lateMins} phút)` : ''}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setAssignTarget({ staffUserId: person.staffUserId, date })}
                      className={addButtonClass}
                      aria-label={`Phân công cho ${staffName(person.staffUserId)} ngày ${formatDate(date)}`}
                      title="Phân công ca"
                    >
                      <Plus size={12} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <section className="flex flex-col gap-4" aria-label="Lịch phân công">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setMonday(addDays(monday, -7))} className={navButtonClass} aria-label="Tuần trước">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <div className="text-sm font-bold tabular-nums min-w-[190px] text-center" aria-live="polite">
            {formatDate(from)} – {formatDate(to)}
          </div>
          <button type="button" onClick={() => setMonday(addDays(monday, 7))} className={navButtonClass} aria-label="Tuần sau">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <SecondaryButton onClick={() => setMonday(currentMonday())} className="!px-2.5 !py-1.5 !text-xs">
            Tuần này
          </SecondaryButton>
        </div>
        <div className="flex gap-2">
          <SecondaryButton onClick={reload} disabled={scheduleQuery.loading}>
            <RefreshCw size={15} className={scheduleQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </SecondaryButton>
          <PrimaryButton onClick={() => setAssignTarget({})}>
            <Plus size={15} aria-hidden="true" />
            Phân công
          </PrimaryButton>
        </div>
      </div>

      {warnings.length > 0 && (
        <div role="status" aria-label="Cảnh báo luật lao động" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
          <p className="font-bold text-amber-700 dark:text-amber-300 mb-1">Lịch tuần này vi phạm thời giờ làm việc ({warnings.length})</p>
          <ul className="flex flex-col gap-0.5">
            {warnings.map((w) => (
              <li key={`${w.staffUserId}-${w.code}-${w.date}`}>
                <span className="font-semibold">{staffName(w.staffUserId)}</span> · {formatDate(w.date)}: {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {scheduleQuery.error && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice type="error" text={scheduleQuery.error} />
          <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>
        </div>
      )}
      {shiftsQuery.error && <Notice type="error" text={shiftsQuery.error} />}

      {!scheduleQuery.data && !scheduleQuery.error ? (
        <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
          <RefreshCw size={22} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs text-[var(--text-muted)]">Đang tải lịch phân công...</span>
        </div>
      ) : staff.length === 0 && vacancies.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <Users size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Bãi chưa có nhân viên nào đang trực.</span>
          <span className="text-xs">Phân công nhân viên vào bãi ở trang Nhân viên trước khi xếp ca.</span>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-end gap-3 text-[11px] text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={view}
                onChange={(e) => setView(e.target.value as ViewMode)}
                aria-label="Cách xem lịch"
                className={selectClass}
              >
                <option value="shift">Xem theo ca</option>
                <option value="staff">Xem theo nhân viên</option>
              </select>
              {view === 'shift' && (
                <select
                  value={highlight}
                  onChange={(e) => setHighlight(e.target.value)}
                  aria-label="Làm nổi bật ca của một nhân viên"
                  className={selectClass}
                >
                  <option value="">Tất cả nhân viên</option>
                  {staff.map((s) => (
                    <option key={s.staffUserId} value={s.staffUserId}>
                      {staffName(s.staffUserId)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
            <div ref={gridBox.ref} style={{ maxHeight: gridBox.height }} className="overflow-auto" tabIndex={0} role="region" aria-label="Lưới lịch phân công">
              {view === 'shift' ? shiftView : staffView}
            </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[11px] text-[var(--text-muted)]" aria-label="Chú thích">
            {(['morning', 'afternoon', 'night'] as ShiftTone[]).map((tone) => (
              <span key={tone} className="inline-flex items-center gap-1.5">
                <span className={`w-3 h-3 rounded border ${TONE_CLASS[tone].chip}`} aria-hidden="true" />
                {TONE_CLASS[tone].label}
              </span>
            ))}
            <span className="w-px h-3 bg-[var(--border-main)]" aria-hidden="true" />
            {LEGEND.map((item) => (
              <span key={item.phase} className="inline-flex items-center gap-1.5">
                <PhaseDot phase={item.phase} />
                {item.label}
              </span>
            ))}
            <span className="w-px h-3 bg-[var(--border-main)]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded border ${LATE_CHIP_CLASS}`} aria-hidden="true" />
              Chưa chấm công
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]" aria-hidden="true" />
              Ca thiếu người
            </span>
          </div>
          </div>

          {view === 'shift' && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]" aria-label="Tổng giờ trong tuần">
              <span className="font-bold text-[var(--text-muted)] uppercase tracking-wider">Tổng giờ tuần</span>
              {staff.map((s) => (
                <span
                  key={s.staffUserId}
                  className="px-2 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] tabular-nums"
                >
                  {staffName(s.staffUserId)}: <b>{hoursText(weeklyMinutes.get(s.staffUserId) ?? 0)}</b>
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {assignTarget && (
        <AssignShiftsDialog
          weekDates={dates}
          shifts={shifts}
          staff={staff}
          positions={positions}
          defaultStaffUserId={assignTarget.staffUserId}
          defaultShiftId={assignTarget.shiftId}
          defaultDate={assignTarget.date}
          onSubmit={assign}
          onAssigned={(count) => {
            setAssignTarget(null);
            onChanged(`Đã phân công ${count} ca.`);
            reload();
          }}
          onClose={() => setAssignTarget(null)}
        />
      )}
      {openCell && (() => {
        const people = byShiftAndDate.get(`${openCell.row.id}|${openCell.date}`) ?? [];
        return (
          <ManagerDialog
            title={`${openCell.row.name} · ${weekdayDateLabel(openCell.date)}`}
            onClose={() => setOpenCell(null)}
            footer={
              <>
                <SecondaryButton onClick={() => setOpenCell(null)}>Đóng</SecondaryButton>
                {!openCell.row.inactive && (
                  <PrimaryButton
                    onClick={() => {
                      setAssignTarget({ shiftId: openCell.row.id, date: openCell.date });
                      setOpenCell(null);
                    }}
                  >
                    <Plus size={15} aria-hidden="true" />
                    Phân công thêm
                  </PrimaryButton>
                )}
              </>
            }
          >
            <p className="text-xs text-[var(--text-muted)] tabular-nums mb-3">
              {openCell.row.hours}
              {openCell.row.breakLabel ? ` · ${openCell.row.breakLabel}` : ''} · {people.length} người
            </p>
            <ul className="flex flex-col divide-y divide-[var(--border-main)] rounded-xl border border-[var(--border-main)]">
              {people.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenCell(null);
                      setSelected({ assignment: a, staffName: staffName(a.staffUserId) });
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    aria-label={chipLabel(a)}
                  >
                    <span
                      aria-hidden="true"
                      className="w-8 h-8 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-[11px] shrink-0"
                    >
                      {staffInitials(staffName(a.staffUserId))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold truncate">{staffName(a.staffUserId)}</span>
                      <span className="block text-[11px] text-[var(--text-muted)] truncate">{a.position}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] shrink-0">
                      {isLateUnclocked(a) ? (
                        <span className="font-bold text-[var(--status-error)]">
                          Chưa chấm công{lateMinutesOf(a) > 0 ? ` (${lateMinutesOf(a)} phút)` : ''}
                        </span>
                      ) : (
                        <>
                          <PhaseDot phase={a.phase} />
                          {ATTENDANCE_PHASE_LABELS[a.phase] ?? a.phase}
                        </>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </ManagerDialog>
        );
      })()}
      {selected && (
        <AssignmentDetailDialog
          assignment={selected.assignment}
          staffName={selected.staffName}
          onRemove={remove}
          onRemoved={(message) => {
            setSelected(null);
            onChanged(message);
            reload();
          }}
          onReplace={() => {
            setReplacing(selected);
            setSelected(null);
          }}
          onClose={() => setSelected(null)}
        />
      )}
      {replacing && (
        <ReplaceStaffDialog
          lotId={lotId}
          assignment={replacing.assignment}
          currentStaffName={replacing.staffName}
          onReplaced={(message) => {
            setReplacing(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setReplacing(null)}
        />
      )}
      {selectedVacancy && (
        <VacancyDialog
          lotId={lotId}
          vacancy={selectedVacancy}
          onResolved={(message) => {
            setSelectedVacancy(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setSelectedVacancy(null)}
        />
      )}
    </section>
  );
};

export default ScheduleTab;
