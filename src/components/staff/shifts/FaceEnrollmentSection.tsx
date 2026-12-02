import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Loader2,
  Lock,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import GuidedFaceCapture from '@/components/staff/GuidedFaceCapture';
import { ShiftService } from '@/services/api/shift.service';
import {
  FACE_ENROLLMENT_STATUS_LABELS,
  type FaceChallenge,
  type FaceEnrollmentInfo,
} from '@/domain/entities/shift.entity';
import { describeShiftError, formatDateTime, type ShiftError } from './shiftFormat';

const CONSENT_TEXT =
  'Tôi đồng ý cho hệ thống xử lý dữ liệu khuôn mặt (dữ liệu sinh trắc học, Nghị định 13/2023) chỉ để chấm công; tôi có thể rút lại bất cứ lúc nào.';

type Stage = 'idle' | 'consent' | 'capture' | 'preview' | 'sending';

const statusView = (info: FaceEnrollmentInfo | null): { label: string; tone: 'bad' | 'none' } => {
  if (!info) return { label: 'Chưa đăng ký khuôn mặt', tone: 'none' };
  if (info.status === 'Rejected') {
    return { label: FACE_ENROLLMENT_STATUS_LABELS.Rejected, tone: 'bad' };
  }
  if (info.status === 'Revoked') {
    return { label: 'Đã thu hồi', tone: 'none' };
  }
  return {
    label: FACE_ENROLLMENT_STATUS_LABELS[info.status] ?? 'Chưa đăng ký khuôn mặt',
    tone: 'none',
  };
};

const toneClass: Record<'bad' | 'none', string> = {
  bad: 'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)]',
  none: 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]',
};

/**
 * "Khuôn mặt của tôi":
 * - Chưa đăng ký / Bị từ chối: đồng ý Nghị định 13/2023 → chụp có hướng dẫn → xem trước khuôn mặt trong mục
 *   (có thể Chụp lại nếu chưa ưng, hoặc bấm Đăng ký để gửi duyệt).
 * - Chờ quản lý duyệt: khoá chỉnh sửa, không thể đổi gương mặt nữa.
 * - Đã duyệt: chỉ hiển thị trạng thái "Đã đăng ký".
 */
export const FaceEnrollmentSection: React.FC = () => {
  const [info, setInfo] = useState<FaceEnrollmentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<Stage>('idle');
  const [consented, setConsented] = useState(false);
  const [challenge, setChallenge] = useState<FaceChallenge>('turnLeft');
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [submittedPreview, setSubmittedPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ShiftError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ShiftService.getMyFace();
      setInfo(data);
      if (!data || data.status !== 'PendingApproval' || data.hasApprovedTemplate) {
        setSubmittedPreview(null);
      }
    } catch (loadError) {
      setError(describeShiftError(loadError, 'Không tải được trạng thái khuôn mặt.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const beginEnroll = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    setCapturedImages([]);
    try {
      const nextChallenge = await ShiftService.getFaceChallenge();
      setChallenge(nextChallenge);
      setStage('capture');
    } catch (beginError) {
      setError(describeShiftError(beginError, 'Không lấy được thử thách khuôn mặt.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCaptured = (images: string[]) => {
    setError(null);
    setCapturedImages(images);
    setStage('preview');
  };

  const submit = async (images: string[]) => {
    if (images.length === 0) return;
    setStage('sending');
    setBusy(true);
    setError(null);
    try {
      const created = await ShiftService.enrollFace(images, challenge, true);
      setInfo(created);
      setSubmittedPreview(images[0] ?? null);
      setCapturedImages([]);
      setStage('idle');
      setConsented(false);
      setMessage('Đã gửi đăng ký khuôn mặt. Vui lòng chờ quản lý duyệt.');
    } catch (submitError) {
      const parsed = describeShiftError(submitError, 'Không gửi được đăng ký khuôn mặt.');
      setError(parsed);
      setStage(parsed.code === 'FACE_CONSENT_REQUIRED' ? 'consent' : 'preview');
    } finally {
      setBusy(false);
    }
  };

  const isApproved = Boolean(info && (info.hasApprovedTemplate || info.status === 'Approved'));
  const isPending = Boolean(!isApproved && info?.status === 'PendingApproval');
  const view = statusView(info);
  const canEnroll = !loading && !isApproved && !isPending && stage === 'idle';
  const previewImage = capturedImages[0] ?? null;

  return (
    <section
      aria-labelledby="face-enrollment-title"
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5"
    >
      <div className="flex items-center gap-2">
        <ScanFace className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
        <h2 id="face-enrollment-title" className="text-sm font-semibold text-[var(--text-main)]">
          Khuôn mặt của tôi
        </h2>
      </div>

      {loading ? (
        <p className="inline-flex items-center gap-2 py-4 text-sm text-[var(--text-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Đang tải trạng thái…
        </p>
      ) : isApproved ? (
        <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-sm font-semibold text-[var(--status-avail-text)]">
          <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
          <span>Đã đăng ký</span>
        </div>
      ) : isPending && info ? (
        <div className="flex flex-col gap-2.5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-res-text)]">
            <Clock3 className="size-3.5" aria-hidden="true" />
            Chờ quản lý duyệt
          </span>
          <p className="text-xs tabular-nums text-[var(--text-muted)]">
            Gửi lúc {formatDateTime(info.createdAt)}
          </p>
          {submittedPreview && (
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]">
              <img
                src={submittedPreview}
                alt="Khuôn mặt đã gửi duyệt"
                className="size-full object-cover -scale-x-100"
              />
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-res-text)]">
                <Lock className="size-3" aria-hidden="true" />
                Đã gửi · Chờ duyệt
              </span>
            </div>
          )}
          <p className="inline-flex items-start gap-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-[var(--status-res-text)]" aria-hidden="true" />
            <span>Hồ sơ khuôn mặt đã được gửi và không thể thay đổi. Vui lòng chờ quản lý bãi duyệt.</span>
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${toneClass[view.tone]}`}
          >
            {view.tone === 'bad' ? (
              <ShieldX className="size-3.5" aria-hidden="true" />
            ) : (
              <ScanFace className="size-3.5" aria-hidden="true" />
            )}
            {view.label}
          </span>
          {info && (
            <p className="text-xs tabular-nums text-[var(--text-muted)]">
              Gửi lúc {formatDateTime(info.createdAt)}
              {info.reviewedAt ? ` · duyệt lúc ${formatDateTime(info.reviewedAt)}` : ''}
            </p>
          )}
          {info?.rejectReason && (
            <p className="inline-flex items-start gap-1.5 rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs text-[var(--danger-text)]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Lý do từ chối: {info.rejectReason}
            </p>
          )}
        </div>
      )}

      {!isApproved && message && (
        <p role="status" className="rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-sm text-[var(--status-avail-text)]">
          {message}
        </p>
      )}
      {error && (
        <div className="flex flex-col gap-1.5">
          <p role="alert" className="rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-sm text-[var(--danger-text)]">
            {error.message}
          </p>
          {error.hint && <p className="px-3 text-xs text-[var(--text-muted)]">{error.hint}</p>}
        </div>
      )}

      {canEnroll && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStage('consent');
              setError(null);
              setMessage(null);
            }}
            disabled={busy || loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ScanFace className="size-4" aria-hidden="true" />
            Đăng ký khuôn mặt
          </button>
        </div>
      )}

      {stage === 'consent' && (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-[var(--text-main)]">
            <input
              type="checkbox"
              checked={consented}
              onChange={(event) => setConsented(event.target.checked)}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>{CONSENT_TEXT}</span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setStage('idle');
                setConsented(false);
              }}
              className="cursor-pointer rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]"
            >
              Huỷ
            </button>
            <button
              type="button"
              onClick={() => void beginEnroll()}
              disabled={!consented || busy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Tiếp tục
            </button>
          </div>
        </div>
      )}

      {stage === 'capture' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-[var(--text-main)]">Chụp khuôn mặt để đăng ký</p>
          <GuidedFaceCapture
            mode="enroll"
            challenge={challenge}
            onDone={handleCaptured}
            onCancel={() => setStage('consent')}
          />
        </div>
      )}

      {stage === 'preview' && previewImage && (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-3">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)]">
            <img
              src={previewImage}
              alt="Xem trước khuôn mặt đã chụp"
              className="size-full object-cover -scale-x-100"
            />
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-[var(--border-main)] bg-[var(--bg-surface)]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-main)]">
              <ScanFace className="size-3 text-[var(--primary)]" aria-hidden="true" />
              Ảnh khuôn mặt của bạn
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Kiểm tra khuôn mặt của bạn. Nếu đã ưng ý, bấm Đăng ký — sau khi gửi sẽ không thể thay đổi trong lúc chờ quản lý duyệt.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCapturedImages([]);
                setConsented(false);
                setError(null);
                setStage('idle');
              }}
              disabled={busy}
              className="cursor-pointer rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
            >
              Huỷ
            </button>
            <button
              type="button"
              onClick={() => void beginEnroll()}
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Chụp lại
            </button>
            <button
              type="button"
              onClick={() => void submit(capturedImages)}
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Đăng ký
            </button>
          </div>
        </div>
      )}

      {stage === 'sending' && (
        <p className="inline-flex items-center gap-2 py-4 text-sm text-[var(--text-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Đang gửi đăng ký khuôn mặt…
        </p>
      )}
    </section>
  );
};

export default FaceEnrollmentSection;
