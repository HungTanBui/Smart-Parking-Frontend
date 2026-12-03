import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { ShiftService } from '@/services/api/shift.service';
import {
  FACE_POSE_ISSUE_LABELS,
  type FaceChallenge,
  type FacePoseCheck,
} from '@/domain/entities/shift.entity';

// Ngưỡng khớp Vision / enroll / verify (đổi cùng lúc với backend).
/** Ngưỡng yaw tối đa để coi là nhìn thẳng. */
const FRONTAL_MAX_YAW = 0.15;
/** Độ lệch yaw tối thiểu so với khung nhìn thẳng để coi là đã quay đủ. */
const MIN_YAW_SPREAD = 0.15;

/** Ảnh đầy đủ gửi lên server: cạnh dài tối đa 800 px. */
const MAX_SIDE = 800;
/** Ảnh nhỏ chỉ dùng cho /face/check: cạnh dài 480 px. */
const CHECK_SIDE = 480;
const CHECK_INTERVAL_MS = 250;
const STEP_TIMEOUT_MS = 20_000;
const FRONTAL_NEEDED = 3;
const TURNED_NEEDED = 2;
/** Dự phòng thêm cho ngưỡng quay đầu, như trang test của Vision. */
const TURN_SPREAD = MIN_YAW_SPREAD + 0.05;
const MAX_CHECK_ERRORS = 5;

const CHALLENGE_TEXT: Record<FaceChallenge, string> = {
  turnLeft: 'Quay đầu sang TRÁI của bạn',
  turnRight: 'Quay đầu sang PHẢI của bạn',
};
/** Khung xem lật như gương: bên trái của người dùng ở bên trái màn hình. */
const CHALLENGE_ARROW: Record<FaceChallenge, string> = {
  turnLeft: '←',
  turnRight: '→',
};

type GuideColor = 'neutral' | 'red' | 'yellow' | 'green';
type StepState = 'FIND' | 'FRONTAL' | 'TURN';
type Phase = 'starting' | 'running' | 'timeout' | 'error';

interface CapturedFrame {
  image: string;
  yaw: number;
}

export interface GuidedFaceCaptureProps {
  mode: 'enroll' | 'verify';
  challenge: FaceChallenge;
  /** Ảnh data URL đã đạt: enroll = 3 thẳng + 2 quay; verify = 1 thẳng nhất + 2 quay. */
  onDone: (images: string[]) => void;
  /** Người dùng bấm Huỷ (hoặc đóng). */
  onCancel: () => void;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const issueHint = (check: FacePoseCheck): string => {
  if (!check.faceFound) return 'Đưa mặt vào khung';
  if (check.issue) return FACE_POSE_ISSUE_LABELS[check.issue] ?? 'Đưa mặt vào khung';
  return 'Đưa mặt vào khung';
};

const guideRingClass = (color: GuideColor): string => {
  switch (color) {
    case 'green':
      return 'border-[var(--status-avail)]';
    case 'yellow':
      return 'border-[var(--status-res)]';
    case 'red':
      return 'border-[var(--status-occ)]';
    default:
      return 'border-[var(--text-muted)]';
  }
};

/** Token CSS của màu khung overlay (không dùng mã màu trực tiếp). */
const GUIDE_STROKE_VAR: Record<GuideColor, string> = {
  neutral: '--text-muted',
  red: '--status-occ',
  yellow: '--status-res',
  green: '--status-avail',
};

/**
 * Chụp khuôn mặt có hướng dẫn (port từ trang test Vision).
 * Camera chạy liên tục, mỗi ~250 ms gửi một khung nhỏ lên /staff/face/check;
 * chỉ chụp khung đã đúng tư thế: nhìn thẳng 3 khung liền, rồi quay đầu 2 khung liên tiếp.
 */
export const GuidedFaceCapture: React.FC<GuidedFaceCaptureProps> = ({
  mode,
  challenge,
  onDone,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  const [phase, setPhase] = useState<Phase>('starting');
  const [prompt, setPrompt] = useState('Đang mở camera…');
  const [color, setColor] = useState<GuideColor>('neutral');
  const [progress, setProgress] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  /** Chụp một khung từ video (ảnh gốc, không lật) thành JPEG data URL. */
  const capture = useCallback((maxSide: number, quality: number): string => {
    const video = videoRef.current;
    const sourceWidth = video?.videoWidth || 640;
    const sourceHeight = video?.videoHeight || 480;
    const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sourceWidth * scale);
    canvas.height = Math.round(sourceHeight * scale);
    const context = canvas.getContext('2d');
    if (context && video) {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/jpeg', quality);
  }, []);

  const flashOnce = useCallback(() => {
    setFlash(true);
    setTimeout(() => {
      if (mountedRef.current) setFlash(false);
    }, 120);
  }, []);

  /** Vẽ ô vuông quanh mặt lên overlay (xem trước bị lật gương nên lật trục x). */
  const drawBox = useCallback((check: FacePoseCheck | null, guide: GuideColor) => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || 320;
    const cssHeight = canvas.clientHeight || 240;
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    if (!check?.box || !check.imageWidth || !check.imageHeight) return;

    // Video object-fit: cover – phóng cho phủ kín khung rồi cắt phần thừa.
    const scale = Math.max(cssWidth / check.imageWidth, cssHeight / check.imageHeight);
    const offsetX = (cssWidth - check.imageWidth * scale) / 2;
    const offsetY = (cssHeight - check.imageHeight * scale) / 2;
    const boxWidth = check.box.width * scale;
    const boxHeight = check.box.height * scale;
    // Ảnh gửi lên không lật; khung xem lật gương → lật toạ độ x.
    const x = cssWidth - (offsetX + (check.box.x + check.box.width) * scale);
    const y = offsetY + check.box.y * scale;

    const stroke =
      getComputedStyle(canvas).getPropertyValue(GUIDE_STROKE_VAR[guide]).trim() || 'currentColor';
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.strokeRect(x, y, boxWidth, boxHeight);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }, []);

  /** Vòng lặp chính: chạy mãi cho tới khi có đủ ảnh, huỷ, lỗi hoặc hết giờ. */
  const runCapture = useCallback(
    async (runId: number) => {
      let state: StepState = 'FIND';
      let stepStart = Date.now();
      let frontal: CapturedFrame[] = [];
      let turned: CapturedFrame[] = [];
      let issueSince: number | null = null;
      let baseline = 0;
      let consecutiveErrors = 0;

      const restart = () => {
        state = 'FIND';
        stepStart = Date.now();
        frontal = [];
        turned = [];
        issueSince = null;
        setProgress(null);
      };

      const isCancelled = () => runIdRef.current !== runId;
      const finish = (images: string[]) => {
        if (isCancelled()) return;
        stopCamera();
        onDone(images);
      };

      try {
        while (!isCancelled()) {
          if (Date.now() - stepStart > STEP_TIMEOUT_MS) {
            stopCamera();
            setColor('red');
            setProgress(null);
            setPrompt('Hết thời gian – thử lại');
            setPhase('timeout');
            return;
          }

          const frameStart = Date.now();
          const small = capture(CHECK_SIDE, 0.8);
          let check: FacePoseCheck;
          try {
            check = await ShiftService.checkFacePose(small);
            consecutiveErrors = 0;
          } catch (error) {
            consecutiveErrors += 1;
            if (consecutiveErrors >= MAX_CHECK_ERRORS) {
              throw error;
            }
            await sleep(400);
            continue;
          }
          if (isCancelled()) return;

          const usable = check.faceFound && !check.issue;
          // Server đã xét `frontal`, kiểm tra lại yaw để chắc chắn cùng ngưỡng.
          const isFrontal =
            check.frontal && (check.yaw === null || Math.abs(check.yaw) <= FRONTAL_MAX_YAW);
          const hint = issueHint(check);
          let nextColor: GuideColor = 'red';
          let done: string[] | null = null;

          if (state !== 'TURN') {
            if (!usable) {
              // Mất mặt giữa chừng: quay lại bước tìm mặt, giữ nguyên mốc 20 giây.
              state = 'FIND';
              frontal = [];
              setPrompt(hint);
            } else if (!isFrontal) {
              state = 'FRONTAL';
              frontal = [];
              nextColor = 'yellow';
              setPrompt('Nhìn thẳng vào camera');
            } else {
              state = 'FRONTAL';
              frontal.push({ image: capture(MAX_SIDE, 0.9), yaw: check.yaw ?? 0 });
              flashOnce();
              nextColor = frontal.length >= FRONTAL_NEEDED ? 'green' : 'yellow';
              setPrompt(`Giữ yên · ${frontal.length}/${FRONTAL_NEEDED}`);
              if (frontal.length >= FRONTAL_NEEDED) {
                baseline = frontal.reduce((sum, frame) => sum + frame.yaw, 0) / frontal.length;
                if (mode === 'verify') {
                  // Xác minh: khung thẳng nhất + 2 khung quay đầu.
                  const mostFrontal = frontal.reduce((a, b) => (Math.abs(b.yaw) < Math.abs(a.yaw) ? b : a));
                  frontal = [mostFrontal];
                }
                setColor('green');
                drawBox(check, 'green');
                setPrompt(CHALLENGE_TEXT[challenge]);
                await sleep(300);
                if (isCancelled()) return;
                state = 'TURN';
                stepStart = Date.now();
                turned = [];
                issueSince = null;
                setProgress(0);
                setPrompt(`${CHALLENGE_ARROW[challenge]} ${CHALLENGE_TEXT[challenge]}`);
                continue;
              }
            }
          } else if (!usable) {
            turned = [];
            setProgress(0);
            setPrompt(hint);
            const now = Date.now();
            if (issueSince === null) issueSince = now;
            if (now - issueSince > 1000) {
              restart();
              setPrompt(hint);
            }
          } else {
            issueSince = null;
            const delta = (check.yaw ?? 0) - baseline;
            const directed = challenge === 'turnLeft' ? delta : -delta;
            const ratio = directed / TURN_SPREAD;
            setProgress(Math.max(0, Math.min(1, ratio)));
            if (ratio >= 1) {
              turned.push({ image: capture(MAX_SIDE, 0.9), yaw: check.yaw ?? 0 });
              flashOnce();
              nextColor = 'green';
              if (turned.length >= TURNED_NEEDED) {
                done = [...frontal.map((frame) => frame.image), ...turned.map((frame) => frame.image)];
              }
            } else {
              turned = [];
              nextColor = 'yellow';
              setPrompt(
                ratio < -0.3
                  ? `${CHALLENGE_ARROW[challenge]} Quay sang bên kia`
                  : `${CHALLENGE_ARROW[challenge]} ${CHALLENGE_TEXT[challenge]}`
              );
            }
          }

          setColor(nextColor);
          drawBox(check, nextColor);
          if (done) {
            setProgress(null);
            await sleep(300);
            finish(done);
            return;
          }
          await sleep(Math.max(0, CHECK_INTERVAL_MS - (Date.now() - frameStart)));
        }
      } catch (error) {
        if (isCancelled()) return;
        stopCamera();
        setPhase('error');
        setColor('red');
        setErrorText(
          error instanceof Error && error.message
            ? error.message
            : 'Không kiểm tra được khung hình.'
        );
        setPrompt('Không kiểm tra được khung hình – thử lại');
      }
    },
    [capture, challenge, drawBox, flashOnce, mode, onDone, stopCamera]
  );

  /** Mở camera rồi chạy vòng lặp chụp. Mỗi lần gọi bump runId để dừng vòng lặp cũ. */
  const start = useCallback(async () => {
    const runId = ++runIdRef.current;
    setPhase('starting');
    setErrorText(null);
    setPrompt('Đang mở camera…');
    setColor('neutral');
    setProgress(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      setPrompt('Không mở được camera – thử lại');
      setErrorText('Thiết bị/trình duyệt không hỗ trợ camera.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' },
        audio: false,
      });
      if (runIdRef.current !== runId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        // jsdom (và vài trình duyệt cũ) không trả Promise từ play().
        const played = video.play();
        if (played && typeof played.catch === 'function') await played.catch(() => undefined);
      }
      if (runIdRef.current !== runId) return;
      setPhase('running');
      setPrompt('Đưa mặt vào khung');
      await runCapture(runId);
    } catch (error) {
      if (runIdRef.current !== runId) return;
      stopCamera();
      setPhase('error');
      setColor('red');
      setPrompt('Không mở được camera – thử lại');
      setErrorText(
        error instanceof Error && error.message ? error.message : 'Không mở được camera.'
      );
    }
  }, [runCapture, stopCamera]);

  // Mở camera khi vào; đóng camera và dừng vòng lặp khi unmount.
  useEffect(() => {
    mountedRef.current = true;
    void start();
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mở camera một lần cho mỗi lần mount
  }, []);

  const retry = () => {
    stopCamera();
    void start();
  };

  const handleCancel = () => {
    runIdRef.current += 1;
    stopCamera();
    onCancel();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black/80">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Xem trước camera"
          className="size-full object-cover -scale-x-100"
        />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-[47%] aspect-[3/4] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-dashed ${guideRingClass(color)}`}
        />
        {progress !== null && (
          <div className="absolute inset-x-0 bottom-0 h-2 bg-white/25" aria-hidden="true">
            <div
              className="h-full bg-[var(--status-avail)] transition-[width] duration-150"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex min-h-16 flex-col items-center justify-end bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-8 text-center text-sm font-semibold text-white">
          {phase === 'starting' ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {prompt}
            </span>
          ) : phase === 'error' ? (
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="size-4" aria-hidden="true" />
              {prompt}
            </span>
          ) : (
            <span>{prompt}</span>
          )}
        </div>
        {flash && <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white opacity-60" />}
      </div>

      {errorText && (
        <p role="alert" className="text-xs text-[var(--status-occ)]">
          {errorText}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Camera className="size-3.5" aria-hidden="true" />
          {mode === 'enroll'
            ? 'Đăng ký: 3 ảnh nhìn thẳng + 2 ảnh quay đầu.'
            : 'Xác minh: 1 ảnh nhìn thẳng nhất + 2 ảnh quay đầu.'}
        </p>
        <div className="flex items-center gap-2">
          {(phase === 'timeout' || phase === 'error') && (
            <button
              type="button"
              onClick={retry}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Thử lại
            </button>
          )}
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-2)]"
          >
            <X className="size-4" aria-hidden="true" />
            Huỷ
          </button>
        </div>
      </div>
    </div>
  );
};

export default GuidedFaceCapture;
