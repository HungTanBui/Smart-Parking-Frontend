import React, { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Power, RefreshCw, Timer } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton, Pagination } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import ShiftFormDialog from '@/components/manager/shifts/ShiftFormDialog';
import { shiftLengthMinutes } from '@/components/manager/shifts/shiftFormat';
import type { Shift, ShiftFormValues } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';
import { pageOf, useFitRows } from '@/components/manager/shifts/useFitRows';

const fetchShifts = (lotId: string) => ShiftService.getShifts(lotId, true);

const rowActionClass =
  'p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center justify-center cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed';

const durationText = (shift: Shift): string => {
  const minutes = shiftLengthMinutes(shift.startTime, shift.endTime);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}g ${m}p` : `${h}g`;
};

const paidText = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}g ${m}p` : `${h}g`;
};

interface ShiftListTabProps {
  lotId: string;
  /** Tăng để tải lại danh sách ca. */
  version: number;
  onChanged: (message: string) => void;
}

/** Tab "Ca làm": bảng ca của bãi, tạo / sửa ca và ngừng ca (có xác nhận). */
export const ShiftListTab: React.FC<ShiftListTabProps> = ({ lotId, version, onChanged }) => {
  const [localVersion, setLocalVersion] = useState(0);
  const [dialog, setDialog] = useState<{ kind: 'form'; shift: Shift | null } | { kind: 'deactivate'; shift: Shift } | null>(null);
  const query = useApiQuery([lotId], fetchShifts, version + localVersion, 'Không tải được danh sách ca làm việc.');
  const allShifts = query.data ?? [];
  const fit = useFitRows({ reserve: 96 });
  const [page, setPage] = useState(1);
  const paged = pageOf(allShifts, page, fit.count);
  const shifts = paged.items;
  const reload = () => setLocalVersion((v) => v + 1);

  const saveShift = async (values: ShiftFormValues) => {
    if (dialog?.kind !== 'form') return;
    if (dialog.shift) await ShiftService.updateShift(lotId, dialog.shift.id, values);
    else await ShiftService.createShift(lotId, values);
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Ca làm">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex gap-2">
          <SecondaryButton onClick={reload} disabled={query.loading}>
            <RefreshCw size={15} className={query.loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </SecondaryButton>
          <PrimaryButton onClick={() => setDialog({ kind: 'form', shift: null })}>
            <Plus size={15} aria-hidden="true" />
            Tạo ca
          </PrimaryButton>
        </div>
      </div>

      {query.error && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice type="error" text={query.error} />
          <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>
        </div>
      )}

      {!query.data && !query.error ? (
        <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
          <RefreshCw size={22} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs text-[var(--text-muted)]">Đang tải danh sách ca...</span>
        </div>
      ) : allShifts.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <Timer size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Bãi chưa có ca làm việc nào.</span>
          <span className="text-xs">Bấm "Tạo ca" để thêm ca đầu tiên trước khi phân công nhân viên.</span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
          <div ref={fit.ref} className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng ca làm việc">
            <table className="w-full text-center border-collapse text-xs">
              <caption className="sr-only">Ca làm việc của bãi</caption>
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                  <th scope="col" className="py-3.5 px-5">Tên ca</th>
                  <th scope="col" className="py-3.5 px-5">Thời gian</th>
                  <th scope="col" className="py-3.5 px-5">Nghỉ</th>
                  <th scope="col" className="py-3.5 px-5">Có lương</th>
                  <th scope="col" className="py-3.5 px-5">Trạng thái</th>
                  <th scope="col" className="py-3.5 px-5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-main)]">
                {shifts.map((shift) => (
                  <tr key={shift.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                    <th scope="row" className="py-4 px-5 font-semibold text-sm">
                      <span className="inline-flex items-center gap-1.5">
                        {shift.name}
                      </span>
                    </th>
                    <td className="py-4 px-5 font-medium tabular-nums">
                      {shift.startTime}–{shift.endTime}
                      <span className="ml-2 text-[var(--text-muted)] font-['Be_Vietnam_Pro',sans-serif]">{durationText(shift)}</span>
                    </td>
                    <td className="py-4 px-5 tabular-nums">
                      {shift.breakMinutes > 0 && shift.breakStartTime ? (
                        <>
                          {shift.breakStartTime}–{shift.breakEndTime}
                          <span className="ml-1.5 text-[var(--text-muted)]">({shift.breakMinutes} phút)</span>
                        </>
                      ) : shift.breakMinutes > 0 ? (
                        `${shift.breakMinutes} phút`
                      ) : (
                        <span className="text-[var(--text-muted)]">Không nghỉ</span>
                      )}
                    </td>
                    <td className="py-4 px-5 tabular-nums">{paidText(shift.paidMinutes)}</td>
                    <td className="py-4 px-5">
                      {shift.isActive ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-avail)]/15 text-[var(--status-avail-text)] border-[var(--status-avail)]/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-avail)]" aria-hidden="true" />
                          Đang hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]">
                          Đã ngừng
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDialog({ kind: 'form', shift })}
                          className={rowActionClass}
                          aria-label={`Sửa ca ${shift.name}`}
                          title="Sửa ca"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDialog({ kind: 'deactivate', shift })}
                          disabled={!shift.isActive}
                          className={`${rowActionClass} hover:!text-red-500`}
                          aria-label={`Ngừng ca ${shift.name}`}
                          title="Ngừng ca"
                        >
                          <Power size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {paged.totalPages > 1 && (
            <Pagination
              page={paged.page}
              totalPages={paged.totalPages}
              totalCount={paged.totalCount}
              pageSize={fit.count}
              unitLabel="ca"
              onChange={setPage}
            />
          )}
        </div>
      )}

      {dialog?.kind === 'form' && (
        <ShiftFormDialog
          shift={dialog.shift}
          onSubmit={saveShift}
          onSaved={(message) => {
            setDialog(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'deactivate' && (
        <DeactivateShiftDialog
          shift={dialog.shift}
          lotId={lotId}
          onDone={(message) => {
            setDialog(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
};

interface DeactivateShiftDialogProps {
  lotId: string;
  shift: Shift;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Xác nhận ngừng ca (không xoá lịch sử). */
const DeactivateShiftDialog: React.FC<DeactivateShiftDialogProps> = ({ lotId, shift, onDone, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await ShiftService.deactivateShift(lotId, shift.id);
      onDone(`Đã ngừng ca ${shift.name}.`);
    } catch (err) {
      toast.error(errorText(err, 'Không ngừng được ca. Vui lòng thử lại.'));
      setError(errorText(err, 'Không ngừng được ca. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Ngừng ca làm việc"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <SecondaryButton onClick={confirm} disabled={busy} className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10">
            {busy ? 'Đang ngừng...' : 'Ngừng ca'}
          </SecondaryButton>
        </>
      }
    >
      {error && <Notice type="error" text={error} />}
      <p className="text-sm leading-relaxed">
        Ngừng ca <span className="font-semibold">{shift.name}</span> ({shift.startTime}–{shift.endTime})?
      </p>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
        Ca đã ngừng sẽ không phân công mới được nữa; các phân công và lịch sử chấm công cũ vẫn được giữ.
      </p>
    </ManagerDialog>
  );
};

export default ShiftListTab;
