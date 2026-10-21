import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LOT_STATUS_LABELS,
  formatPercent,
  formatVnDate,
  type LotFormValues,
  type LotListQuery,
  type LotStatus,
  type ManagedParkingLot,
  type PagedResult,
} from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import {
  ActiveBadge,
  AdminLayout,
  Card,
  Checkbox,
  ConfirmDialog,
  IconButton,
  LotStatusBadge,
  Notice,
  Pagination,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  Spinner,
  TextInput,
} from '@/components/admin/AdminUi';
import { toApiErrorInfo, useCanManageLots } from '@/components/admin/adminHelpers';
import LotFormModal from '@/components/admin/LotFormModal';
import LotStatusModal from '@/components/admin/LotStatusModal';

const PAGE_SIZE = 10;

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; lot: ManagedParkingLot }
  | { kind: 'status'; lot: ManagedParkingLot }
  | { kind: 'toggleActive'; lot: ManagedParkingLot }
  | null;

// Quản lý bãi đỗ: danh sách, tìm kiếm (không dấu), lọc trạng thái, phân trang; Admin thêm/sửa/đổi trạng thái/ngừng hoạt động
export const LotManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const canManage = useCanManageLots();

  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState<LotListQuery>({ search: '', status: '', includeInactive: false, page: 1, pageSize: PAGE_SIZE });
  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${JSON.stringify(query)}#${reloadCount}`;
  const [result, setResult] = useState<{ key: string; data?: PagedResult<ManagedParkingLot>; error?: string }>({ key: '' });

  const [dialog, setDialog] = useState<Dialog>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    parkingLotAdminService
      .getLots(query)
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, data });
      })
      .catch((error) => {
        if (!cancelled) setResult({ key: requestKey, error: toApiErrorInfo(error, 'Không tải được danh sách bãi đỗ.').message });
      });
    return () => {
      cancelled = true;
    };
  }, [query, requestKey]);

  const loading = result.key !== requestKey;
  const data = result.data;
  const reload = () => setReloadCount((c) => c + 1);
  const updateQuery = (patch: Partial<LotListQuery>) => setQuery((q) => ({ ...q, page: 1, ...patch }));

  const closeDialog = () => {
    setDialog(null);
    setConfirmError(null);
  };

  const done = (text: string) => {
    closeDialog();
    setNotice({ type: 'success', text });
    reload();
  };

  const handleCreate = async (values: LotFormValues) => {
    const lot = await parkingLotAdminService.createLot(values);
    done(`Đã tạo bãi đỗ "${lot.name}" (mã ${lot.code}).`);
  };

  const handleEdit = (lotId: string) => async (values: LotFormValues) => {
    const lot = await parkingLotAdminService.updateLot(lotId, values);
    done(`Đã cập nhật bãi đỗ "${lot.name}".`);
  };

  const handleStatus = (lotId: string) => async (status: LotStatus, reason: string) => {
    const lot = await parkingLotAdminService.changeStatus(lotId, status, reason);
    done(`Bãi "${lot.name}" chuyển sang ${LOT_STATUS_LABELS[lot.status]}.`);
  };

  const handleToggleActive = async (lot: ManagedParkingLot) => {
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (lot.isActive) {
        await parkingLotAdminService.deactivateLot(lot.id);
        done(`Đã ngừng hoạt động bãi "${lot.name}".`);
      } else {
        await parkingLotAdminService.activateLot(lot.id);
        done(`Bãi "${lot.name}" đã hoạt động lại.`);
      }
    } catch (error) {
      setConfirmError(toApiErrorInfo(error).message);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <AdminLayout
      title="Quản lý bãi đỗ"
      subtitle={canManage ? 'Thêm, sửa, đổi trạng thái và ngừng hoạt động bãi đỗ.' : 'Chế độ xem: chỉ Admin được thay đổi dữ liệu.'}
      actions={
        canManage && (
          <PrimaryButton onClick={() => setDialog({ kind: 'create' })}>
            <span className="material-symbols-outlined text-[18px]">add</span>
            Thêm bãi
          </PrimaryButton>
        )
      }
    >
      {notice && <Notice type={notice.type} text={notice.text} onClose={() => setNotice(null)} />}

      <Card className="p-4 mb-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            updateQuery({ search: searchText });
          }}
          role="search"
        >
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="lot-search" className="text-xs font-semibold text-[var(--text-muted)]">Tìm theo tên hoặc địa chỉ</label>
            <div className="flex gap-2 mt-1">
              <TextInput
                id="lot-search"
                value={searchText}
                placeholder="vd: nguyen hue (gõ không dấu cũng được)"
                onChange={(e) => setSearchText(e.target.value)}
              />
              <SecondaryButton type="submit">Tìm</SecondaryButton>
            </div>
          </div>
          <div className="w-44">
            <label htmlFor="lot-status-filter" className="text-xs font-semibold text-[var(--text-muted)]">Trạng thái</label>
            <SelectInput
              id="lot-status-filter"
              className="mt-1"
              value={query.status ?? ''}
              onChange={(e) => updateQuery({ status: e.target.value as LotStatus | '' })}
            >
              <option value="">Tất cả</option>
              {(Object.keys(LOT_STATUS_LABELS) as LotStatus[]).map((s) => (
                <option key={s} value={s}>{LOT_STATUS_LABELS[s]}</option>
              ))}
            </SelectInput>
          </div>
          {canManage && (
            <div className="pb-2">
              <Checkbox
                id="lot-include-inactive"
                label="Hiện cả bãi đã ngừng"
                checked={!!query.includeInactive}
                onChange={(checked) => updateQuery({ includeInactive: checked })}
              />
            </div>
          )}
          <IconButton icon="refresh" label="Làm mới" onClick={reload} />
        </form>
      </Card>

      <Card className="overflow-hidden">
        {result.error && !loading && <div className="p-4"><Notice type="error" text={result.error} /></div>}
        {!data && loading && <Spinner />}
        {data && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface-2)] text-xs text-[var(--text-muted)] uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Mã</th>
                    <th className="text-left px-4 py-3">Bãi đỗ</th>
                    <th className="text-left px-4 py-3">Trạng thái</th>
                    <th className="text-right px-4 py-3">Tổng chỗ</th>
                    <th className="text-right px-4 py-3">Trống</th>
                    <th className="text-right px-4 py-3">Lấp đầy</th>
                    <th className="text-left px-4 py-3">Ngày tạo</th>
                    {canManage && <th className="text-right px-4 py-3">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className={loading ? 'opacity-60' : ''}>
                  {data.items.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 7} className="px-4 py-10 text-center text-[var(--text-muted)]">
                        Không có bãi đỗ nào phù hợp.
                      </td>
                    </tr>
                  )}
                  {data.items.map((lot) => (
                    <tr
                      key={lot.id}
                      className="border-t border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                      onClick={() => navigate(`/admin/lots/${lot.id}`)}
                      data-testid={`lot-row-${lot.code}`}
                    >
                      <td className="px-4 py-3 font-mono text-xs">{lot.code}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{lot.name}</div>
                        <div className="text-xs text-[var(--text-muted)] line-clamp-1">{lot.address}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <LotStatusBadge status={lot.status} />
                          <ActiveBadge isActive={lot.isActive} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">{lot.slots.total}</td>
                      <td className="px-4 py-3 text-right">{lot.slots.available}</td>
                      <td className="px-4 py-3 text-right">{formatPercent(lot.slots.occupancyRate)}</td>
                      <td className="px-4 py-3">{formatVnDate(lot.createdAt)}</td>
                      {canManage && (
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            <IconButton icon="edit" label={`Sửa ${lot.name}`} onClick={() => setDialog({ kind: 'edit', lot })} />
                            <IconButton icon="sync_alt" label={`Đổi trạng thái ${lot.name}`} onClick={() => setDialog({ kind: 'status', lot })} />
                            {lot.isActive ? (
                              <IconButton icon="block" danger label={`Ngừng hoạt động ${lot.name}`} onClick={() => setDialog({ kind: 'toggleActive', lot })} />
                            ) : (
                              <IconButton icon="restart_alt" label={`Hoạt động lại ${lot.name}`} onClick={() => setDialog({ kind: 'toggleActive', lot })} />
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              totalCount={data.totalCount}
              onChange={(page) => setQuery((q) => ({ ...q, page }))}
            />
          </>
        )}
      </Card>

      {dialog?.kind === 'create' && <LotFormModal lot={null} onClose={closeDialog} onSubmit={handleCreate} />}
      {dialog?.kind === 'edit' && <LotFormModal lot={dialog.lot} onClose={closeDialog} onSubmit={handleEdit(dialog.lot.id)} />}
      {dialog?.kind === 'status' && <LotStatusModal lot={dialog.lot} onClose={closeDialog} onSubmit={handleStatus(dialog.lot.id)} />}
      {dialog?.kind === 'toggleActive' && (
        <ConfirmDialog
          title={dialog.lot.isActive ? 'Ngừng hoạt động bãi đỗ' : 'Cho bãi hoạt động lại'}
          message={
            dialog.lot.isActive ? (
              <>
                Ngừng hoạt động <strong>{dialog.lot.name}</strong>? Bãi sẽ bị ẩn khỏi danh sách của khách, dữ liệu và lịch sử được giữ nguyên.
              </>
            ) : (
              <>
                Cho <strong>{dialog.lot.name}</strong> hoạt động lại và hiện trong danh sách của khách?
              </>
            )
          }
          confirmLabel={dialog.lot.isActive ? 'Ngừng hoạt động' : 'Hoạt động lại'}
          danger={dialog.lot.isActive}
          busy={confirmBusy}
          error={confirmError}
          onConfirm={() => handleToggleActive(dialog.lot)}
          onClose={closeDialog}
        />
      )}
    </AdminLayout>
  );
};

export default LotManagementPage;
