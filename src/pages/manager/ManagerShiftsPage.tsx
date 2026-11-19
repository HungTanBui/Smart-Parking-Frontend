import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  CalendarClock,
  CalendarOff,
  ClipboardCheck,
  Clock4,
  FileBarChart2,
  FileText,
  Inbox,
  MapPinned,
  ScanFace,
  Timer,
  Wallet,
} from 'lucide-react';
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
import { SubTabs, type SubTabOption } from '@/components/manager/shifts/SubTabs';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { PayrollService } from '@/services/api/payroll.service';
import { ShiftService } from '@/services/api/shift.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();

type ShiftTab = 'setup' | 'schedule' | 'attendance' | 'approvals' | 'payroll';
type SetupView = 'shifts' | 'positions';
type AttendanceView = 'records' | 'summary';
type ApprovalView = 'corrections' | 'face' | 'overtime' | 'leave' | 'swaps';

const TABS: { id: ShiftTab; label: string; icon: React.ReactNode }[] = [
  { id: 'setup', label: 'Thiết lập ca', icon: <Timer size={15} /> },
  { id: 'schedule', label: 'Lịch phân công', icon: <CalendarClock size={15} /> },
  { id: 'attendance', label: 'Chấm công', icon: <ClipboardCheck size={15} /> },
  { id: 'approvals', label: 'Cần duyệt', icon: <Inbox size={15} /> },
  { id: 'payroll', label: 'Lương', icon: <Wallet size={15} /> },
];

const VIEWS: Record<ShiftTab, string[]> = {
  setup: ['shifts', 'positions'],
  schedule: [],
  attendance: ['records', 'summary'],
  approvals: ['corrections', 'face', 'overtime', 'leave', 'swaps'],
  payroll: [],
};

/** Link cũ (?tab=…) của 8 tab trước khi gộp, để đường dẫn đã lưu vẫn mở đúng chỗ. */
const LEGACY_TABS: Record<string, { tab: ShiftTab; view?: string }> = {
  shifts: { tab: 'setup', view: 'shifts' },
  positions: { tab: 'setup', view: 'positions' },
  summary: { tab: 'attendance', view: 'summary' },
  face: { tab: 'approvals', view: 'face' },
  requests: { tab: 'approvals', view: 'overtime' },
};

const TAB_IDS = new Set<string>(TABS.map((t) => t.id));

const APPROVAL_VIEWS: SubTabOption<ApprovalView>[] = [
  { id: 'corrections', label: 'Giải trình', icon: <FileText size={14} aria-hidden="true" /> },
  { id: 'face', label: 'Khuôn mặt', icon: <ScanFace size={14} aria-hidden="true" /> },
  { id: 'overtime', label: 'Làm thêm giờ', icon: <Clock4 size={14} aria-hidden="true" /> },
  { id: 'leave', label: 'Nghỉ phép', icon: <CalendarOff size={14} aria-hidden="true" /> },
  { id: 'swaps', label: 'Đổi ca', icon: <ArrowLeftRight size={14} aria-hidden="true" /> },
];

/** Số việc đang chờ quản lý xử lý, theo loại (lỗi tải thì coi như 0: con số chỉ để nhắc). */
interface PendingCounts {
  corrections: number;
  face: number;
  overtime: number;
  leave: number;
  swaps: number;
}

const fetchPending = async (lotId: string): Promise<PendingCounts> => {
  const count = (load: Promise<number>) => load.catch(() => 0);
  const [corrections, face, overtime, leave, swaps] = await Promise.all([
    count(ShiftService.getCorrections(lotId, 'Pending', 1, 1).then((r) => r.totalCount)),
    count(ShiftService.getFaceEnrollments(lotId, 'PendingApproval', 1, 1).then((r) => r.totalCount)),
    count(PayrollService.getLotOvertime(lotId, 'Pending').then((r) => r.length)),
    count(PayrollService.getLotLeave(lotId, 'Pending').then((r) => r.length)),
    count(PayrollService.getLotSwaps(lotId, 'Accepted').then((r) => r.length)),
  ]);
  return { corrections, face, overtime, leave, swaps };
};

/**
 * Ca & chấm công của chủ bãi: chọn bãi, rồi 5 tab – thiết lập ca (ca làm / vị trí), lịch phân công tuần, chấm công
 * (bảng chấm công / tổng hợp và chốt kỳ), cần duyệt (giải trình / khuôn mặt / làm thêm giờ / nghỉ phép / đổi ca, kèm
 * số việc đang chờ) và lương.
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
  const pendingLotParam = searchParams.get('lotId');
  const pendingLotId = lots.some((l) => l.id === pendingLotParam) ? pendingLotParam : (lots[0]?.id ?? null);
  const pendingQuery = useApiQuery(pendingLotId ? [pendingLotId] : null, fetchPending, version, 'Không tải được số việc chờ duyệt.');
  const pending = pendingQuery.data;
  const pendingTotal = pending ? pending.corrections + pending.face + pending.overtime + pending.leave + pending.swaps : 0;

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
  const rawTab = searchParams.get('tab') ?? '';
  const legacy = LEGACY_TABS[rawTab];
  const tab: ShiftTab = legacy?.tab ?? (TAB_IDS.has(rawTab) ? (rawTab as ShiftTab) : 'setup');
  const rawView = legacy?.view ?? searchParams.get('view') ?? '';
  const view = VIEWS[tab].includes(rawView) ? rawView : (VIEWS[tab][0] ?? '');

  const go = (next: { lotId?: string | null; tab: ShiftTab; view?: string }) => {
    setNotice(null);
    const params: Record<string, string> = { tab: next.tab };
    const lot = next.lotId === undefined ? lotId : next.lotId;
    if (lot) params.lotId = lot;
    if (next.view) params.view = next.view;
    setSearchParams(params, { replace: true });
  };
  const selectLot = (id: string) => go({ lotId: id, tab, view });
  const selectTab = (next: ShiftTab) => go({ tab: next });
  const selectView = (next: string) => go({ tab, view: next });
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
            <div
              className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center"
              aria-hidden="true"
            >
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
                        active ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {t.icon}
                      {t.label}
                      {t.id === 'approvals' && pendingTotal > 0 && (
                        <span
                          className="min-w-[18px] rounded-full bg-[var(--primary)] px-1.5 text-[10px] leading-[18px] text-white"
                          aria-label={`${pendingTotal} đang chờ`}
                        >
                          {pendingTotal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div id={`shifts-panel-${tab}`} role="tabpanel" aria-labelledby={`shifts-tab-${tab}`} key={`${lotId}-${tab}`} className="flex flex-col gap-4">
                {tab === 'setup' && (
                  <>
                    <SubTabs<SetupView>
                      label="Phần của Thiết lập ca"
                      value={view as SetupView}
                      onChange={selectView}
                      options={[
                        { id: 'shifts', label: 'Ca làm', icon: <Timer size={14} aria-hidden="true" /> },
                        { id: 'positions', label: 'Vị trí', icon: <MapPinned size={14} aria-hidden="true" /> },
                      ]}
                    />
                    {view === 'shifts' && <ShiftListTab lotId={lotId} version={version} onChanged={changed} />}
                    {view === 'positions' && <PositionsTab lotId={lotId} version={version} onChanged={changed} />}
                  </>
                )}
                {tab === 'schedule' && <ScheduleTab lotId={lotId} version={version} onChanged={changed} />}
                {tab === 'attendance' && (
                  <>
                    <SubTabs<AttendanceView>
                      label="Phần của Chấm công"
                      value={view as AttendanceView}
                      onChange={selectView}
                      options={[
                        { id: 'records', label: 'Bảng chấm công', icon: <ClipboardCheck size={14} aria-hidden="true" /> },
                        { id: 'summary', label: 'Tổng hợp & chốt kỳ', icon: <FileBarChart2 size={14} aria-hidden="true" /> },
                      ]}
                    />
                    {view === 'records' && <AttendanceTab lotId={lotId} version={version} onChanged={changed} />}
                    {view === 'summary' && <CorrectionsSummaryTab lotId={lotId} version={version} onChanged={changed} part="summary" />}
                  </>
                )}
                {tab === 'approvals' && (
                  <>
                    <SubTabs<ApprovalView>
                      label="Loại việc cần duyệt"
                      value={view as ApprovalView}
                      onChange={selectView}
                      options={APPROVAL_VIEWS.map((o) => ({ ...o, count: pending?.[o.id] }))}
                    />
                    {view === 'corrections' && <CorrectionsSummaryTab lotId={lotId} version={version} onChanged={changed} part="corrections" />}
                    {view === 'face' && <FaceEnrollmentTab lotId={lotId} version={version} onChanged={changed} />}
                    {(view === 'overtime' || view === 'leave' || view === 'swaps') && (
                      <RequestsTab lotId={lotId} version={version} onChanged={changed} only={view} />
                    )}
                  </>
                )}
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
