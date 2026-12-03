import React, { useState } from 'react';
import { ArrowLeft, Info, LayoutGrid, Pencil, RefreshCw, type LucideIcon } from 'lucide-react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  LOT_STATUS_LABELS,
  type LotFormValues,
  type LotStatus,
} from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import {
  ActiveBadge,
  AdminLayout,
  LotStatusBadge,
  Notice,
  SecondaryButton,
  Spinner,
} from '@/components/admin/AdminUi';
import { useApiQuery, useCanManageLots } from '@/components/admin/adminHelpers';
import LotFormModal from '@/components/admin/LotFormModal';
import LotStatusModal from '@/components/admin/LotStatusModal';
import LotInfoTab from '@/components/admin/LotInfoTab';
import LotStructureTab from '@/components/admin/LotStructureTab';
import PenaltyAreaWarningBanner from '@/components/admin/PenaltyAreaWarningBanner';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

type TabId = 'info' | 'structure';

const TABS: { id: TabId; label: string; Icon: LucideIcon }[] = [
  { id: 'info', label: 'Thông tin', Icon: Info },
  { id: 'structure', label: 'Tầng / Khu / Ô đỗ', Icon: LayoutGrid },
];

const fetchLot = (lotId: string) => parkingLotAdminService.getLot(lotId);

// Chi tiết một bãi đỗ cho chủ bãi (Manager): 2 tab Thông tin | Tầng/Khu/Ô đỗ. Bảng giá ở trang riêng /manager/pricing.
// Ngừng hoạt động / mở lại bãi là việc của Admin (trang /admin/lots).
export const LotAdminDetailPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const { lotId = '' } = useParams<{ lotId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: TabId = tabParam === 'structure' ? tabParam : 'info';
  const canManage = useCanManageLots();

  const [version, setVersion] = useState(0);
  const lotQuery = useApiQuery(
    isUnauthorizedLoggedIn ? null : [lotId],
    fetchLot,
    version,
    'Không tải được thông tin bãi đỗ.'
  );
  const lot = lotQuery.data;

  const [dialog, setDialog] = useState<'edit' | 'status' | null>(null);
  

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const reload = () => setVersion((v) => v + 1);
  const done = (text: string) => {
    setDialog(null);
    
    toast.success(text);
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

  const backLink = (
    <Link to="/manager/lots" className="text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1 mb-3">
      <ArrowLeft className="size-[18px]" aria-hidden="true" />Danh sách bãi đỗ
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
      subtitle={lot.address || '—'}
      actions={
        <>
          <LotStatusBadge status={lot.status} />
          {!lot.isActive && <ActiveBadge isActive={false} />}
          {canManage && (
            <>
              <SecondaryButton onClick={() => setDialog('edit')}>
                <Pencil className="size-[18px]" aria-hidden="true" />Sửa
              </SecondaryButton>
              <SecondaryButton onClick={() => setDialog('status')}>
                <RefreshCw className="size-[18px]" aria-hidden="true" />Đổi trạng thái
              </SecondaryButton>
            </>
          )}
        </>
      }
    >
      {backLink}
      {lotQuery.error && <Notice type="error" text={lotQuery.error} />}

      <div role="tablist" aria-label="Thông tin bãi đỗ" className="flex flex-wrap gap-1 mb-4 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] w-fit">
        {TABS.map((t) => {
          const TabIcon = t.Icon;
          return (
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
            <TabIcon className="size-[18px]" aria-hidden="true" />
            {t.label}
          </button>
          );
        })}
      </div>

      {tab === 'info' && (
        <>
          <PenaltyAreaWarningBanner penaltySlotCount={lot.penaltySlotCount} className="mb-4" />
          <LotInfoTab lot={lot} />
        </>
      )}
      {tab === 'structure' && (
        <LotStructureTab
          lotId={lot.id}
          canManage={canManage}
          penaltySlotCount={lot.penaltySlotCount}
          onChanged={reload}
        />
      )}

      {dialog === 'edit' && <LotFormModal lot={lot} onClose={() => setDialog(null)} onSubmit={handleEdit} />}
      {dialog === 'status' && <LotStatusModal lot={lot} onClose={() => setDialog(null)} onSubmit={handleStatus} />}
    </AdminLayout>
  );
};

export default LotAdminDetailPage;
