import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotOverviewPage from '@/pages/customer/LotOverviewPage';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

export const StaffLotMapPage: React.FC = () => {
  const { role, assignedLots, fetchAssignedLots } = useUserStore();
  const { activeLotId } = useParkingLotStore();
  const [searchParams] = useSearchParams();

  const isStaff = role === 'staff';

  useEffect(() => {
    if (isStaff) {
      fetchAssignedLots();
    }
  }, [isStaff, fetchAssignedLots]);

  const queryLotId = searchParams.get('lotId');
  // Nhân viên chỉ được xem sơ đồ của bãi xe mà mình được phân công
  const assignedLot = assignedLots?.find((l) => l.id === queryLotId || l.code === queryLotId)
    || assignedLots?.find((l) => l.id === activeLotId || l.code === activeLotId)
    || assignedLots?.[0];

  const effectiveLotId = assignedLot?.id || assignedLot?.code;
  const isStaffWithoutLot = isStaff && (!assignedLots || assignedLots.length === 0 || !effectiveLotId);

  if (isStaffWithoutLot) {
    return (
      <div className="min-h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
        <LotDetailHeader activeTab="map" />
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col items-center justify-center">
          <div className="w-full max-w-2xl flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-[var(--bg-surface)] border border-dashed border-[var(--border-main)] rounded-2xl my-6 shadow-xs animate-in fade-in duration-200">
            <div className="w-16 h-16 rounded-2xl bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] flex items-center justify-center text-[var(--status-res-text)] mb-4 shadow-xs">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-main)] mb-2">Chưa Được Phân Công Bãi Trực</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào trong hệ thống. Vui lòng liên hệ Quản trị viên (Admin) hoặc Trưởng ca để được phân công trước khi theo dõi mô hình 2D/3D của bãi đỗ xe.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return <LotOverviewPage isStaffView={true} staffLotId={effectiveLotId} />;
};

export default StaffLotMapPage;
