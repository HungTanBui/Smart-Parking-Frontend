import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import StaffPayrollSection from '@/components/staff/payroll/StaffPayrollSection';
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

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
      <LotDetailHeader activeTab="requests" />
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center" aria-hidden="true">
            <FileText size={20} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-main)]">Đơn từ &amp; Lương</h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">Phiếu lương, đơn làm thêm giờ, nghỉ phép và đổi ca của bạn.</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-[var(--status-occ)]/30 bg-[var(--status-occ)]/10 px-3 py-2 text-xs text-[var(--status-occ)]">
            {error} Vẫn xem được phiếu lương và đơn đã gửi; muốn chọn ca để xin làm thêm hoặc đổi ca thì tải lại trang.
          </p>
        )}
        <StaffPayrollSection shifts={shifts} />
      </main>
    </div>
  );
};

export default StaffRequestsPage;
