import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Users } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import { staffInitials } from '@/components/manager/staffFormat';
import AssignShiftsDialog from '@/components/manager/shifts/AssignShiftsDialog';
import AssignmentDetailDialog from '@/components/manager/shifts/AssignmentDetailDialog';
import { PhaseBadge } from '@/components/manager/shifts/ShiftBadges';
import {
  addDays,
  assignmentBreakLabel,
  assignmentHoursLabel,
  currentMonday,
  formatDate,
  todayVn,
  weekdayDateLabel,
  weekDates,
} from '@/components/manager/shifts/shiftFormat';
import {
  type AssignShiftsRequest,
  type ScheduleStaff,
  type ShiftAssignment,
} from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

const fetchSchedule = (lotId: string, from: string, to: string) => ShiftService.getSchedule(lotId, from, to);
const fetchShifts = (lotId: string) => ShiftService.getShifts(lotId, false);
const fetchPositions = (lotId: string) => ShiftService.getPositions(lotId, false);

/** Màu chip theo pha: phân công sắp tới trung tính, đang làm xanh, vắng đỏ, thiếu giờ ra vàng. */
const CHIP_CLASS: Record<string, string> = {
  Upcoming: 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-main)] hover:border-[var(--primary)]/50',
  Open: 'bg-[var(--primary-soft)] border-[var(--primary)]/40 text-[var(--text-main)]',
  Working: 'bg-[var(--primary-soft)] border-[var(--primary)]/40 text-[var(--text-main)]',
  Finished: 'bg-[var(--status-avail)]/10 border-[var(--status-avail)]/30 text-[var(--text-main)]',
  Absent: 'bg-[var(--status-occ)]/10 border-[var(--status-occ)]/30 text-[var(--text-main)]',
  MissingClockOut: 'bg-[var(--status-res)]/10 border-[var(--status-res)]/35 text-[var(--text-main)]',
};

interface ScheduleTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

type SelectedChip = { assignment: ShiftAssignment; staffName: string };
type AssignTarget = { staffUserId?: string; date?: string };

/** Tab "Lịch phân công": lưới nhân viên × ngày trong tuần, mỗi ô là chip các ca đã phân. */
export const ScheduleTab: React.FC<ScheduleTabProps> = ({ lotId, version, onChanged }) => {
  const [monday, setMonday] = useState(() => currentMonday());
  const [localVersion, setLocalVersion] = useState(0);
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [selected, setSelected] = useState<SelectedChip | null>(null);

  const dates = useMemo(() => weekDates(monday), [monday]);
  const from = dates[0];
  const to = dates[6];
  const reload = () => setLocalVersion((v) => v + 1);

  const scheduleQuery = useApiQuery([lotId, from, to], fetchSchedule, version + localVersion, 'Không tải được lịch phân công.');
  const shiftsQuery = useApiQuery([lotId], fetchShifts, version + localVersion, 'Không tải được danh sách ca.');
  const positionsQuery = useApiQuery([lotId], fetchPositions, version + localVersion, 'Không tải được danh sách vị trí.');

  const staff: ScheduleStaff[] = useMemo(() => scheduleQuery.data?.staff ?? [], [scheduleQuery.data]);
  const assignments = useMemo(() => scheduleQuery.data?.assignments ?? [], [scheduleQuery.data]);
  const shifts = shiftsQuery.data ?? [];
  const positions = positionsQuery.data ?? [];

  const staffName = (staffUserId: string) => {
    const person = staff.find((s) => s.staffUserId === staffUserId);
    return person?.fullName ?? 'Không rõ tên';
  };

  /** manifest staff → date → assignments (a person may work several shifts a day). */
  const byStaffAndDate = useMemo(() => {
    const map = new Map<string, ShiftAssignment[]>();
    assignments.forEach((a) => {
      const key = `${a.staffUserId}|${a.workDate}`;
      map.set(key, [...(map.get(key) ?? []), a]);
    });
    return map;
  }, [assignments]);

  const assign = async (request: AssignShiftsRequest): Promise<number> => {
    const created = await ShiftService.assignShifts(lotId, request);
    return created.length;
  };

  const remove = async (assignmentId: string) => {
    await ShiftService.removeAssignment(lotId, assignmentId);
  };

  const today = todayVn();

  return (
    <section className="flex flex-col gap-4" aria-label="Lịch phân công">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonday(addDays(monday, -7))}
            className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            aria-label="Tuần trước"
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <div className="text-sm font-bold tabular-nums min-w-[190px] text-center" aria-live="polite">
            {formatDate(from)} – {formatDate(to)}
          </div>
          <button
            type="button"
            onClick={() => setMonday(addDays(monday, 7))}
            className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            aria-label="Tuần sau"
          >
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
      ) : staff.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <Users size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Bãi chưa có nhân viên nào đang trực.</span>
          <span className="text-xs">Phân công nhân viên vào bãi ở trang Nhân viên trước khi xếp ca.</span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Lưới lịch phân công">
            <table className="w-full min-w-[900px] text-left border-collapse text-xs">
              <caption className="sr-only">Lịch phân công ca theo nhân viên và ngày</caption>
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                  <th scope="col" className="py-3 px-4 w-48 sticky left-0 bg-[var(--bg-surface-2)]">Nhân viên</th>
                  {dates.map((date) => (
                    <th
                      key={date}
                      scope="col"
                      className={`py-3 px-2 text-center font-bold ${date === today ? 'text-[var(--primary)]' : ''}`}
                      aria-current={date === today ? 'date' : undefined}
                    >
                      {weekdayDateLabel(date)}
                      {date === today && <span className="block text-[10px] font-semibold normal-case">Hôm nay</span>}
                    </th>
                  ))}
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
                        <span className={`text-sm font-semibold truncate ${person.fullName ? '' : 'text-[var(--text-muted)] italic'}`}>
                          {staffName(person.staffUserId)}
                        </span>
                      </div>
                    </th>
                    {dates.map((date) => {
                      const cellAssignments = byStaffAndDate.get(`${person.staffUserId}|${date}`) ?? [];
                      return (
                        <td key={date} className="p-1.5 align-top">
                          <div className="flex flex-col gap-1 min-h-14">
                            {cellAssignments.map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => setSelected({ assignment: a, staffName: staffName(a.staffUserId) })}
                                className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] font-semibold leading-tight cursor-pointer transition-colors ${CHIP_CLASS[a.phase] ?? CHIP_CLASS.Upcoming}`}
                                aria-label={`${a.shiftName} ${assignmentHoursLabel(a)} ${a.position} ngày ${formatDate(date)} của ${staffName(a.staffUserId)}`}
                              >
                                <span className="block truncate">{a.shiftName}</span>
                                <span className="block text-[10px] font-semibold tabular-nums text-[var(--text-main)]">
                                  {assignmentHoursLabel(a)}
                                </span>
                                {assignmentBreakLabel(a) && (
                                  <span className="block text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
                                    {assignmentBreakLabel(a)}
                                  </span>
                                )}
                                <span className="block text-[10px] font-medium text-[var(--text-muted)] truncate">
                                  {a.position}
                                </span>
                                <span className="mt-0.5 inline-flex">
                                  <PhaseBadge phase={a.phase} />
                                </span>
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setAssignTarget({ staffUserId: person.staffUserId, date })}
                              className="w-full py-1 rounded-lg border border-dashed border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)]/50 cursor-pointer flex items-center justify-center"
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
          </div>
        </div>
      )}

      {assignTarget && (
        <AssignShiftsDialog
          weekDates={dates}
          shifts={shifts}
          staff={staff}
          positions={positions}
          defaultStaffUserId={assignTarget.staffUserId}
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
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
};

export default ScheduleTab;
