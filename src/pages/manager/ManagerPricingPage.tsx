import React, { useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, Spinner } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import LotPricingPanel from '@/components/admin/LotPricingPanel';
import { formatVnd } from '@/components/manager/dashboardData';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();

/**
 * Bảng giá của chủ bãi (Manager), tách riêng khỏi quản lý bãi / sơ đồ: chọn bãi bên trái,
 * bên phải là giá đang áp dụng, đổi giá (phiên bản mới / hẹn giờ) và lịch sử phiên bản.
 */
export const ManagerPricingPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams, setSearchParams] = useSearchParams();
  // Tăng version sau khi đổi giá để giá/giờ ở danh sách bên trái cập nhật theo
  const [version, setVersion] = useState(0);
  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, version, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const lotParam = searchParams.get('lotId');
  const lotId = lots.some((l) => l.id === lotParam) ? lotParam : lots[0]?.id ?? null;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col">
      <AdminHeader activeTab="pricing" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 flex flex-col gap-4">
        <h1 className="text-xl font-bold">Bảng giá</h1>

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lots.length === 0 ? (
          <Card className="p-10 text-center text-sm text-[var(--text-muted)]">
            Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">
            <Card className="overflow-hidden">
              <ul aria-label="Chọn bãi">
                {lots.map((lot) => {
                  const selected = lot.id === lotId;
                  return (
                    <li key={lot.id} className="border-b border-[var(--border-main)] last:border-0">
                      <button
                        type="button"
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => setSearchParams({ lotId: lot.id }, { replace: true })}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          selected ? 'bg-[var(--primary-soft)]' : 'hover:bg-[var(--bg-surface-2)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className={`block text-sm font-semibold truncate ${selected ? 'text-[var(--primary)]' : ''}`}>{lot.name}</span>
                          <span className="block text-xs text-[var(--text-muted)] font-mono truncate">
                            {lot.code}
                            {lot.isActive ? '' : ' · ngừng hoạt động'}
                          </span>
                        </span>
                        {typeof lot.hourlyPrice === 'number' && (
                          <span className="text-xs font-semibold tabular-nums shrink-0">{formatVnd(lot.hourlyPrice)}/giờ</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>

            {lotId && <LotPricingPanel key={lotId} lotId={lotId} onPricingChanged={() => setVersion((v) => v + 1)} />}
          </div>
        )}
      </main>
    </div>
  );
};

export default ManagerPricingPage;
