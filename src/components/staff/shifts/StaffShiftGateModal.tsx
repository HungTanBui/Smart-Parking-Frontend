import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Loader2,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  SkipForward,
  X,
} from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { evaluateClockInTiming, formatTime, formatWorkDate } from './shiftFormat';
import { PhaseBadge, PositionBadge } from './ShiftStatusBadges';

export interface StaffShiftGateModalProps {
  loading: boolean;
  error: string | null;
  currentShift: ShiftAssignment | null;
  todayShifts: ShiftAssignment[];
  onRetry: () => void;
  onStartCheckIn: (shift: ShiftAssignment) => void;
  onDemoBypass: () => void;
  onClose: () => void;
}

/**
 * Hộp thoại thông báo trạng thái check-in ca làm khi nhân viên vào trang soát vé.
 * Cho phép đóng thông báo (Esc, nút X hoặc bấm ra ngoài) trong khi giữ trang soát vé ở trạng thái vô hiệu hóa
 * để nhân viên vẫn thao tác được trên thanh điều hướng (chuyển tab / đăng xuất), hoặc bỏ qua ở chế độ Demo.
 */
export const StaffShiftGateModal: React.FC<StaffShiftGateModalProps> = ({
  loading,
  error,
  currentShift,
  todayShifts,
  onRetry,
  onStartCheckIn,
  onDemoBypass,
  onClose,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const openShift =
    currentShift?.phase === 'Open'
      ? currentShift
      : todayShifts.find((s) => s.phase === 'Open') ?? null;

  const displayShifts = (() => {
    const map = new Map<string, ShiftAssignment>();
    if (currentShift) map.set(currentShift.id, currentShift);
    for (const s of todayShifts) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values()).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  })();

  const otherShifts = displayShifts.filter((s) => s.id !== openShift?.id);

  const openEndsAtMs = openShift ? Date.parse(openShift.endsAt) : Number.NaN;
  const openTiming =
    openShift && !Number.isNaN(openEndsAtMs) && nowMs < openEndsAtMs
      ? evaluateClockInTiming(openShift.startsAt, nowMs)
      : null;

  const headerTitle = loading
    ? 'Kiểm tra ca làm hôm nay'
    : error
      ? 'Không kiểm tra được ca làm'
      : openShift
        ? 'Chưa check-in vào ca làm'
        : displayShifts.length > 0
          ? displayShifts.some((s) => s.phase === 'Upcoming')
            ? 'Chưa đến giờ check-in ca làm'
            : 'Chưa check-in vào ca làm'
          : 'Hôm nay bạn không có ca làm';

  const headerToneClass = error
    ? 'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)]'
    : openShift
      ? 'border-[var(--border-accent)] bg-[var(--primary-soft)] text-[var(--primary)]'
      : displayShifts.length > 0 || loading
        ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-res-text)]'
        : 'border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-gate-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl font-['Be_Vietnam_Pro',sans-serif] animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${headerToneClass}`}
              aria-hidden="true"
            >
              {openShift ? (
                <ScanFace className="size-5" />
              ) : error ? (
                <ShieldAlert className="size-5" />
              ) : (
                <CalendarClock className="size-5" />
              )}
            </span>
            <h2 id="shift-gate-title" className="min-w-0 text-base sm:text-lg font-bold tracking-tight text-[var(--text-main)]">
              {headerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            title="Đóng"
            className="w-9 h-9 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 py-8 text-sm text-[var(--text-muted)]">
              <Loader2 className="size-6 animate-spin text-[var(--primary)]" aria-hidden="true" />
              <span>Đang kiểm tra trạng thái ca làm hôm nay…</span>
            </div>
          ) : error ? (
            <div className="flex flex-col gap-3">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-3 text-sm text-[var(--danger-text)]"
              >
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Thử lại
                </button>
                <Link
                  to="/staff/shifts"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <ScanFace className="size-4 text-[var(--primary)]" aria-hidden="true" />
                  Check-in
                </Link>
              </div>
            </div>
          ) : openShift ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-[var(--text-main)]">
                Hôm nay bạn có ca làm đang mở bên dưới — hãy check-in để bắt đầu làm việc và mở khóa trang soát vé.
              </p>

              <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-accent)]/50 bg-[var(--bg-surface-2)]/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[var(--text-main)]">{openShift.shiftName}</span>
                    <PhaseBadge phase={openShift.phase} />
                  </div>
                  <PositionBadge position={openShift.position} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--text-main)] font-semibold">
                    <Clock3 className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                    {formatWorkDate(openShift.workDate)} · {formatTime(openShift.startsAt)} – {formatTime(openShift.endsAt)}
                  </span>
                  {openShift.lotName && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {openShift.lotName}
                    </span>
                  )}
                </div>

                {openTiming?.kind === 'late' && (
                  <p className="inline-flex items-start gap-2 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--status-res-text)]">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>Bạn đang đến trễ {openTiming.minutes} phút.</span>
                  </p>
                )}
                {openTiming?.kind === 'early' && (
                  <p className="inline-flex items-start gap-2 rounded-xl border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--status-info)]">
                    <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>Bạn đến sớm {openTiming.minutes} phút — ca đã mở chấm công.</span>
                  </p>
                )}
                {openTiming?.kind === 'onTime' && (
                  <p className="inline-flex items-start gap-2 rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-avail-text)]">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>Đúng giờ vào ca — sẵn sàng check-in.</span>
                  </p>
                )}
              </div>

              {otherShifts.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">Các ca khác hôm nay</span>
                  <ul className="flex flex-col gap-1.5">
                    {otherShifts.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[var(--text-main)]">{s.shiftName}</span>
                        <span className="tabular-nums text-[var(--text-muted)]">
                          {formatTime(s.startsAt)} – {formatTime(s.endsAt)}
                        </span>
                        <PhaseBadge phase={s.phase} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onStartCheckIn(openShift)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                >
                  <ScanFace className="size-4" aria-hidden="true" />
                  Check-in ngay
                </button>
                <Link
                  to="/staff/shifts"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  Trang ca làm
                </Link>
              </div>
            </div>
          ) : displayShifts.length > 0 ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-[var(--text-main)]">
                Hôm nay bạn có lịch ca làm bên dưới — hãy check-in khi ca mở chấm công để bắt đầu làm việc:
              </p>
              <ul className="flex flex-col gap-2">
                {displayShifts.map((s) => {
                  const opensAtIso = new Date(Date.parse(s.startsAt) - 15 * 60_000).toISOString();
                  return (
                    <li
                      key={s.id}
                      className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--text-main)]">{s.shiftName}</span>
                          <PhaseBadge phase={s.phase} />
                        </div>
                        <PositionBadge position={s.position} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span className="tabular-nums font-medium text-[var(--text-main)]">
                          {formatWorkDate(s.workDate)} · {formatTime(s.startsAt)} – {formatTime(s.endsAt)}
                        </span>
                        {s.phase === 'Upcoming' && (
                          <span className="tabular-nums text-[var(--status-res-text)] font-medium">
                            Mở chấm công từ {formatTime(opensAtIso)}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  to="/staff/shifts"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                >
                  <ScanFace className="size-4" aria-hidden="true" />
                  Check-in
                </Link>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Kiểm tra lại
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 p-4 text-sm text-[var(--text-main)] leading-relaxed">
                Hệ thống không ghi nhận ca trực nào của bạn trong hôm nay. Hãy kiểm tra lịch phân công và check-in vào ca để sử dụng trang soát vé.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/staff/shifts"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                >
                  <ScanFace className="size-4" aria-hidden="true" />
                  Check-in
                </Link>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Kiểm tra lại
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Demo bypass footer */}
        <div className="border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3.5 py-2.5">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[var(--status-res-text)]">
              <FlaskConical className="size-3" aria-hidden="true" />
              DEMO
            </span>
            <button
              type="button"
              onClick={onDemoBypass}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--status-res-text)] transition-colors hover:bg-[var(--bg-surface-2)]"
            >
              <SkipForward className="size-3.5" aria-hidden="true" />
              Bỏ qua (Demo)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StaffShiftGateModal;
