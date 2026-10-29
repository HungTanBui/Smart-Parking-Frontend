import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, Building2, Copy, Eye, Pencil, RefreshCw, Search, UserCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import AssignStaffDialog from '@/components/manager/AssignStaffDialog';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { StaffNoteDialog, UnassignStaffDialog, type StaffTarget } from '@/components/manager/StaffActionDialogs';
import { formatOnDutySince, normalizeSearch, staffInitials } from '@/components/manager/staffFormat';
import type { LotStaff, LotStaffMember } from '@/domain/entities/lot-staff.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
/** lotIds is a comma-separated list so useApiQuery can key on it. */
const fetchStaffOfLots = (lotIds: string) =>
  Promise.all(lotIds.split(',').filter(Boolean).map((id) => ParkingLotService.getLotStaff(id)));

interface StaffRow extends LotStaffMember {
  lotId: string;
  lotName: string;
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
  const copy = async () => {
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
    blue: 'bg-blue-500/10 text-blue-500',
    green: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
  }[tone];
  const valueClass = tone === 'green' ? 'text-emerald-500' : tone === 'amber' ? 'text-amber-500' : 'text-[var(--text-main)]';
  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
        <span>{label}</span>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${toneClass}`} aria-hidden="true">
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

/** Details of one staff member, with shortcuts to the note / unassign actions. */
const StaffDetailDialog: React.FC<{ row: StaffRow; onClose: () => void; onEditNote: () => void; onUnassign: () => void }> = ({
  row,
  onClose,
  onEditNote,
  onUnassign,
}) => {
  const name = displayName(row);
  return (
    <ManagerDialog
      title="Thông tin nhân viên"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onUnassign}>
            <UserMinus size={15} aria-hidden="true" />
            Gỡ khỏi bãi
          </SecondaryButton>
          <SecondaryButton onClick={onEditNote}>
            <Pencil size={15} aria-hidden="true" />
            Sửa ghi chú
          </SecondaryButton>
        </>
      }
    >
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-sm border border-[var(--border-main)]"
            >
              {staffInitials(row.fullName)}
            </div>
            <div>
              <div className="text-lg font-bold">{name}</div>
              <div className="text-xs text-[var(--text-muted)]">{row.isActive ? 'Đang hoạt động' : 'Tài khoản đã khoá'}</div>
            </div>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-[var(--text-muted)]">Số điện thoại</dt>
            <dd className="font-medium">
              {row.phoneNumber ? (
                <span className="inline-flex items-center gap-1">
                  <span className="tabular-nums select-all">{row.phoneNumber}</span>
                  <CopyPhone phone={row.phoneNumber} name={name} />
                </span>
              ) : (
                '--'
              )}
            </dd>
            <dt className="text-[var(--text-muted)]">Bãi làm việc</dt>
            <dd className="font-medium">{row.lotName}</dd>
            <dt className="text-[var(--text-muted)]">Trực từ</dt>
            <dd className="font-medium">
              <time dateTime={row.assignedFrom}>{formatOnDutySince(row.assignedFrom)}</time>
            </dd>
            <dt className="text-[var(--text-muted)]">Ghi chú</dt>
            <dd>{row.note || '--'}</dd>
          </dl>
          <p className="text-[11px] text-[var(--text-muted)]">Đổi bãi giữa các chủ bãi và sửa tài khoản nhân viên do Admin thực hiện.</p>
    </ManagerDialog>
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
  const staffByLot = useMemo(() => new Map<string, LotStaff>((staffQuery.data ?? []).map((s) => [s.lotId, s])), [staffQuery.data]);

  const rows = useMemo<StaffRow[]>(
    () =>
      lots.flatMap((lot) =>
        (staffByLot.get(lot.id)?.staff ?? []).map((m) => ({ ...m, lotId: lot.id, lotName: lot.name }))
      ),
    [lots, staffByLot]
  );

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
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
      <AdminHeader activeTab="staff" />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center" aria-hidden="true">
              <Users size={20} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Nhân viên</h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">Phân công và theo dõi nhân viên trực tại các bãi của bạn.</p>
            </div>
          </div>
          {lots.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={reload} disabled={staffQuery.loading}>
                <RefreshCw size={15} className={staffQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
                Làm mới
              </SecondaryButton>
              <PrimaryButton onClick={() => setDialog({ kind: 'assign' })}>
                <UserPlus size={15} aria-hidden="true" />
                Phân công nhân viên
              </PrimaryButton>
            </div>
          )}
        </div>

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
          <div className="p-16 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-sm text-[var(--text-muted)]">
            Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <StatCard label="Tổng số nhân viên" value={rows.length} unit="nhân viên đang trực" icon={<Users size={15} />} tone="blue" />
              <StatCard
                label="Bãi có người trực"
                value={lots.length - emptyLots.length}
                unit={`/ ${lots.length} bãi`}
                icon={<UserCheck size={15} />}
                tone="green"
              />
              <StatCard
                label="Bãi chưa có người"
                value={staffQuery.data ? emptyLots.length : 0}
                unit="bãi"
                icon={<AlertCircle size={15} />}
                tone="amber"
                footer={emptyLots.map((l) => l.name).join(', ') || undefined}
              />
            </div>

            <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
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
              <div className="flex items-center gap-2.5">
                <label htmlFor="staff-lot-filter" className="sr-only">
                  Lọc theo bãi
                </label>
                <select
                  id="staff-lot-filter"
                  value={lotFilter}
                  onChange={(e) => setLotFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium cursor-pointer"
                >
                  <option value="all">Tất cả bãi của tôi</option>
                  {lots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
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
            </div>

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
                          <tr key={`${row.lotId}-${row.staffUserId}`} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                            <th scope="row" className="py-4 px-5 font-normal">
                              <div className="flex items-center gap-3">
                                <div
                                  aria-hidden="true"
                                  className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-xs shrink-0 border border-[var(--border-main)]"
                                >
                                  {staffInitials(row.fullName)}
                                </div>
                                <div className="min-w-0">
                                  <div className={`font-semibold text-sm truncate ${row.fullName ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)] italic'}`}>{name}</div>
                                  <div className="text-xs text-[var(--text-muted)] truncate">
                                    {!row.isActive ? 'Tài khoản đã khoá' : row.note || 'Đang trực'}
                                  </div>
                                </div>
                              </div>
                            </th>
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
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <Building2 size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
                                {row.lotName}
                              </span>
                            </td>
                            <td className="py-4 px-5 font-medium tabular-nums">
                              <time dateTime={row.assignedFrom}>{formatOnDutySince(row.assignedFrom)}</time>
                            </td>
                            <td className="py-4 px-5">
                              <div className="flex justify-end gap-1.5">
                                <button type="button" onClick={() => setDialog({ kind: 'detail', row })} className={rowActionClass} aria-label={`Xem thông tin ${name}`} title="Xem">
                                  <Eye size={15} aria-hidden="true" />
                                </button>
                                <button type="button" onClick={() => setDialog({ kind: 'note', row })} className={rowActionClass} aria-label={`Sửa ghi chú ca của ${name}`} title="Sửa ghi chú">
                                  <Pencil size={15} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDialog({ kind: 'unassign', row })}
                                  className={`${rowActionClass} hover:!text-red-500`}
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
