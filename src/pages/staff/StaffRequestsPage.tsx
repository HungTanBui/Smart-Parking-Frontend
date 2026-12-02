import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { Notice } from '@/components/admin/AdminUi';
import { ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import StaffPayrollSection from '@/components/staff/payroll/StaffPayrollSection';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { attendanceHistoryRange, describeShiftError, vnWeekRange } from '@/components/staff/shifts/shiftFormat';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

const pageTitle = 'Đơn từ & Lương – SPACEIN';

/**
 * Trang "Đơn từ & Lương" của nhân viên, tách khỏi trang Ca làm cho gọn: phiếu lương, đơn làm thêm giờ, đơn nghỉ phép
 * và đổi ca. Tải ca của tuần này và lịch sử chấm công gần đây để chọn ca khi xin làm thêm hoặc đổi ca.
 */
const StaffRequestsPage: React.FC = () => {
  const [shifts, setShifts] = useState<ShiftAssignment[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const week = vnWeekRange();
    const range = attendanceHistoryRange();
    Promise.all([ShiftService.getMyShifts(week.from, week.to), ShiftService.getMyAttendance(range.from, range.to)])
      .then(([thisWeek, history]) => {
        if (active) setShifts([...thisWeek, ...history.filter((h) => !thisWeek.some((w) => w.id === h.id))]);
      })
      .catch((loadError: unknown) => {
        if (active) setError(describeShiftError(loadError, 'Không tải được ca làm của bạn.').message);
      });
    return () => {
      active = false;
    };
  }, []);

  const { assignedLots } = useUserStore();
  const { activeLotId } = useParkingLotStore();
  const currentLot = assignedLots?.find((l) => l.id === activeLotId || l.code === activeLotId) || assignedLots?.[0];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
      <LotDetailHeader activeTab="requests" />
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<FileText size={20} />}
          title="Đơn từ & Lương"
          subtitle="Phiếu lương, đơn làm thêm giờ, nghỉ phép và đổi ca của bạn."
          actions={currentLot && <ManagerLotBadge name={currentLot.name} />}
        />
        {error && (
          <Notice
            type="error"
            text={`${error} Vẫn xem được phiếu lương và đơn đã gửi; muốn chọn ca để xin làm thêm hoặc đổi ca thì tải lại trang.`}
          />
        )}
        <StaffPayrollSection shifts={shifts} />
      </main>
    </div>
  );
};

export default StaffRequestsPage;
