import React, { useMemo, useState } from 'react';
import { CalendarCheck2, Download, FileText, Lock, RefreshCw } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton, Pagination } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import CorrectionReviewDialog from '@/components/manager/shifts/CorrectionReviewDialog';
import LockPeriodDialog from '@/components/manager/shifts/LockPeriodDialog';
import {
  currentMonthRange,
  formatDate,
  formatDateTime,
  minutesText,
  rangeError,
  saveBlob,
} from '@/components/manager/shifts/shiftFormat';
import LockedPeriodDialog from '@/components/manager/shifts/LockedPeriodDialog';
import type { AttendanceLock, Correction } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';
import { pageOf, useFitRows } from '@/components/manager/shifts/useFitRows';

/** Giải trình chờ duyệt nằm trên bảng tổng hợp: giữ ít dòng mỗi trang để cả trang vừa màn hình. */
const CORRECTION_PAGE_SIZE = 5;
const fetchPendingCorrections = (lotId: string, page: number) =>
  ShiftService.getCorrections(lotId, 'Pending', page, CORRECTION_PAGE_SIZE);
const fetchSummary = (lotId: string, from: string, to: string) => ShiftService.getSummary(lotId, from, to);
const fetchLocks = (lotId: string) => ShiftService.getLocks(lotId);

const hoursText = minutesText;

interface CorrectionsSummaryTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
  /** Chỉ hiện giải trình chờ duyệt, hoặc chỉ tổng hợp công và kỳ công; không truyền thì hiện cả hai. */
  part?: 'corrections' | 'summary';
}

/** Giải trình & tổng hợp: duyệt giải trình, tổng hợp công, tải CSV và chốt kỳ công (có thể chỉ hiện một phần). */
export const CorrectionsSummaryTab: React.FC<CorrectionsSummaryTabProps> = ({ lotId, version, onChanged, part }) => {
  const showCorrections = part !== 'summary';
  const showSummary = part !== 'corrections';
  const [range, setRange] = useState(() => currentMonthRange());
  const [localVersion, setLocalVersion] = useState(0);
  const [reviewing, setReviewing] = useState<Correction | null>(null);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [correctionPage, setCorrectionPage] = useState(1);
  const [openLock, setOpenLock] = useState<AttendanceLock | null>(null);

  const rangeErr = rangeError(range.from, range.to);
  const reload = () => setLocalVersion((v) => v + 1);

  const correctionsQuery = useApiQuery(
    showCorrections ? [lotId, correctionPage] : null,
    fetchPendingCorrections,
    version + localVersion,
    'Không tải được danh sách giải trình.'
  );
  const summaryQuery = useApiQuery(
    rangeErr || !showSummary ? null : [lotId, range.from, range.to],
    fetchSummary,
    version + localVersion,
    'Không tải được bảng tổng hợp công.'
  );
  const locksQuery = useApiQuery(showSummary ? [lotId] : null, fetchLocks, version + localVersion, 'Không tải được danh sách kỳ công.');

  const corrections = correctionsQuery.data?.items ?? [];
  const correctionTotal = correctionsQuery.data?.totalCount ?? corrections.length;
  const allSummary = useMemo(() => summaryQuery.data ?? [], [summaryQuery.data]);
  // Chừa chỗ cho thanh phân trang và mục "Kỳ công đã chốt" bên dưới.
  const summaryFit = useFitRows({ reserve: 190 });
  const [summaryPage, setSummaryPage] = useState(1);
  const summaryPaged = pageOf(allSummary, summaryPage, summaryFit.count);
  const summary = summaryPaged.items;
  const locks = locksQuery.data ?? [];
  /** Kỳ đã chốt trùng đúng khoảng ngày đang xem (để gắn nhãn "Kỳ đã chốt"). */
  const viewingLock = locks.find((l) => l.from === range.from && l.to === range.to) ?? null;

  const downloadCsv = async () => {
    const invalid = rangeError(range.from, range.to);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      const file = await ShiftService.downloadSummaryCsv(lotId, range.from, range.to);
      saveBlob(file.blob, file.fileName);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Không tải được CSV. Vui lòng thử lại.');
    } finally {
      setBusyAction(false);
    }
  };

  const approveCorrection = async (note: string | undefined) => {
    if (!reviewing) return;
    await ShiftService.approveCorrection(lotId, reviewing.id, note);
  };

  const rejectCorrection = async (note: string) => {
    if (!reviewing) return;
    await ShiftService.rejectCorrection(lotId, reviewing.id, note);
  };

  const lockPeriod = async (from: string, to: string) => {
    await ShiftService.lockPeriod(lotId, from, to);
  };

  return (
    <section className="flex flex-col gap-5" aria-label={part === 'corrections' ? 'Giải trình chờ duyệt' : part === 'summary' ? 'Tổng hợp công' : 'Giải trình và tổng hợp'}>
      {!showSummary && (
        <div className="flex justify-end">
          <SecondaryButton onClick={reload} disabled={correctionsQuery.loading}>
            <RefreshCw size={15} className={correctionsQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </SecondaryButton>
        </div>
      )}
      {showSummary && (
      <div className="flex flex-wrap items-end gap-2.5 p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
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
        <div className="flex flex-wrap gap-2 ml-auto">
          <SecondaryButton onClick={reload} disabled={summaryQuery.loading || correctionsQuery.loading}>
            <RefreshCw size={15} className={summaryQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </SecondaryButton>
          <SecondaryButton onClick={downloadCsv} disabled={busyAction || Boolean(rangeErr)}>
            <Download size={15} aria-hidden="true" />
            Tải CSV
          </SecondaryButton>
          <PrimaryButton onClick={() => setLocking(true)}>
            <Lock size={15} aria-hidden="true" />
            Chốt kỳ công
          </PrimaryButton>
        </div>
        {rangeErr && (
          <div className="w-full">
            <Notice type="error" text={rangeErr} />
          </div>
        )}
      </div>
      )}

      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}

      {/* Giải trình đang chờ */}
      {showCorrections && (
      <div className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <FileText size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Giải trình chờ duyệt
          <span className="text-xs font-semibold text-[var(--text-muted)]">({correctionTotal})</span>
        </h2>
        {correctionsQuery.error ? (
          <Notice type="error" text={correctionsQuery.error} />
        ) : !correctionsQuery.data ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
            <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
            Đang tải giải trình...
          </div>
        ) : corrections.length === 0 ? (
          <p className="p-6 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
            Không có giải trình nào đang chờ.
          </p>
        ) : (
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng giải trình chờ duyệt">
              <table className="w-full text-center border-collapse text-xs">
                <caption className="sr-only">Giải trình chấm công đang chờ duyệt</caption>
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                    <th scope="col" className="py-3 px-4">Nhân viên</th>
                    <th scope="col" className="py-3 px-4">Giờ đề nghị</th>
                    <th scope="col" className="py-3 px-4">Lý do</th>
                    <th scope="col" className="py-3 px-4">Gửi lúc</th>
                    <th scope="col" className="py-3 px-4 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {corrections.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                      <th scope="row" className="py-3 px-4 font-semibold text-sm">
                        {c.staffName ?? 'Không rõ tên'}
                      </th>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="block">Vào: {c.requestedClockIn ? formatDateTime(c.requestedClockIn) : '—'}</span>
                        <span className="block">Ra: {c.requestedClockOut ? formatDateTime(c.requestedClockOut) : '—'}</span>
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">{c.reason}</td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">{formatDateTime(c.createdAt)}</td>
                      <td className="py-3 px-4 text-center">
                        <SecondaryButton onClick={() => setReviewing(c)} className="!px-3 !py-1.5 !text-xs">
                          Xem & xử lý
                        </SecondaryButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(correctionsQuery.data?.totalPages ?? 0) > 1 && (
              <Pagination
                page={correctionPage}
                totalPages={correctionsQuery.data?.totalPages ?? 1}
                totalCount={correctionTotal}
                pageSize={CORRECTION_PAGE_SIZE}
                unitLabel="giải trình"
                disabled={correctionsQuery.loading}
                onChange={setCorrectionPage}
              />
            )}
          </div>
        )}
      </div>

      )}

      {showSummary && (
      <>
      {/* Tổng hợp công */}
      <div className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <CalendarCheck2 size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Tổng hợp công
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            {formatDate(range.from)} – {formatDate(range.to)}
          </span>
          {viewingLock && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30">
              <Lock size={11} aria-hidden="true" />
              Kỳ đã chốt
            </span>
          )}
        </h2>
        {summaryQuery.error ? (
          <Notice type="error" text={summaryQuery.error} />
        ) : !summaryQuery.data && !rangeErr ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
            <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
            Đang tải tổng hợp...
          </div>
        ) : allSummary.length === 0 ? (
          <p className="p-6 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
            Chưa có dữ liệu công trong khoảng ngày này.
          </p>
        ) : (
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
            <div ref={summaryFit.ref} className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng tổng hợp công">
              <table className="w-full text-center border-collapse text-xs">
                <caption className="sr-only">Tổng hợp công theo nhân viên</caption>
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                    <th scope="col" className="py-3 px-4">Nhân viên</th>
                    <th scope="col" className="py-3 px-4 text-center">Số ca</th>
                    <th scope="col" className="py-3 px-4 text-center">Giờ làm</th>
                    <th scope="col" className="py-3 px-4 text-center">Ban đêm</th>
                    <th scope="col" className="py-3 px-4 text-center">Trễ</th>
                    <th scope="col" className="py-3 px-4 text-center">Về sớm</th>
                    <th scope="col" className="py-3 px-4 text-center">Vắng</th>
                    <th scope="col" className="py-3 px-4 text-center">Thiếu giờ ra</th>
                    <th scope="col" className="py-3 px-4 text-center">Chờ duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {summary.map((row) => (
                    <tr key={row.staffUserId} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                      <th scope="row" className="py-3 px-4 font-semibold text-sm">
                        {row.fullName ?? 'Không rõ tên'}
                      </th>
                      <td className="py-3 px-4 text-center tabular-nums">{row.shifts}</td>
                      <td className="py-3 px-4 text-center tabular-nums">{hoursText(row.workedMinutes)}</td>
                      <td className="py-3 px-4 text-center tabular-nums">{hoursText(row.nightMinutes)}</td>
                      <td className={`py-3 px-4 text-center tabular-nums ${row.lateCount ? 'text-[var(--status-res-text)] font-semibold' : ''}`}>{row.lateCount}</td>
                      <td className={`py-3 px-4 text-center tabular-nums ${row.earlyLeaveCount ? 'text-[var(--status-res-text)] font-semibold' : ''}`}>{row.earlyLeaveCount}</td>
                      <td className={`py-3 px-4 text-center tabular-nums ${row.absentCount ? 'text-[var(--status-occ)] font-semibold' : ''}`}>{row.absentCount}</td>
                      <td className={`py-3 px-4 text-center tabular-nums ${row.missingClockOutCount ? 'text-[var(--status-occ)] font-semibold' : ''}`}>{row.missingClockOutCount}</td>
                      <td className={`py-3 px-4 text-center tabular-nums ${row.pendingCount ? 'text-[var(--status-res-text)] font-semibold' : ''}`}>{row.pendingCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {summaryPaged.totalPages > 1 && (
              <Pagination
                page={summaryPaged.page}
                totalPages={summaryPaged.totalPages}
                totalCount={summaryPaged.totalCount}
                pageSize={summaryFit.count}
                unitLabel="nhân viên"
                onChange={setSummaryPage}
              />
            )}
          </div>
        )}
      </div>

      {/* Kỳ công đã chốt */}
      <div className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Lock size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Kỳ công đã chốt
        </h2>
        {locksQuery.error ? (
          <Notice type="error" text={locksQuery.error} />
        ) : !locksQuery.data ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
            <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
            Đang tải kỳ công...
          </div>
        ) : locks.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Chưa chốt kỳ công nào.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {locks.map((lock) => {
              const active = viewingLock?.id === lock.id;
              return (
                <li key={lock.id}>
                  <button
                    type="button"
                    onClick={() => setOpenLock(lock)}
                    aria-pressed={active}
                    title="Xem tổng hợp công và tải CSV của kỳ này"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)]/50'
                    }`}
                  >
                    <Lock size={12} aria-hidden="true" />
                    {formatDate(lock.from)} – {formatDate(lock.to)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      </>
      )}

      {openLock && <LockedPeriodDialog lotId={lotId} lock={openLock} onClose={() => setOpenLock(null)} />}
      {reviewing && (
        <CorrectionReviewDialog
          correction={reviewing}
          onApprove={approveCorrection}
          onReject={rejectCorrection}
          onDone={(message) => {
            setReviewing(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setReviewing(null)}
        />
      )}
      {locking && (
        <LockPeriodDialog
          defaultFrom={range.from}
          defaultTo={range.to}
          onSubmit={lockPeriod}
          onDone={(message) => {
            setLocking(false);
            onChanged(message);
            reload();
          }}
          onClose={() => setLocking(false)}
        />
      )}
    </section>
  );
};

export default CorrectionsSummaryTab;
