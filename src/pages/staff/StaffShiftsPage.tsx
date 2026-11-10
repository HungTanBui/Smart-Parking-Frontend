import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { ShiftService } from '@/services/api/shift.service';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import CurrentShiftCard, { type ClockAction } from '@/components/staff/shifts/CurrentShiftCard';
import ClockDialog from '@/components/staff/shifts/ClockDialog';
import WeekShiftList from '@/components/staff/shifts/WeekShiftList';
import AttendanceHistory from '@/components/staff/shifts/AttendanceHistory';
import CorrectionDialog from '@/components/staff/shifts/CorrectionDialog';
import FaceEnrollmentSection from '@/components/staff/shifts/FaceEnrollmentSection';
import {
  attendanceHistoryRange,
  describeShiftError,
  formatDateTime,
  formatTime,
  pendingReviewReasons,
  vnWeekRange,
} from '@/components/staff/shifts/shiftFormat';

interface ClockResult {
  action: ClockAction;
  message: string;
  /** Danh sách lý do phải chờ quản lý duyệt (rỗng = tự duyệt). */
  reasons: string[];
}

const pageTitle = 'Ca làm – SPACEIN';

const StaffShiftsPage: React.FC = () => {
  const [current, setCurrent] = useState<ShiftAssignment | null>(null);
  const [weekShifts, setWeekShifts] = useState<ShiftAssignment[]>([]);
  const [history, setHistory] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [clocking, setClocking] = useState<ClockAction | null>(null);
  const [clockResult, setClockResult] = useState<ClockResult | null>(null);
  const [correcting, setCorrecting] = useState<ShiftAssignment | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      document.title = previous;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const week = vnWeekRange();
    try {
      const [currentShift, shifts] = await Promise.all([
        ShiftService.getCurrentShift(),
        ShiftService.getMyShifts(week.from, week.to),
      ]);
      setCurrent(currentShift);
      setWeekShifts(shifts);
    } catch (loadError) {
      setError(describeShiftError(loadError, 'Không tải được ca làm của bạn.').message);
      setCurrent(null);
      setWeekShifts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    const range = attendanceHistoryRange();
    try {
      setHistory(await ShiftService.getMyAttendance(range.from, range.to));
    } catch (loadError) {
      setHistoryError(describeShiftError(loadError, 'Không tải được lịch sử chấm công.').message);
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadHistory();
  }, [load, loadHistory, refreshKey]);

  const nextShift =
    weekShifts
      .filter((shift) => shift.phase === 'Upcoming' || shift.phase === 'Open')
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] ?? null;

  const handleClockDone = (action: ClockAction, result: ShiftAssignment) => {
    const reasons = pendingReviewReasons(result, action);
    const actionLabel = action === 'clockIn' ? 'vào ca' : 'kết thúc ca';
    const time =
      action === 'clockIn' ? result.attendance?.clockInAt : result.attendance?.clockOutAt;
    const base = `Đã ${actionLabel} lúc ${formatTime(time)}.`;
    const message =
      result.attendance?.reviewStatus === 'PendingReview'
        ? `${base} Chờ quản lý duyệt${reasons.length > 0 ? ` (${reasons.join('; ')})` : ''}.`
        : `${base} Chấm công đã được tự duyệt.`;
    // Kết thúc ca xong thì thẻ "Ca hiện tại" trống cho tới khi tải lại.
    setCurrent(action === 'clockIn' ? result : null);
    setClockResult({ action, message, reasons });
    setClocking(null);
    setRefreshKey((key) => key + 1);
  };

  const handleCorrectionSubmitted = (message: string) => {
    setCorrecting(null);
    setNotice(message);
    setRefreshKey((key) => key + 1);
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      {/* Header dùng chung; không tab nào của staff ứng với /staff/shifts nên không đánh dấu tab. */}
      <LotDetailHeader activeTab="shifts" />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 py-4 pb-24 sm:px-6 sm:py-5 md:pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="size-5 text-[var(--primary)]" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-main)] sm:text-xl">
                Ca làm của tôi
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Chấm công bằng khuôn mặt; giờ hiển thị theo giờ Việt Nam.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading || historyLoading}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-2)] disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading || historyLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--status-occ)]"
          >
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {notice && (
          <p role="status" className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-main)]">
            {notice}
          </p>
        )}

        {clockResult && (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3 text-sm"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
              <CheckCircle2 className="size-4 text-[var(--status-avail)]" aria-hidden="true" />
              {clockResult.message}
            </span>
            {clockResult.reasons.length > 0 && (
              <span className="text-xs text-[var(--status-res)]">
                Lý do chờ duyệt: {clockResult.reasons.join('; ')}.
              </span>
            )}
            {current?.attendance?.reviewStatus === 'PendingReview' && (
              <span className="text-xs text-[var(--text-muted)]">
                Quản lý bãi sẽ duyệt trong mục Chấm công của bãi.
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
        <CurrentShiftCard
          shift={current}
          nextShift={nextShift}
          busy={loading || clocking !== null}
          notice={
            !current && nextShift
              ? `${nextShift.shiftName} mở chấm công từ ${formatTime(
                  new Date(Date.parse(nextShift.startsAt) - 15 * 60_000).toISOString()
                )}.`
              : null
          }
          onClock={(action) => {
            if (!current) return;
            setClockResult(null);
            setNotice(null);
            setClocking(action);
          }}
        />

        <WeekShiftList shifts={weekShifts} loading={loading} />
        </div>
        {/* Cột phải: khuôn mặt + lịch sử chấm công (tự phân trang vừa chiều cao còn lại). */}
        <div className="flex flex-col gap-4">
        <FaceEnrollmentSection />
        <AttendanceHistory
          items={history}
          loading={historyLoading}
          error={historyError}
          onCorrection={setCorrecting}
        />
        </div>
        </div>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          Dữ liệu khuôn mặt chỉ dùng để chấm công, không lưu ảnh của bạn trong trình duyệt.
          {current?.attendance?.clockInAt
            ? ` Lần vào ca gần nhất: ${formatDateTime(current.attendance.clockInAt)}.`
            : ''}
        </p>
      </main>

      {clocking && current && (
        <ClockDialog
          assignment={current}
          action={clocking}
          onClose={() => setClocking(null)}
          onDone={(result) => handleClockDone(clocking, result)}
        />
      )}

      {correcting && (
        <CorrectionDialog
          assignment={correcting}
          onClose={() => setCorrecting(null)}
          onSubmitted={handleCorrectionSubmitted}
        />
      )}
    </div>
  );
};

export default StaffShiftsPage;
