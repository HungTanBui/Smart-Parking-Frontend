import React, { useState } from 'react';
import { MapPinned, Pencil, Plus, Power, RefreshCw, RotateCcw } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput, Pagination } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import type { LotPosition } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';
import { pageOf, useFitRows } from '@/components/manager/shifts/useFitRows';

const NAME_MAX = 50;

const fetchPositions = (lotId: string) => ShiftService.getPositions(lotId, true);

const rowActionClass =
  'p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center justify-center cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed';

interface PositionsTabProps {
  lotId: string;
  /** Tăng để tải lại danh sách. */
  version: number;
  onChanged: (message: string) => void;
}

/**
 * Tab "Vị trí": vị trí làm việc của bãi (Cổng vào, Khu sạc EV…) để chọn khi phân công.
 * Không xoá vị trí, chỉ ngừng dùng – phân công cũ vẫn giữ tên vị trí lúc phân.
 */
export const PositionsTab: React.FC<PositionsTabProps> = ({ lotId, version, onChanged }) => {
  const [localVersion, setLocalVersion] = useState(0);
  const [editing, setEditing] = useState<{ position: LotPosition | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = useApiQuery([lotId], fetchPositions, version + localVersion, 'Không tải được danh sách vị trí.');
  const allPositions = query.data ?? [];
  const fit = useFitRows({ reserve: 96 });
  const [page, setPage] = useState(1);
  const paged = pageOf(allPositions, page, fit.count);
  const positions = paged.items;
  const reload = () => setLocalVersion((v) => v + 1);
  const nextSortOrder = allPositions.reduce((max, p) => Math.max(max, p.sortOrder), 0) + 10;

  const toggleActive = async (position: LotPosition) => {
    setBusyId(position.id);
    setError(null);
    try {
      if (position.isActive) {
        await ShiftService.deactivatePosition(lotId, position.id);
        onChanged(`Đã ngừng dùng vị trí ${position.name}.`);
      } else {
        await ShiftService.updatePosition(lotId, position.id, {
          name: position.name,
          sortOrder: position.sortOrder,
          isActive: true,
        });
        onChanged(`Đã dùng lại vị trí ${position.name}.`);
      }
      reload();
    } catch (err) {
      setError(errorText(err, 'Không cập nhật được vị trí. Vui lòng thử lại.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Vị trí làm việc">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex gap-2">
          <SecondaryButton onClick={reload} disabled={query.loading}>
            <RefreshCw size={15} className={query.loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </SecondaryButton>
          <PrimaryButton onClick={() => setEditing({ position: null })}>
            <Plus size={15} aria-hidden="true" />
            Thêm vị trí
          </PrimaryButton>
        </div>
      </div>

      {(query.error || error) && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice type="error" text={(query.error ?? error) as string} />
          {query.error && <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>}
        </div>
      )}

      {!query.data && !query.error ? (
        <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
          <RefreshCw size={22} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs text-[var(--text-muted)]">Đang tải danh sách vị trí...</span>
        </div>
      ) : allPositions.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <MapPinned size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Bãi chưa có vị trí làm việc nào.</span>
          <span className="text-xs">Bấm "Thêm vị trí" (ví dụ: Cổng vào, Khu sạc EV) trước khi phân công.</span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
          <div ref={fit.ref} className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng vị trí làm việc">
            <table className="w-full text-center border-collapse text-xs">
              <caption className="sr-only">Vị trí làm việc của bãi</caption>
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                  <th scope="col" className="py-3.5 px-5">Tên vị trí</th>
                  <th scope="col" className="py-3.5 px-5">Thứ tự</th>
                  <th scope="col" className="py-3.5 px-5">Trạng thái</th>
                  <th scope="col" className="py-3.5 px-5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((position) => (
                  <tr key={position.id} className="border-b last:border-b-0 border-[var(--border-main)]">
                    <th scope="row" className="py-4 px-5 font-semibold text-sm text-[var(--text-main)]">
                      {position.name}
                    </th>
                    <td className="py-4 px-5 tabular-nums">{position.sortOrder}</td>
                    <td className="py-4 px-5">
                      {position.isActive ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-avail)]/15 text-[var(--status-avail-text)] border-[var(--status-avail)]/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-avail)]" aria-hidden="true" />
                          Đang dùng
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]">
                          Ngừng dùng
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing({ position })}
                          className={rowActionClass}
                          aria-label={`Sửa vị trí ${position.name}`}
                          title="Sửa vị trí"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(position)}
                          disabled={busyId === position.id}
                          className={rowActionClass}
                          aria-label={position.isActive ? `Ngừng dùng vị trí ${position.name}` : `Dùng lại vị trí ${position.name}`}
                          title={position.isActive ? 'Ngừng dùng' : 'Dùng lại'}
                        >
                          {position.isActive ? <Power size={15} aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />}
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
              unitLabel="vị trí"
              onChange={setPage}
            />
          )}
        </div>
      )}

      {editing && (
        <PositionFormDialog
          lotId={lotId}
          position={editing.position}
          defaultSortOrder={nextSortOrder}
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

interface PositionFormDialogProps {
  lotId: string;
  /** Vị trí đang sửa; null = thêm mới. */
  position: LotPosition | null;
  defaultSortOrder: number;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Thêm / sửa tên và thứ tự hiển thị của một vị trí. */
const PositionFormDialog: React.FC<PositionFormDialogProps> = ({ lotId, position, defaultSortOrder, onSaved, onClose }) => {
  const [name, setName] = useState(position?.name ?? '');
  const [sortOrder, setSortOrder] = useState(String(position?.sortOrder ?? defaultSortOrder));
  const [nameError, setNameError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const order = Number(sortOrder);
    const badName = !trimmed ? 'Vui lòng nhập tên vị trí.' : trimmed.length > NAME_MAX ? `Tên tối đa ${NAME_MAX} ký tự.` : null;
    const badOrder = !Number.isInteger(order) || order < 0 || order > 999 ? 'Thứ tự từ 0 đến 999.' : null;
    setNameError(badName);
    setOrderError(badOrder);
    if (badName || badOrder) return;
    setBusy(true);
    setError(null);
    try {
      if (position) {
        await ShiftService.updatePosition(lotId, position.id, { name: trimmed, sortOrder: order, isActive: position.isActive });
        onSaved(`Đã cập nhật vị trí ${trimmed}.`);
      } else {
        await ShiftService.createPosition(lotId, { name: trimmed, sortOrder: order });
        onSaved(`Đã thêm vị trí ${trimmed}.`);
      }
    } catch (err) {
      setError(errorText(err, 'Không lưu được vị trí. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title={position ? 'Sửa vị trí' : 'Thêm vị trí'}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="position-form" disabled={busy}>
            {busy ? 'Đang lưu...' : position ? 'Lưu' : 'Thêm'}
          </PrimaryButton>
        </>
      }
    >
      <form id="position-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Notice type="error" text={error} />}
        <Field label="Tên vị trí" htmlFor="position-name" required error={nameError ?? undefined} hint={`Tối đa ${NAME_MAX} ký tự`}>
          <TextInput
            id="position-name"
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
            disabled={busy}
            invalid={Boolean(nameError)}
            placeholder="Ví dụ: Khu sạc EV"
          />
        </Field>
        <Field label="Thứ tự hiển thị" htmlFor="position-order" error={orderError ?? undefined} hint="Số nhỏ hiện trước">
          <TextInput
            id="position-order"
            type="number"
            min={0}
            max={999}
            step={10}
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value);
              setOrderError(null);
            }}
            disabled={busy}
            invalid={Boolean(orderError)}
          />
        </Field>
        {position && (
          <p className="text-[11px] text-[var(--text-muted)]">Đổi tên không làm thay đổi tên vị trí trên các phân công đã có.</p>
        )}
      </form>
    </ManagerDialog>
  );
};

export default PositionsTab;
