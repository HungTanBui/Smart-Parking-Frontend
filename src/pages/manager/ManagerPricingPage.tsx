import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Tag } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, Spinner } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import LotPricingPanel from '@/components/admin/LotPricingPanel';
import { ManagerEmptyLotState, ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import { formatVnd } from '@/components/manager/dashboardData';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();

/**
 * Bảng giá của chủ bãi (Manager): mặc định hiển thị trực tiếp bảng giá của bãi đang quản lý;
 * nếu tài khoản được giao nhiều bãi thì hiển thị thanh chuyển bãi gọn phía trên.
 */
export const ManagerPricingPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams, setSearchParams] = useSearchParams();
  // Tăng version sau khi đổi giá để thông tin bãi / giá hiển thị cập nhật theo
  const [version, setVersion] = useState(0);
  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, version, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Bảng giá – SPACEIN';
    return () => {
      document.title = previous;
    };
  }, []);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const lotParam = searchParams.get('lotId');
  const lotId = lots.some((l) => l.id === lotParam) ? lotParam : lots[0]?.id ?? null;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="pricing" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<Tag size={20} />}
          title="Bảng giá"
          subtitle="Xem giá đang áp dụng, tạo phiên bản giá mới hoặc hẹn giờ áp dụng."
          actions={lots.length === 1 ? <ManagerLotBadge name={lots[0].name} isActive={lots[0].isActive} /> : undefined}
        />

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lots.length === 0 ? (
          <ManagerEmptyLotState />
        ) : (
          <div className="flex flex-col gap-4">
            {lots.length > 1 && (
              <Card className="p-2">
                <ul aria-label="Chọn bãi" className="flex flex-wrap gap-1.5">
                  {lots.map((lot) => {
                    const selected = lot.id === lotId;
                    return (
                      <li key={lot.id}>
                        <button
                          type="button"
                          aria-current={selected ? 'true' : undefined}
                          onClick={() => setSearchParams({ lotId: lot.id }, { replace: true })}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                              : 'bg-[var(--bg-surface-2)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)]'
                          }`}
                        >
                          <span className="truncate">{lot.name}</span>
                          {!lot.isActive && <span className="text-[10px] opacity-80">(Ngừng hoạt động)</span>}
                          {typeof lot.hourlyPrice === 'number' && (
                            <span className={`text-[11px] font-bold tabular-nums ${selected ? 'opacity-90' : 'text-[var(--text-muted)]'}`}>
                              {formatVnd(lot.hourlyPrice)}/giờ
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            {lotId && <LotPricingPanel key={lotId} lotId={lotId} standalone onPricingChanged={() => setVersion((v) => v + 1)} />}
          </div>
        )}
      </main>
    </div>
  );
};

export default ManagerPricingPage;
