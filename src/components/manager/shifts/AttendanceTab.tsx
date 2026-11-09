import React, { useMemo, useState } from 'react';
import { CheckCheck, Pencil, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { Notice, Pagination, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import { normalizeSearch } from '@/components/manager/staffFormat';
import EditAttendanceDialog from '@/components/manager/shifts/EditAttendanceDialog';
import { FaceBadge, PhaseBadge, ReviewStatusBadge, SoftBadge, WarnBadge } from '@/components/manager/shifts/ShiftBadges';
import {
  currentMonthRange,
  formatDate,
  formatTime,
  rangeError,
} from '@/components/manager/shifts/shiftFormat';
import type { AttendanceRow } from '@/domain/entities/shift.entity';
import { ShiftService, type AttendanceStatusFilter } from '@/services/api/shift.service';
import { useFitRows } from '@/components/manager/shifts/useFitRows';

const fetchAttendance = (
  lotId: string,
  from: string,
  to: string,
  status: AttendanceStatusFilter,
  page: number,
  pageSize: number
) => ShiftService.getAttendance(lotId, { from, to, status }, page, pageSize);

const STATUS_OPTIONS: { value: AttendanceStatusFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ duyệt' },
  { value: 'late', label: 'Trễ' },
  { value: 'absent', label: 'Vắng' },
  { value: 'missing', label: 'Thiếu giờ ra' },
];

/** Chỉ dòng chờ duyệt (đã có dữ liệu chấm công, chưa chốt kỳ) mới duyệt được. */
const canApprove = (row: AttendanceRow) => !row.isLocked && row.reviewStatus === 'PendingReview';

interface AttendanceTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

/** Tab "Chấm công": bảng chấm công theo khoảng ngày, lọc trạng thái, duyệt hàng loạt và sửa giờ. */
export const AttendanceTab: React.FC<AttendanceTabProps> = ({ lotId, version, onChanged }) => {
  const [range, setRange] = useState(() => currentMonthRange());
  const [status, setStatus] = useState<AttendanceStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<AttendanceRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localVersion, setLocalVersion] = useState(0);
  const [page, setPage] = useState(1);
  const fit = useFitRows();

  const rangeErr = rangeError(range.from, range.to);
  const query = useApiQuery(
    rangeErr ? null : [lotId, range.from, range.to, status, page, fit.count],
    fetchAttendance,
    version + localVersion,
    'Không tải được bảng chấm công.'
  );
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  // Đổi khoảng ngày hoặc bộ lọc thì quay về trang 1.
  const filterKey = `${range.from}|${range.to}|${status}|${fit.count}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey);
    setPage(1);
  }
  const reload = () => {
    setSelected([]);
    setLocalVersion((v) => v + 1);
  };

  const shown = useMemo(() => {
    const q = normalizeSearch(search);
    return q ? rows.filter((r) => normalizeSearch(`${r.fullName ?? ''} ${r.shiftName}`).includes(q)) : rows;
  }, [rows, search]);

  const selectableShown = shown.filter(canApprove);
  // A reload can remove or approve rows: only keep ids that are still approvable
  const activeSelected = selected.filter((id) => shown.some((r) => r.assignmentId === id && canApprove(r)));
  const allSelected = selectableShown.length > 0 && selectableShown.every((r) => activeSelected.includes(r.assignmentId));
  const toggleAll = () => setSelected(allSelected ? [] : selectableShown.map((r) => r.assignmentId));
  const toggleRow = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const approve = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await ShiftService.approveAttendance(lotId, activeSelected);
      const parts = [`Đã duyệt ${result.approved} dòng chấm công.`];
      if (result.skipped > 0) parts.push(`${result.skipped} dòng bị bỏ qua (chưa chấm công hoặc đã chốt kỳ).`);
      onChanged(parts.join(' '));
      setSelected([]);
      reload();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Không duyệt được chấm công. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (request: { clockInAt: string | null; clockOutAt: string | null; reason: string }) => {
    if (!editing) return;
    await ShiftService.editAttendance(lotId, editing.assignmentId, request);
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Chấm công">
      <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
            Từ ngày
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
            Đến ngày
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
            Trạng thái
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AttendanceStatusFilter)}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" aria-hidden="true" />
            <label htmlFor="attendance-search" className="sr-only">
              Tìm nhân viên
            </label>
            <input
              id="attendance-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên hoặc ca..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="flex gap-2 ml-auto">
            <SecondaryButton onClick={reload} disabled={query.loading}>
              <RefreshCw size={15} className={query.loading ? 'animate-spin' : ''} aria-hidden="true" />
              Làm mới
            </SecondaryButton>
            <PrimaryButton onClick={approve} disabled={busy || activeSelected.length === 0}>
              <CheckCheck size={15} aria-hidden="true" />
              {busy ? 'Đang duyệt...' : `Duyệt${activeSelected.length ? ` (${activeSelected.length})` : ''}`}
            </PrimaryButton>
          </div>
        </div>
        {rangeErr && <Notice type="error" text={rangeErr} />}
      </div>

      {query.error && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice type="error" text={query.error} />
          <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>
        </div>
      )}
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}

      {!query.data && !query.error && !rangeErr ? (
        <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
          <RefreshCw size={22} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs text-[var(--text-muted)]">Đang tải bảng chấm công...</span>
        </div>
      ) : shown.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <ShieldCheck size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Không có dòng chấm công nào.</span>
          <span className="text-xs">Đổi khoảng ngày hoặc bộ lọc trạng thái.</span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
          <div ref={fit.ref} className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng chấm công">
            <table className="w-full min-w-[980px] text-center border-collapse text-xs">
              <caption className="sr-only">Bảng chấm công của bãi</caption>
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                  <th scope="col" className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={selectableShown.length === 0}
                      aria-label="Chọn tất cả dòng chờ duyệt"
                      className="accent-[var(--primary)]"
                    />
                  </th>
                  <th scope="col" className="py-3 px-3">Nhân viên</th>
                  <th scope="col" className="py-3 px-3">Ngày / ca</th>
                  <th scope="col" className="py-3 px-3">Vào – Ra</th>
                  <th scope="col" className="py-3 px-3">Pha</th>
                  <th scope="col" className="py-3 px-3">Bất thường</th>
                  <th scope="col" className="py-3 px-3">Khuôn mặt</th>
                  <th scope="col" className="py-3 px-3">Duyệt</th>
                  <th scope="col" className="py-3 px-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-main)]">
                {shown.map((row) => {
                  const checkable = canApprove(row);
                  const name = row.fullName ?? 'Không rõ tên';
                  return (
                    <tr key={row.assignmentId} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={activeSelected.includes(row.assignmentId)}
                          onChange={() => toggleRow(row.assignmentId)}
                          disabled={!checkable}
                          aria-label={`Chọn ${name} ngày ${formatDate(row.workDate)}`}
                          className="accent-[var(--primary)]"
                        />
                      </td>
                      <th scope="row" className="py-3 px-3 font-semibold text-sm whitespace-nowrap">
                        <span className={row.fullName ? '' : 'text-[var(--text-muted)] italic'}>{name}</span>
                        {row.hasPendingCorrection && (
                          <span className="block mt-0.5">
                            <SoftBadge text="Có giải trình" />
                          </span>
                        )}
                      </th>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-medium tabular-nums">{formatDate(row.workDate)}</span>
                        <span className="block text-[var(--text-muted)]">{row.shiftName}</span>
                      </td>
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        {formatTime(row.clockInAt)} – {formatTime(row.clockOutAt)}
                        {row.workedMinutes > 0 && (
                          <span className="block text-[10px] text-[var(--text-muted)]">Đã làm {row.workedMinutes} phút</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <PhaseBadge phase={row.phase} />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap justify-center gap-1 max-w-[190px] mx-auto">
                          {row.isLate && <WarnBadge text={`Trễ ${row.lateMinutes}p`} />}
                          {row.isEarlyLeave && <WarnBadge text={`Sớm ${row.earlyLeaveMinutes}p`} />}
                          {row.clockInOutsideGeofence && <SoftBadge text="Vào ngoài vùng" />}
                          {row.clockOutOutsideGeofence && <SoftBadge text="Ra ngoài vùng" />}
                          {!row.isLate && !row.isEarlyLeave && !row.clockInOutsideGeofence && !row.clockOutOutsideGeofence && (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="block">
                          Vào: <FaceBadge result={row.clockInFace} />
                        </span>
                        <span className="block">
                          Ra: <FaceBadge result={row.clockOutFace} />
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <ReviewStatusBadge status={row.reviewStatus} />
                        {row.isLocked && <span className="block mt-0.5 text-[10px] text-[var(--text-muted)]">Đã chốt kỳ</span>}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setEditing(row);
                          }}
                          disabled={row.isLocked}
                          className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
                          aria-label={`Sửa giờ chấm công của ${name} ngày ${formatDate(row.workDate)}`}
                          title="Sửa giờ"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(query.data?.totalPages ?? 0) > 1 && (
            <Pagination
              page={page}
              totalPages={query.data?.totalPages ?? 1}
              totalCount={query.data?.totalCount ?? 0}
              pageSize={fit.count}
              unitLabel="dòng"
              disabled={query.loading}
              onChange={(next) => {
                setSelected([]);
                setPage(next);
              }}
            />
          )}
        </div>
      )}

      {editing && (
        <EditAttendanceDialog
          lotId={lotId}
          row={editing}
          onSubmit={saveEdit}
          onSaved={(message) => {
            setEditing(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
};

export default AttendanceTab;
