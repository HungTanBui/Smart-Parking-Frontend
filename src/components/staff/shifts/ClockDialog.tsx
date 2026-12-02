import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  ScanFace,
  X,
} from 'lucide-react';
import GuidedFaceCapture from '@/components/staff/GuidedFaceCapture';
import { ShiftService } from '@/services/api/shift.service';
import type { FaceChallenge, ShiftAssignment } from '@/domain/entities/shift.entity';
import { isGeofenceEnabled, requestLocation, type LocationResult } from './geolocation';
import type { ClockAction } from './CurrentShiftCard';
import {
  describeShiftError,
  evaluateClockInTiming,
  evaluateClockOutTiming,
  formatTime,
  formatWorkDate,
  isTerminalShiftError,
  type ShiftError,
} from './shiftFormat';

type Stage = 'confirm' | 'preparing' | 'capture' | 'sending' | 'error';

export interface ClockDialogProps {
  assignment: ShiftAssignment;
  action: ClockAction;
  onClose: () => void;
  /** Kết quả chấm công (assignment sau khi server cập nhật) để trang hiển thị. */
  onDone: (result: ShiftAssignment) => void;
}

/**
 * Luồng chấm công 2 bước:
 * 1. Hiển thị giờ ca đã sắp xếp + trạng thái sớm/đúng giờ/trễ theo thời điểm hiện tại để nhân viên bấm Xác nhận.
 * 2. Hỏi vị trí (nếu bật geofence) → lấy thử thách quay đầu → xác thực khuôn mặt → bắt đầu / kết thúc ca.
 */
export const ClockDialog: React.FC<ClockDialogProps> = ({ assignment, action, onClose, onDone }) => {
  const [stage, setStage] = useState<Stage>('confirm');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [location, setLocation] = useState<LocationResult>({});
  const [challenge, setChallenge] = useState<FaceChallenge | null>(null);
  const [errorState, setErrorState] = useState<ShiftError | null>(null);
  const [captureKey, setCaptureKey] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const runIdRef = useRef(0);

  const title = action === 'clockIn' ? 'Vào ca' : 'Kết thúc ca';
  const geofence = isGeofenceEnabled();

  const prepare = async (): Promise<void> => {
    const runId = ++runIdRef.current;
    setStage('preparing');
    setErrorState(null);
    try {
      const position = geofence ? await requestLocation() : {};
      const nextChallenge = await ShiftService.getFaceChallenge();
      if (runIdRef.current !== runId) return;
      setLocation(position);
      setChallenge(nextChallenge);
      setStage('capture');
    } catch (error) {
      if (runIdRef.current !== runId) return;
      setErrorState(describeShiftError(error, 'Không lấy được thử thách khuôn mặt.'));
      setStage('error');
    }
  };

  useEffect(() => {
    closeRef.current?.focus();
    return () => {
      runIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (stage !== 'confirm') return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && stage !== 'sending') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, stage]);

  const submit = async (images: string[]): Promise<void> => {
    if (!challenge) return;
    setStage('sending');
    setErrorState(null);
    const body = {
      latitude: location.latitude,
      longitude: location.longitude,
      faceImages: images,
      challenge,
    };
    try {
      const result =
        action === 'clockIn'
          ? await ShiftService.clockIn(assignment.id, body)
          : await ShiftService.clockOut(assignment.id, body);
      if (!result) throw new Error('Máy chủ không trả về kết quả chấm công.');
      onDone(result);
    } catch (error) {
      setErrorState(describeShiftError(error, 'Không chấm công được.'));
      setStage('error');
    }
  };

  const handleCancel = () => {
    if (stage === 'sending') return;
    onClose();
  };

  const nowIso = new Date(nowMs).toISOString();
  const inTiming = action === 'clockIn' ? evaluateClockInTiming(assignment.startsAt, nowMs) : null;
  const outTiming = action === 'clockOut' ? evaluateClockOutTiming(assignment.endsAt, nowMs) : null;
  const stepTwoActive = stage === 'preparing' || stage === 'capture' || stage === 'sending';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={handleCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clock-dialog-title"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-main)] px-5 py-4">
          <div>
            <h2 id="clock-dialog-title" className="text-base font-bold">
              {title}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {assignment.shiftName} · {assignment.lotName ?? 'Bãi trực'}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={handleCancel}
            disabled={stage === 'sending'}
            aria-label="Đóng"
            className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-main)] disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold ${
                stage === 'confirm'
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-avail-text)]'
              }`}
            >
              {stage !== 'confirm' ? (
                <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>1. Xác nhận giờ ca</span>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold ${
                stepTwoActive
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
              }`}
            >
              <ScanFace className="size-3.5 shrink-0" aria-hidden="true" />
              <span>2. Xác thực khuôn mặt</span>
            </div>
          </div>

          {stage === 'confirm' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Giờ ca đã sắp xếp</span>
                  <p className="text-2xl font-bold tabular-nums tracking-tight text-[var(--text-main)]">
                    {formatTime(assignment.startsAt)} – {formatTime(assignment.endsAt)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatWorkDate(assignment.workDate)} · {assignment.position}
                  </p>
                </div>

                <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
                  {action === 'clockOut' && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-muted)]">Giờ vào ca</span>
                      <span className="font-semibold tabular-nums text-[var(--text-main)]">
                        {formatTime(assignment.attendance?.clockInAt)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)]">Thời gian hiện tại</span>
                    <span className="text-sm font-bold tabular-nums text-[var(--text-main)]">
                      {formatTime(nowIso)}
                    </span>
                  </div>

                  {inTiming && inTiming.kind === 'onTime' && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-avail-text)]">
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                      Đúng giờ vào ca
                    </p>
                  )}
                  {inTiming && inTiming.kind === 'early' && inTiming.message && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--status-info)]">
                      <Clock3 className="size-4 shrink-0" aria-hidden="true" />
                      {inTiming.message}
                    </p>
                  )}
                  {inTiming && inTiming.kind === 'late' && inTiming.message && (
                    <p
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold tabular-nums ${
                        inTiming.minutes > 5
                          ? 'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)]'
                          : 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-res-text)]'
                      }`}
                    >
                      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                      {inTiming.message}
                    </p>
                  )}

                  {outTiming && outTiming.kind === 'onTime' && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-avail-text)]">
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                      Đúng giờ kết thúc ca
                    </p>
                  )}
                  {outTiming && outTiming.kind === 'early' && outTiming.message && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--status-res-text)]">
                      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                      {outTiming.message}
                    </p>
                  )}
                  {outTiming && outTiming.kind === 'after' && outTiming.message && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-3 py-2 text-xs font-semibold tabular-nums text-[var(--status-info)]">
                      <Clock3 className="size-4 shrink-0" aria-hidden="true" />
                      {outTiming.message}
                    </p>
                  )}
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                {action === 'clockIn'
                  ? 'Nhấn Xác nhận để tiến hành xác thực khuôn mặt và bắt đầu ca làm.'
                  : 'Nhấn Xác nhận để tiến hành xác thực khuôn mặt và kết thúc ca làm.'}
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="cursor-pointer rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-2)]"
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  onClick={() => void prepare()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)]"
                >
                  <ScanFace className="size-4" aria-hidden="true" />
                  Xác nhận
                </button>
              </div>
            </div>
          )}

          {stage !== 'confirm' && geofence && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <MapPin className="size-3.5" aria-hidden="true" />
              {location.latitude != null
                ? `Đã lấy vị trí (${location.latitude.toFixed(5)}, ${location.longitude?.toFixed(5)}).`
                : 'Đang hỏi vị trí…'}
            </p>
          )}
          {stage !== 'confirm' && location.notice && (
            <p role="status" className="inline-flex items-start gap-1.5 rounded-lg bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--status-res-text)]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {location.notice}
            </p>
          )}

          {stage === 'preparing' && (
            <div className="flex flex-col items-center gap-2 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="size-6 animate-spin text-[var(--primary)]" aria-hidden="true" />
              Đang chuẩn bị camera và thử thách…
            </div>
          )}

          {stage === 'capture' && challenge && (
            <>
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-main)]">
                <Camera className="size-4 text-[var(--primary)]" aria-hidden="true" />
                Chụp khuôn mặt để {action === 'clockIn' ? 'vào ca' : 'kết thúc ca'}
              </p>
              <GuidedFaceCapture
                key={captureKey}
                mode="verify"
                challenge={challenge}
                onDone={(images) => void submit(images)}
                onCancel={onClose}
              />
            </>
          )}

          {stage === 'sending' && (
            <div className="flex flex-col items-center gap-2 py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="size-6 animate-spin text-[var(--primary)]" aria-hidden="true" />
              Đang gửi kết quả chấm công…
            </div>
          )}

          {stage === 'error' && errorState && (
            <div className="flex flex-col gap-3 py-4">
              <p role="alert" className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--status-occ)]">
                {errorState.message}
              </p>
              {errorState.hint && (
                <p data-error-code={errorState.code} className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--text-muted)]">
                  {errorState.hint}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]"
                >
                  Đóng
                </button>
                {!isTerminalShiftError(errorState.code) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCaptureKey((key) => key + 1);
                      void prepare();
                    }}
                    className="cursor-pointer rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] hover:bg-[var(--primary-hover)]"
                  >
                    Thử lại
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ClockDialog;
