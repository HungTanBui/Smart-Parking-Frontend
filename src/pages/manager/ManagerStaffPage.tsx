import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, Clock, Copy, Eye, Pencil, RefreshCw, Search, UserCheck, UserMinus, UserPlus, Users, UserX, X } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import AssignStaffDialog from '@/components/manager/AssignStaffDialog';
import LotSelectorCombobox from '@/components/manager/LotSelectorCombobox';
import StaffDetailDialog, { type StaffDetailRow } from '@/components/manager/StaffDetailDialog';
import { ManagerEmptyLotState, ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import { StaffNoteDialog, UnassignStaffDialog, type StaffTarget } from '@/components/manager/StaffActionDialogs';
import { formatOnDutySince, normalizeSearch, staffInitials } from '@/components/manager/staffFormat';
import { addDays, formatTime, vnToday } from '@/components/staff/shifts/shiftFormat';
import type { LotStaff, LotStaffMember } from '@/domain/entities/lot-staff.entity';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ShiftService } from '@/services/api/shift.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
/** lotIds is a comma-separated list so useApiQuery can key on it. */
const fetchStaffOfLots = (lotIds: string) =>
  Promise.all(lotIds.split(',').filter(Boolean).map((id) => ParkingLotService.getLotStaff(id)));

/** Fetches yesterday..today schedule per lot so active overnight/daytime Working shifts determine on-duty status. */
const fetchDutyOfLots = (lotIds: string) => {
  const today = vnToday();
  const yesterday = addDays(today, -1);
  return Promise.all(
    lotIds
      .split(',')
      .filter(Boolean)
      .map((lotId) =>
        ShiftService.getSchedule(lotId, yesterday, today)
          .then((schedule) => ({ lotId, assignments: schedule.assignments ?? [] }))
          .catch(() => ({ lotId, assignments: [] as ShiftAssignment[] }))
      )
  );
};

interface StaffRow extends StaffDetailRow {
  lotId: string;
  lotName: string;
  workingNow: boolean;
  activeShift: ShiftAssignment | null;
}

type DialogState = { kind: 'assign' } | { kind: 'detail' | 'note' | 'unassign'; row: StaffRow } | null;

const displayName = (row: LotStaffMember) => row.fullName ?? 'Không rõ tên';

const toTarget = (row: StaffRow): StaffTarget => ({
  lotId: row.lotId,
  lotName: row.lotName,
  staffUserId: row.staffUserId,
  name: displayName(row),
  note: row.note,
});

const rowActionClass =
  'p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center justify-center cursor-pointer shadow-xs';

const CopyPhone: React.FC<{ phone: string; name: string }> = ({ phone, name }) => {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard refused: the number stays selectable on screen
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
      aria-label={`Sao chép số điện thoại của ${name}`}
    >
      <Copy size={12} aria-hidden="true" />
      <span aria-live="polite">{copied ? 'Đã chép' : 'Chép'}</span>
    </button>
  );
};

const StatCard: React.FC<{ label: string; value: number; unit: string; icon: React.ReactNode; tone: 'blue' | 'green' | 'amber'; footer?: string }> = ({
  label,
  value,
  unit,
  icon,
  tone,
  footer,
}) => {
  const toneClass = {
    blue: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]',
    green: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]',
    amber: 'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)]',
  }[tone];
  const valueClass =
    tone === 'green'
      ? 'text-[var(--status-avail-text)]'
      : tone === 'amber'
        ? 'text-[var(--status-res-text)]'
        : 'text-[var(--text-main)]';
  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
        <span>{label}</span>
        <div className={`w-8 h-8 rounded-xl border flex items-center justify-center ${toneClass}`} aria-hidden="true">
          {icon}
        </div>
      </div>
      <div className="mt-3">
        <span className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${valueClass}`}>{value}</span>
        <span className="text-xs text-[var(--text-muted)] ml-1.5">{unit}</span>
      </div>
      {footer && <div className="mt-1 text-[11px] text-[var(--text-muted)] truncate">{footer}</div>}
    </div>
  );
};

/**
 * Staff on duty at the lot owner's lots, laid out like the admin staff page: summary cards, search + lot
 * filter, then one table row per staff member. The owner assigns free staff to their lots, edits the shift
 * note and takes people off duty; everything else about staff accounts stays with the admin.
 */
export const ManagerStaffPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [lotFilter, setLotFilter] = useState('all');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, version, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);
  const lotIds = lots.map((l) => l.id).join(',');

  const staffQuery = useApiQuery(lotIds ? [lotIds] : null, fetchStaffOfLots, version, 'Không tải được danh sách nhân viên.');
  const dutyQuery = useApiQuery(lotIds ? [lotIds] : null, fetchDutyOfLots, version, 'Không tải được trạng thái ca trực.');
  const staffByLot = useMemo(() => new Map<string, LotStaff>((staffQuery.data ?? []).map((s) => [s.lotId, s])), [staffQuery.data]);

  const activeShiftByStaff = useMemo(() => {
    const map = new Map<string, ShiftAssignment>();
    for (const item of dutyQuery.data ?? []) {
      for (const assignment of item.assignments) {
        if (assignment.phase === 'Working') {
          map.set(`${item.lotId}:${assignment.staffUserId.toLowerCase()}`, assignment);
        }
      }
    }
    return map;
  }, [dutyQuery.data]);

  const rows = useMemo<StaffRow[]>(
    () =>
      lots.flatMap((lot) =>
        (staffByLot.get(lot.id)?.staff ?? []).map((m) => {
          const activeShift = m.isActive ? (activeShiftByStaff.get(`${lot.id}:${m.staffUserId.toLowerCase()}`) ?? null) : null;
          return {
            ...m,
            lotId: lot.id,
            lotName: lot.name,
            activeShift,
            workingNow: Boolean(activeShift),
          };
        })
      ),
    [lots, staffByLot, activeShiftByStaff]
  );

  const onDutyCount = useMemo(() => rows.filter((r) => r.workingNow).length, [rows]);
  const offDutyCount = useMemo(() => rows.filter((r) => r.isActive && !r.workingNow).length, [rows]);
  const lockedCount = useMemo(() => rows.filter((r) => !r.isActive).length, [rows]);

  const filteredRows = useMemo(() => {
    const q = normalizeSearch(search);
    return rows.filter(
      (r) =>
        (lotFilter === 'all' || r.lotId === lotFilter) &&
        (!q || [r.fullName ?? '', r.phoneNumber ?? '', r.lotName, r.note ?? ''].some((v) => normalizeSearch(v).includes(q)))
    );
  }, [rows, search, lotFilter]);

  const emptyLots = staffQuery.data ? lots.filter((l) => (staffByLot.get(l.id)?.staff.length ?? 0) === 0) : [];

  useEffect(() => {
    const previous = document.title;
    document.title = 'Nhân viên – SPACEIN';
    return () => {
      document.title = previous;
    };
  }, []);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const loading = (!lotsQuery.data && !lotsQuery.error) || (lots.length > 0 && !staffQuery.data && !staffQuery.error);
  const namesMissing = (staffQuery.data ?? []).some((s) => !s.directoryAvailable);
  const isFiltering = search.trim() !== '' || lotFilter !== 'all';
  const reload = () => setVersion((v) => v + 1);
  const filteredLotName = lots.find((l) => l.id === lotFilter)?.name;
  const actionDone = (message: string) => {
    setDialog(null);
    setNotice(message);
    reload();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
      <AdminHeader activeTab="staff" />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<Users size={20} />}
          title="Nhân viên"
          subtitle={lots.length === 1 ? 'Phân công và theo dõi nhân viên trực tại bãi đỗ của bạn.' : 'Phân công và theo dõi nhân viên trực tại các bãi của bạn.'}
          actions={
            lots.length > 0 && (
              <>
                {lots.length === 1 && <ManagerLotBadge name={lots[0].name} isActive={lots[0].isActive} />}
                <SecondaryButton onClick={reload} disabled={staffQuery.loading || dutyQuery.loading}>
                  <RefreshCw size={15} className={staffQuery.loading || dutyQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
                  Làm mới
                </SecondaryButton>
                <PrimaryButton onClick={() => setDialog({ kind: 'assign' })}>
                  <UserPlus size={15} aria-hidden="true" />
                  Phân công nhân viên
                </PrimaryButton>
              </>
            )
          }
        />

        {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}
        {staffQuery.error && (
          <div className="flex flex-wrap items-center gap-2">
            <Notice type="error" text={staffQuery.error} />
            <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>
          </div>
        )}
        {namesMissing && <Notice type="error" text="Không tải được tên nhân viên. Bấm Làm mới để thử lại." />}

        {lotsQuery.data && lots.length === 0 ? (
          <ManagerEmptyLotState />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <StatCard
                label="Tổng số nhân viên"
                value={rows.length}
                unit="nhân viên"
                icon={<Users size={15} />}
                tone="blue"
                footer={lots.length > 1 ? `${lots.length - emptyLots.length}/${lots.length} bãi có nhân viên` : undefined}
              />
              <StatCard
                label="Đang trực"
                value={onDutyCount}
                unit={`/ ${rows.length} nhân viên`}
                icon={<UserCheck size={15} />}
                tone="green"
                footer={onDutyCount > 0 ? 'Đã check-in và đang trong ca' : 'Chưa có nhân viên trong ca'}
              />
              <StatCard
                label="Tạm nghỉ"
                value={offDutyCount}
                unit="nhân viên"
                icon={<Clock size={15} />}
                tone="amber"
                footer={lockedCount > 0 ? `${lockedCount} tài khoản đã khoá` : 'Chưa vào ca hoặc đã check-out'}
              />
            </div>

            <Card className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" aria-hidden="true" />
                <label htmlFor="staff-search" className="sr-only">
                  Tìm nhân viên
                </label>
                <input
                  id="staff-search"
                  type="search"
                  placeholder="Tìm theo họ tên, số điện thoại, tên bãi hoặc ghi chú..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] font-medium"
                />
              </div>
              {(lots.length > 1 || isFiltering) && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {lots.length > 1 && (
                    <LotSelectorCombobox
                      label="Lọc theo bãi"
                      allOptionLabel="Tất cả bãi của tôi"
                      lots={lots}
                      value={lotFilter}
                      onChange={setLotFilter}
                      className="w-full sm:w-[250px]"
                    />
                  )}
                  {isFiltering && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setLotFilter('all');
                        document.getElementById('staff-search')?.focus();
                      }}
                      className="px-2.5 py-2 rounded-xl text-xs text-[var(--primary)] hover:bg-[var(--primary-soft)] font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <X size={13} aria-hidden="true" />
                      <span>Xóa lọc</span>
                    </button>
                  )}
                </div>
              )}
            </Card>

            <p className="sr-only" aria-live="polite">
              {loading ? 'Đang tải danh sách nhân viên' : `${filteredRows.length} nhân viên`}
            </p>

            {loading ? (
              <div className="p-16 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-3">
                <RefreshCw size={24} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
                <span className="text-xs text-[var(--text-muted)]">Đang tải danh sách nhân viên...</span>
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="p-16 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                <Users size={32} className="opacity-40" aria-hidden="true" />
                <span className="text-sm font-semibold">
                  {isFiltering
                    ? filteredLotName && !search.trim()
                      ? `${filteredLotName} chưa có nhân viên nào đang trực.`
                      : 'Không tìm thấy nhân viên nào phù hợp.'
                    : 'Chưa có nhân viên nào đang trực tại các bãi của bạn.'}
                </span>
                <span className="text-xs">{isFiltering ? 'Thử đổi từ khoá hoặc bộ lọc bãi.' : 'Bấm "Phân công nhân viên" để giao người vào bãi.'}</span>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng nhân viên đang trực">
                  <table className="w-full text-left border-collapse text-xs">
                    <caption className="sr-only">Nhân viên đang trực tại các bãi của bạn</caption>
                    <thead>
                      <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                        <th scope="col" className="py-3.5 px-5">Nhân viên</th>
                        <th scope="col" className="py-3.5 px-5">Trạng thái</th>
                        <th scope="col" className="py-3.5 px-5">Số điện thoại</th>
                        <th scope="col" className="py-3.5 px-5">Bãi làm việc</th>
                        <th scope="col" className="py-3.5 px-5">Trực từ</th>
                        <th scope="col" className="py-3.5 px-5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-main)]">
                      {filteredRows.map((row) => {
                        const name = displayName(row);
                        return (
                          <tr
                            key={`${row.lotId}-${row.staffUserId}`}
                            onClick={() => setDialog({ kind: 'detail', row })}
                            className="group hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                          >
                            <th scope="row" className="py-4 px-5 font-normal">
                              <div className="flex items-center gap-3">
                                <div
                                  aria-hidden="true"
                                  className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-xs shrink-0 border border-[var(--border-main)]"
                                >
                                  {staffInitials(row.fullName)}
                                </div>
                                <div className="min-w-0">
                                  <div
                                    className={`font-semibold text-sm truncate group-hover:text-[var(--primary)] transition-colors ${
                                      row.fullName ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)] italic'
                                    }`}
                                  >
                                    {name}
                                  </div>
                                  {row.note && (
                                    <div className="text-xs text-[var(--text-muted)] truncate">{row.note}</div>
                                  )}
                                </div>
                              </div>
                            </th>
                            <td className="py-4 px-5">
                              {!row.isActive ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]">
                                  <UserX size={12} aria-hidden="true" />
                                  <span>Tài khoản đã khoá</span>
                                </span>
                              ) : row.workingNow ? (
                                <div className="flex flex-col items-start gap-1">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-avail)] animate-pulse" aria-hidden="true" />
                                    <span>Đang trực</span>
                                  </span>
                                  {row.activeShift && (
                                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                      {row.activeShift.shiftName} · {formatTime(row.activeShift.startsAt)}–{formatTime(row.activeShift.endsAt)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]">
                                  <Clock size={12} aria-hidden="true" />
                                  <span>Tạm nghỉ</span>
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-5">
                              {row.phoneNumber ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="font-medium text-xs tabular-nums select-all">{row.phoneNumber}</span>
                                  <CopyPhone phone={row.phoneNumber} name={name} />
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">--</span>
                              )}
                            </td>
                            <td className="py-4 px-5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-medium">
                                <Building2 size={13} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                                {row.lotName}
                              </span>
                            </td>
                            <td className="py-4 px-5 font-medium tabular-nums">
                              <time dateTime={row.assignedFrom}>{formatOnDutySince(row.assignedFrom)}</time>
                            </td>
                            <td className="py-4 px-5">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDialog({ kind: 'detail', row });
                                  }}
                                  className={rowActionClass}
                                  aria-label={`Xem thông tin ${name}`}
                                  title="Xem"
                                >
                                  <Eye size={15} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDialog({ kind: 'note', row });
                                  }}
                                  className={rowActionClass}
                                  aria-label={`Sửa ghi chú ca của ${name}`}
                                  title="Sửa ghi chú"
                                >
                                  <Pencil size={15} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDialog({ kind: 'unassign', row });
                                  }}
                                  className={`${rowActionClass} hover:!text-[var(--danger-text)] hover:border-[var(--status-error-border)] hover:bg-[var(--status-error-bg)]`}
                                  aria-label={`Gỡ ${name} khỏi bãi`}
                                  title="Gỡ khỏi bãi"
                                >
                                  <UserMinus size={15} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {dialog?.kind === 'assign' && (
        <AssignStaffDialog
          lots={lots}
          defaultLotId={lotFilter}
          onAssigned={(staffName, lotName) => actionDone(`Đã phân công ${staffName} vào ${lotName}.`)}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'detail' && (
        <StaffDetailDialog
          row={dialog.row}
          onClose={closeDialog}
          onEditNote={() => setDialog({ kind: 'note', row: dialog.row })}
          onUnassign={() => setDialog({ kind: 'unassign', row: dialog.row })}
        />
      )}
      {dialog?.kind === 'note' && <StaffNoteDialog target={toTarget(dialog.row)} onDone={actionDone} onClose={closeDialog} />}
      {dialog?.kind === 'unassign' && <UnassignStaffDialog target={toTarget(dialog.row)} onDone={actionDone} onClose={closeDialog} />}
    </div>
  );
};

export default ManagerStaffPage;
