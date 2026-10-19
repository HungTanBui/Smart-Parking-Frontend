import React, { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  LOT_STATUS_LABELS,
  type LotFormValues,
  type LotStatus,
} from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import {
  ActiveBadge,
  AdminLayout,
  ConfirmDialog,
  DangerButton,
  LotStatusBadge,
  Notice,
  SecondaryButton,
  Spinner,
} from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery, useCanManageLots } from '@/components/admin/adminHelpers';
import LotFormModal from '@/components/admin/LotFormModal';
import LotStatusModal from '@/components/admin/LotStatusModal';
import LotInfoTab from '@/components/admin/LotInfoTab';
import LotStructureTab from '@/components/admin/LotStructureTab';
import LotPricingTab from '@/components/admin/LotPricingTab';

type TabId = 'info' | 'structure' | 'pricing';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'info', label: 'Thông tin', icon: 'info' },
  { id: 'structure', label: 'Tầng / Khu / Ô đỗ', icon: 'grid_view' },
  { id: 'pricing', label: 'Bảng giá', icon: 'payments' },
];

const fetchLot = (lotId: string) => parkingLotAdminService.getLot(lotId);

// Chi tiết một bãi đỗ cho Admin/Manager: 3 tab Thông tin | Tầng/Khu/Ô đỗ | Bảng giá
export const LotAdminDetailPage: React.FC = () => {
  const { lotId = '' } = useParams<{ lotId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: TabId = tabParam === 'structure' || tabParam === 'pricing' ? tabParam : 'info';
  const canManage = useCanManageLots();

  const [version, setVersion] = useState(0);
  const lotQuery = useApiQuery([lotId], fetchLot, version, 'Không tải được thông tin bãi đỗ.');
  const lot = lotQuery.data;

  const [dialog, setDialog] = useState<'edit' | 'status' | 'toggleActive' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const reload = () => setVersion((v) => v + 1);
  const done = (text: string) => {
    setDialog(null);
    setConfirmError(null);
    setNotice(text);
    reload();
  };

  const handleEdit = async (values: LotFormValues) => {
    const updated = await parkingLotAdminService.updateLot(lotId, values);
    done(`Đã cập nhật bãi đỗ "${updated.name}".`);
  };

  const handleStatus = async (status: LotStatus, reason: string) => {
    const updated = await parkingLotAdminService.changeStatus(lotId, status, reason);
    done(`Bãi chuyển sang ${LOT_STATUS_LABELS[updated.status]}.`);
  };

  const handleToggleActive = async () => {
    if (!lot) return;
    setBusy(true);
    setConfirmError(null);
    try {
      if (lot.isActive) {
        await parkingLotAdminService.deactivateLot(lot.id);
        done('Đã ngừng hoạt động bãi đỗ.');
      } else {
        await parkingLotAdminService.activateLot(lot.id);
        done('Bãi đỗ đã hoạt động lại.');
      }
    } catch (error) {
      setConfirmError(toApiErrorInfo(error).message);
    } finally {
      setBusy(false);
    }
  };

  const backLink = (
    <Link to="/admin/lots" className="text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1 mb-3">
      <span className="material-symbols-outlined text-[18px]">arrow_back</span>Danh sách bãi đỗ
    </Link>
  );

  if (!lot) {
    return (
      <AdminLayout title="Chi tiết bãi đỗ">
        {backLink}
        {lotQuery.error ? <Notice type="error" text={lotQuery.error} /> : <Spinner />}
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      title={lot.name}
      subtitle={`${lot.code} · ${lot.address}`}
      actions={
        <>
          <LotStatusBadge status={lot.status} />
          {!lot.isActive && <ActiveBadge isActive={false} />}
          {canManage && (
            <>
              <SecondaryButton onClick={() => setDialog('edit')}>
                <span className="material-symbols-outlined text-[18px]">edit</span>Sửa
              </SecondaryButton>
              <SecondaryButton onClick={() => setDialog('status')}>
                <span className="material-symbols-outlined text-[18px]">sync_alt</span>Đổi trạng thái
              </SecondaryButton>
              {lot.isActive ? (
                <DangerButton onClick={() => setDialog('toggleActive')}>
                  <span className="material-symbols-outlined text-[18px]">block</span>Ngừng hoạt động
                </DangerButton>
              ) : (
                <SecondaryButton onClick={() => setDialog('toggleActive')}>
                  <span className="material-symbols-outlined text-[18px]">restart_alt</span>Hoạt động lại
                </SecondaryButton>
              )}
            </>
          )}
        </>
      }
    >
      {backLink}
      {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}
      {lotQuery.error && <Notice type="error" text={lotQuery.error} />}

      <div role="tablist" aria-label="Thông tin bãi đỗ" className="flex flex-wrap gap-1 mb-4 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] w-fit">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setSearchParams(t.id === 'info' ? {} : { tab: t.id }, { replace: true })}
            className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === t.id ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'info' && <LotInfoTab lot={lot} />}
      {tab === 'structure' && <LotStructureTab lotId={lot.id} canManage={canManage} onChanged={reload} />}
      {tab === 'pricing' && <LotPricingTab lotId={lot.id} canManage={canManage} />}

      {dialog === 'edit' && <LotFormModal lot={lot} onClose={() => setDialog(null)} onSubmit={handleEdit} />}
      {dialog === 'status' && <LotStatusModal lot={lot} onClose={() => setDialog(null)} onSubmit={handleStatus} />}
      {dialog === 'toggleActive' && (
        <ConfirmDialog
          title={lot.isActive ? 'Ngừng hoạt động bãi đỗ' : 'Cho bãi hoạt động lại'}
          message={
            lot.isActive
              ? 'Bãi sẽ bị ẩn khỏi danh sách của khách, dữ liệu và lịch sử được giữ nguyên.'
              : 'Bãi sẽ hiện lại trong danh sách của khách.'
          }
          confirmLabel={lot.isActive ? 'Ngừng hoạt động' : 'Hoạt động lại'}
          danger={lot.isActive}
          busy={busy}
          error={confirmError}
          onConfirm={handleToggleActive}
          onClose={() => {
            setDialog(null);
            setConfirmError(null);
          }}
        />
      )}
    </AdminLayout>
  );
};

export default LotAdminDetailPage;
