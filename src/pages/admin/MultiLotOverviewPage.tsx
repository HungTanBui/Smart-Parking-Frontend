import React from 'react';
import { Link } from 'react-router-dom';
import { formatPercent, type LotListQuery } from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { AdminLayout, Card, LotStatusBadge, Notice, Spinner } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';

// Tổng quan các bãi đang hoạt động (tối đa 50 bãi — giới hạn pageSize của API)
const OVERVIEW_QUERY: LotListQuery = { page: 1, pageSize: 50 };
const fetchOverview = () => parkingLotAdminService.getLots(OVERVIEW_QUERY);

const SummaryCard: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <Card className="p-4">
    <div className="text-xs text-[var(--text-muted)]">{label}</div>
    <div className="text-2xl font-bold mt-1">{value}</div>
  </Card>
);

// Dashboard tổng xem chỉ số tất cả bãi đỗ
export const MultiLotOverviewPage: React.FC = () => {
  const overview = useApiQuery([], fetchOverview, 0, 'Không tải được danh sách bãi đỗ.');
  const lots = overview.data?.items ?? [];

  const totalSlots = lots.reduce((sum, l) => sum + l.slots.total, 0);
  const availableSlots = lots.reduce((sum, l) => sum + l.slots.available, 0);
  const openLots = lots.filter((l) => l.status === 'Open').length;

  return (
    <AdminLayout
      title="Tổng quan bãi đỗ"
      subtitle="Tình trạng chỗ đỗ của các bãi đang hoạt động."
      actions={
        <Link
          to="/admin/lots"
          className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm inline-flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[18px]">list</span>Quản lý bãi đỗ
        </Link>
      }
    >
      {overview.error && <Notice type="error" text={overview.error} />}
      {overview.loading && !overview.data && <Spinner />}

      {overview.data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <SummaryCard label="Bãi đang hoạt động" value={overview.data.totalCount} />
            <SummaryCard label="Đang mở cửa" value={openLots} />
            <SummaryCard label="Tổng chỗ" value={totalSlots.toLocaleString('vi-VN')} />
            <SummaryCard label="Chỗ trống" value={availableSlots.toLocaleString('vi-VN')} />
          </div>

          {lots.length === 0 && <Card className="p-8 text-center text-sm text-[var(--text-muted)]">Chưa có bãi đỗ nào đang hoạt động.</Card>}

          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Các bãi đỗ">
            {lots.map((lot) => (
              <li key={lot.id}>
                <Link to={`/admin/lots/${lot.id}`} className="block h-full" data-testid={`overview-${lot.code}`}>
                  <Card className="p-5 h-full flex flex-col gap-3 hover:border-[var(--primary)] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold">{lot.name}</h3>
                        <p className="text-xs text-[var(--text-muted)] line-clamp-1">{lot.address}</p>
                      </div>
                      <LotStatusBadge status={lot.status} />
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="text-xs text-[var(--text-muted)]">Chỗ trống</div>
                        <div className="text-xl font-bold">
                          {lot.slots.available}
                          <span className="text-sm font-semibold text-[var(--text-muted)]"> / {lot.slots.total}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-[var(--text-muted)]">Lấp đầy</div>
                        <div className="text-xl font-bold">{formatPercent(lot.slots.occupancyRate)}</div>
                      </div>
                    </div>
                    <div
                      className="h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden"
                      role="progressbar"
                      aria-label={`Tỷ lệ lấp đầy ${lot.name}`}
                      aria-valuenow={lot.slots.occupancyRate}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full ${lot.slots.occupancyRate >= 90 ? 'bg-red-500' : lot.slots.occupancyRate >= 70 ? 'bg-amber-500' : 'bg-[var(--primary)]'}`}
                        style={{ width: `${Math.min(100, lot.slots.occupancyRate)}%` }}
                      />
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AdminLayout>
  );
};

export default MultiLotOverviewPage;
