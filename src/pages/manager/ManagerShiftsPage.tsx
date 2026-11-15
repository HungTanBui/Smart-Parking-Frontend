import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Building2, CalendarClock, ClipboardCheck, FileBarChart2, Inbox, MapPinned, ScanFace, Timer, Wallet } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Notice, Spinner } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import AttendanceTab from '@/components/manager/shifts/AttendanceTab';
import CorrectionsSummaryTab from '@/components/manager/shifts/CorrectionsSummaryTab';
import FaceEnrollmentTab from '@/components/manager/shifts/FaceEnrollmentTab';
import PayrollTab from '@/components/manager/payroll/PayrollTab';
import RequestsTab from '@/components/manager/payroll/RequestsTab';
import PositionsTab from '@/components/manager/shifts/PositionsTab';
import ScheduleTab from '@/components/manager/shifts/ScheduleTab';
import ShiftListTab from '@/components/manager/shifts/ShiftListTab';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();

type ShiftTab = 'shifts' | 'positions' | 'schedule' | 'attendance' | 'summary' | 'face' | 'requests' | 'payroll';

const TABS: { id: ShiftTab; label: string; icon: React.ReactNode }[] = [
  { id: 'shifts', label: 'Ca làm', icon: <Timer size={15} /> },
  { id: 'positions', label: 'Vị trí', icon: <MapPinned size={15} /> },
  { id: 'schedule', label: 'Lịch phân công', icon: <CalendarClock size={15} /> },
  { id: 'attendance', label: 'Chấm công', icon: <ClipboardCheck size={15} /> },
  { id: 'summary', label: 'Giải trình & Tổng hợp', icon: <FileBarChart2 size={15} /> },
  { id: 'face', label: 'Duyệt khuôn mặt', icon: <ScanFace size={15} /> },
  { id: 'requests', label: 'Đơn từ', icon: <Inbox size={15} /> },
  { id: 'payroll', label: 'Lương', icon: <Wallet size={15} /> },
];

const TAB_IDS = new Set<string>(TABS.map((t) => t.id));

/**
 * Ca & chấm công của chủ bãi: chọn bãi, rồi 8 tab – ca làm, vị trí, lịch phân công tuần, bảng chấm công,
 * giải trình & tổng hợp công, duyệt đăng ký khuôn mặt, đơn từ (làm thêm, nghỉ, đổi ca) và lương.
 */
export const ManagerShiftsPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams, setSearchParams] = useSearchParams();
  const [notice, setNotice] = useState<string | null>(null);
  // Bump to reload every tab after a successful action
  const [version, setVersion] = useState(0);

  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, version, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Ca & chấm công – SPACEIN';
    return () => {
      document.title = previous;
    };
  }, []);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const lotParam = searchParams.get('lotId');
  const lotId = lots.some((l) => l.id === lotParam) ? (lotParam as string) : (lots[0]?.id ?? null);
  const rawTab = searchParams.get('tab');
  const tab: ShiftTab = rawTab && TAB_IDS.has(rawTab) ? (rawTab as ShiftTab) : 'shifts';

  const selectLot = (id: string) => {
    setNotice(null);
    setSearchParams({ lotId: id, tab }, { replace: true });
  };
  const selectTab = (next: ShiftTab) => {
    setNotice(null);
    setSearchParams(lotId ? { lotId, tab: next } : { tab: next }, { replace: true });
  };
  const changed = (message: string) => {
    setNotice(message);
    setVersion((v) => v + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
      <AdminHeader activeTab="shifts" />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center" aria-hidden="true">
              <CalendarClock size={20} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Ca &amp; chấm công</h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">Quản lý ca làm, lịch phân công và chấm công của nhân viên tại bãi.</p>
            </div>
          </div>
          {lots.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="shift-lot" className="sr-only">
                Chọn bãi
              </label>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)]">
                <Building2 size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
                <select
                  id="shift-lot"
                  value={lotId ?? ''}
                  onChange={(e) => selectLot(e.target.value)}
                  className="bg-transparent text-xs font-semibold ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none cursor-pointer"
                >
                  {lots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                      {l.isActive ? '' : ' (ngừng hoạt động)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner text="Đang tải danh sách bãi..." />
        ) : lots.length === 0 ? (
          <div className="p-16 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-sm text-[var(--text-muted)]">
            Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
          </div>
        ) : (
          lotId && (
            <>
              <div className="flex gap-1 overflow-x-auto pb-1 border-b border-[var(--border-main)]" role="tablist" aria-label="Ca và chấm công">
                {TABS.map((t) => {
                  const active = t.id === tab;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      id={`shifts-tab-${t.id}`}
                      aria-selected={active}
                      aria-controls={`shifts-panel-${t.id}`}
                      onClick={() => selectTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--primary)] text-[var(--primary)]'
                          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {t.icon}
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div
                id={`shifts-panel-${tab}`}
                role="tabpanel"
                aria-labelledby={`shifts-tab-${tab}`}
                key={`${lotId}-${tab}`}
                className="flex flex-col gap-4"
              >
                {tab === 'shifts' && <ShiftListTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'positions' && <PositionsTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'schedule' && <ScheduleTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'attendance' && <AttendanceTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'summary' && <CorrectionsSummaryTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'face' && <FaceEnrollmentTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'requests' && <RequestsTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'payroll' && <PayrollTab lotId={lotId} version={version} onChanged={changed} />}
              </div>
            </>
          )
        )}
      </main>
    </div>
  );
};

export default ManagerShiftsPage;
