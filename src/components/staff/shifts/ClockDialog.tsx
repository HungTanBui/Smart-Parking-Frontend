import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Loader2, MapPin, X } from 'lucide-react';
import GuidedFaceCapture from '@/components/staff/GuidedFaceCapture';
import { ShiftService } from '@/services/api/shift.service';
import type { FaceChallenge, ShiftAssignment } from '@/domain/entities/shift.entity';
import { isGeofenceEnabled, requestLocation, type LocationResult } from './geolocation';
import type { ClockAction } from './CurrentShiftCard';
import { describeShiftError, isTerminalShiftError, type ShiftError } from './shiftFormat';

type Stage = 'preparing' | 'capture' | 'sending' | 'error';

export interface ClockDialogProps {
  assignment: ShiftAssignment;
  action: ClockAction;
  onClose: () => void;
  /** Kết quả chấm công (assignment sau khi server cập nhật) để trang hiển thị. */
  onDone: (result: ShiftAssignment) => void;
}

/**
 * Luồng chấm công: hỏi vị trí (10 giây, chỉ khi bật geofence) → lấy thử thách quay đầu → chụp khuôn mặt có hướng dẫn → gửi vào / ra ca.
 * Từ chối vị trí vẫn chấm công được (kèm cảnh báo), ảnh và toạ độ chỉ gửi cho máy chủ Parking.
 */
export const ClockDialog: React.FC<ClockDialogProps> = ({ assignment, action, onClose, onDone }) => {
  const [stage, setStage] = useState<Stage>('preparing');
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
    void prepare();
    return () => {
      runIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chuẩn bị một lần cho mỗi lần mở
  }, []);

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
          {geofence && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <MapPin className="size-3.5" aria-hidden="true" />
              {location.latitude != null
                ? `Đã lấy vị trí (${location.latitude.toFixed(5)}, ${location.longitude?.toFixed(5)}).`
                : 'Đang hỏi vị trí…'}
            </p>
          )}
          {location.notice && (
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
