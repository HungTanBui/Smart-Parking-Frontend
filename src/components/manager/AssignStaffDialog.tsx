import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX, normalizeSearch, staffInitials } from '@/components/manager/staffFormat';
import type { AvailableStaff } from '@/domain/entities/lot-staff.entity';
import { ApiError } from '@/services/api/apiClient';
import { ParkingLotService } from '@/services/api/parking-lot.service';

interface AssignStaffDialogProps {
  lots: { id: string; name: string }[];
  /** Lot preselected (the lot filter of the page), else the first lot. */
  defaultLotId?: string;
  onAssigned: (staffName: string, lotName: string) => void;
  onClose: () => void;
}

/**
 * Puts a free staff member on duty at one of the owner's lots: pick the lot, pick the person (only staff on
 * duty nowhere are listed), add an optional shift note.
 */
export const AssignStaffDialog: React.FC<AssignStaffDialogProps> = ({ lots, defaultLotId, onAssigned, onClose }) => {
  const [available, setAvailable] = useState<AvailableStaff[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [staffId, setStaffId] = useState('');
  const [lotId, setLotId] = useState(defaultLotId && lots.some((l) => l.id === defaultLotId) ? defaultLotId : lots[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lotRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    let cancelled = false;
    ParkingLotService.getAvailableStaff()
      .then((list) => {
        if (!cancelled) setAvailable(list);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(errorText(e, 'Không tải được danh sách nhân viên.'));
      });
    return () => {
      cancelled = true;
    };
  }, [listVersion]);

  const reloadList = () => {
    setAvailable(null);
    setLoadError(null);
    setListVersion((v) => v + 1);
  };

  const shown = useMemo(() => {
    const q = normalizeSearch(search);
    return (available ?? []).filter((s) => !q || normalizeSearch(`${s.fullName} ${s.phoneNumber ?? ''}`).includes(q));
  }, [available, search]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const person = available?.find((s) => s.staffUserId === staffId);
    if (!person) {
      setError('Vui lòng chọn nhân viên.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await ParkingLotService.assignLotStaff(lotId, person.staffUserId, note.trim() || null);
      onAssigned(person.fullName, lots.find((l) => l.id === lotId)?.name ?? '');
    } catch (err) {
      setError(errorText(err, 'Không phân công được. Vui lòng thử lại.'));
      // Someone else took this person (or the account changed): refresh the choices
      if (err instanceof ApiError && (err.status === 409 || err.status === 422)) {
        setStaffId('');
        reloadList();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Phân công nhân viên"
      onClose={onClose}
      busy={busy}
      initialFocusRef={lotRef}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="assign-staff-form" disabled={busy || !available?.length}>
            {busy ? 'Đang phân công...' : 'Phân công'}
          </PrimaryButton>
        </>
      }
    >
      <form id="assign-staff-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Notice type="error" text={error} />}

        <Field label="Bãi" htmlFor="assign-lot" required>
          <select
            id="assign-lot"
            ref={lotRef}
            value={lotId}
            onChange={(e) => setLotId(e.target.value)}
            disabled={busy}
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
          >
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>

        <fieldset className="flex flex-col gap-2 min-w-0">
          <legend className="text-xs font-semibold text-[var(--text-muted)] mb-1">
            Nhân viên<span className="text-red-500"> *</span>
          </legend>
          {loadError ? (
            <div className="flex flex-wrap items-center gap-2">
              <Notice type="error" text={loadError} />
              <SecondaryButton onClick={reloadList}>Thử lại</SecondaryButton>
            </div>
          ) : !available ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
              Đang tải danh sách nhân viên...
            </div>
          ) : available.length === 0 ? (
            <p className="py-4 text-sm text-[var(--text-muted)]">
              Không còn nhân viên nào chưa có bãi. Liên hệ Admin để tạo thêm tài khoản nhân viên hoặc gỡ người ở bãi khác.
            </p>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" aria-hidden="true" />
                <label htmlFor="assign-search" className="sr-only">
                  Tìm nhân viên để phân công
                </label>
                <input
                  id="assign-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên hoặc số điện thoại..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
              <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--border-main)] divide-y divide-[var(--border-main)]">
                {shown.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--text-muted)]">Không tìm thấy nhân viên nào phù hợp.</p>
                ) : (
                  shown.map((s) => (
                    <label
                      key={s.staffUserId}
                      className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] ${staffId === s.staffUserId ? 'bg-[var(--primary-soft)]' : ''}`}
                    >
                      <input
                        type="radio"
                        name="assign-staff"
                        value={s.staffUserId}
                        checked={staffId === s.staffUserId}
                        onChange={() => setStaffId(s.staffUserId)}
                        disabled={busy}
                        className="accent-[var(--primary)]"
                      />
                      <span
                        aria-hidden="true"
                        className="w-8 h-8 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-[11px] shrink-0 border border-[var(--border-main)]"
                      >
                        {staffInitials(s.fullName)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold truncate">{s.fullName}</span>
                        <span className="block text-[11px] text-[var(--text-muted)] tabular-nums">{s.phoneNumber ?? 'Chưa có số điện thoại'}</span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </>
          )}
        </fieldset>

        <Field label="Ghi chú ca" htmlFor="assign-note" hint={`Ví dụ: Ca sáng 6h–14h · ${note.length}/${NOTE_MAX}`}>
          <TextArea id="assign-note" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
        </Field>
      </form>
    </ManagerDialog>
  );
};

export default AssignStaffDialog;
