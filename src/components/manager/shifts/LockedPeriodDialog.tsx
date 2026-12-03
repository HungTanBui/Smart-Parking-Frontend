import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, Lock, RefreshCw } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import ShiftDialog from '@/components/manager/shifts/ShiftDialog';
import { errorText } from '@/components/manager/staffFormat';
import { formatDate, formatDateTime, minutesText, saveBlob } from '@/components/manager/shifts/shiftFormat';
import type { AttendanceLock, AttendanceSummaryRow } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

interface LockedPeriodDialogProps {
  lotId: string;
  lock: AttendanceLock;
  onClose: () => void;
}

const sum = (rows: AttendanceSummaryRow[], pick: (r: AttendanceSummaryRow) => number) =>
  rows.reduce((total, row) => total + pick(row), 0);

/** Xem lại một kỳ công đã chốt: tổng hợp công từng nhân viên (không sửa được nữa) và tải CSV của kỳ. */
export const LockedPeriodDialog: React.FC<LockedPeriodDialogProps> = ({ lotId, lock, onClose }) => {
  const [rows, setRows] = useState<AttendanceSummaryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ShiftService.getSummary(lotId, lock.from, lock.to)
      .then((data) => !cancelled && setRows(data))
      .catch((err) => !cancelled && setError(errorText(err, 'Không tải được tổng hợp công của kỳ này.')));
    return () => {
      cancelled = true;
    };
  }, [lotId, lock.from, lock.to]);

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const file = await ShiftService.downloadSummaryCsv(lotId, lock.from, lock.to);
      saveBlob(file.blob, file.fileName);
    } catch (err) {
      toast.error(errorText(err, 'Không tải được CSV. Vui lòng thử lại.'));
      setError(errorText(err, 'Không tải được CSV. Vui lòng thử lại.'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ShiftDialog
      title={`Kỳ công ${formatDate(lock.from)} – ${formatDate(lock.to)}`}
      onClose={onClose}
      busy={downloading}
      size="lg"
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={downloading}>
            Đóng
          </SecondaryButton>
          <PrimaryButton onClick={download} disabled={downloading}>
            <Download size={15} aria-hidden="true" />
            {downloading ? 'Đang tải...' : 'Tải CSV'}
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="inline-flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30">
            <Lock size={11} aria-hidden="true" />
            Kỳ đã chốt
          </span>
          Chốt lúc {formatDateTime(lock.lockedAt)}. Số liệu không còn sửa được.
        </p>

        {error && <Notice type="error" text={error} />}

        {!rows && !error ? (
          <div className="flex items-center gap-2 py-6 justify-center text-xs text-[var(--text-muted)]">
            <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
            Đang tải tổng hợp công...
          </div>
        ) : rows && rows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">Kỳ này không có ca nào.</p>
        ) : rows ? (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                ['Nhân viên', String(rows.length)],
                ['Số ca', String(sum(rows, (r) => r.shifts))],
                ['Giờ làm', minutesText(sum(rows, (r) => r.workedMinutes))],
                ['Ban đêm', minutesText(sum(rows, (r) => r.nightMinutes))],
              ].map(([label, value]) => (
                <div key={label} className="px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{label}</dt>
                  <dd className="text-sm font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="max-h-[55vh] overflow-auto rounded-xl border border-[var(--border-main)]" tabIndex={0} role="region" aria-label="Tổng hợp công của kỳ">
              <table className="w-full text-center border-collapse text-xs">
                <caption className="sr-only">Tổng hợp công theo nhân viên của kỳ đã chốt</caption>
                <thead className="sticky top-0">
                  <tr className="bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap">Nhân viên</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Số ca</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Giờ làm</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Ban đêm</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Trễ</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Về sớm</th>
                    <th scope="col" className="py-2.5 px-3 whitespace-nowrap text-center">Vắng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {rows.map((row) => (
                    <tr key={row.staffUserId}>
                      <th scope="row" className="py-2.5 px-3 whitespace-nowrap font-semibold">{row.fullName ?? 'Không rõ tên'}</th>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center tabular-nums">{row.shifts}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center tabular-nums">{minutesText(row.workedMinutes)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center tabular-nums">{minutesText(row.nightMinutes)}</td>
                      <td className={`py-2.5 px-3 text-center tabular-nums ${row.lateCount ? 'text-[var(--status-res-text)] font-semibold' : ''}`}>{row.lateCount}</td>
                      <td className={`py-2.5 px-3 text-center tabular-nums ${row.earlyLeaveCount ? 'text-[var(--status-res-text)] font-semibold' : ''}`}>{row.earlyLeaveCount}</td>
                      <td className={`py-2.5 px-3 text-center tabular-nums ${row.absentCount ? 'text-[var(--status-occ)] font-semibold' : ''}`}>{row.absentCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </ShiftDialog>
  );
};

export default LockedPeriodDialog;
