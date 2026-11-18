import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ScanFace, ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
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

type Stage = 'idle' | 'consent' | 'capture' | 'sending';

/** Trạng thái hiển thị của khuôn mặt: ưu tiên "đã có mẫu đã duyệt" hơn trạng thái hồ sơ mới nhất. */
const statusView = (info: FaceEnrollmentInfo | null): { label: string; tone: 'ok' | 'pending' | 'bad' | 'none' } => {
  if (!info) return { label: 'Chưa đăng ký khuôn mặt', tone: 'none' };
  if (!info.hasApprovedTemplate && info.status === 'Revoked') return { label: 'Đã thu hồi', tone: 'none' };
  if (info.hasApprovedTemplate) return { label: 'Đã đăng ký – đang dùng để chấm công', tone: 'ok' };
  switch (info.status) {
    case 'PendingApproval':
      return { label: FACE_ENROLLMENT_STATUS_LABELS.PendingApproval, tone: 'pending' };
    case 'Rejected':
      return { label: FACE_ENROLLMENT_STATUS_LABELS.Rejected, tone: 'bad' };
    case 'Revoked':
      return { label: 'Đã thu hồi', tone: 'none' };
    case 'Approved':
      return { label: FACE_ENROLLMENT_STATUS_LABELS.Approved, tone: 'ok' };
    default:
      return { label: FACE_ENROLLMENT_STATUS_LABELS[info.status], tone: 'none' };
  }
};

const toneClass: Record<'ok' | 'pending' | 'bad' | 'none', string> = {
  ok: 'border-[var(--status-avail)] bg-[var(--status-avail)]/10 text-[var(--status-avail-text)]',
  pending: 'border-[var(--status-res)] bg-[var(--status-res)]/10 text-[var(--status-res-text)]',
  bad: 'border-[var(--status-occ)] bg-[var(--status-occ)]/10 text-[var(--status-occ)]',
  none: 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]',
};

/**
 * "Khuôn mặt của tôi": trạng thái đăng ký, đăng ký (đồng ý Nghị định 13/2023 → chụp có hướng dẫn 3 thẳng + 2 quay),
 * và thu hồi đồng ý (xóa mẫu trên máy chủ).
 */
export const FaceEnrollmentSection: React.FC = () => {
  const [info, setInfo] = useState<FaceEnrollmentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<Stage>('idle');
  const [consented, setConsented] = useState(false);
  const [challenge, setChallenge] = useState<FaceChallenge>('turnLeft');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ShiftError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ShiftService.getMyFace();
      setInfo(data);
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

  const submit = async (images: string[]) => {
    setStage('sending');
    setBusy(true);
    setError(null);
    try {
      const created = await ShiftService.enrollFace(images, challenge, true);
      setInfo(created);
      setStage('idle');
      setConsented(false);
      setMessage('Đã gửi đăng ký khuôn mặt. Quản lý bãi cần duyệt trước khi dùng để chấm công.');
    } catch (submitError) {
      setError(describeShiftError(submitError, 'Không gửi được đăng ký khuôn mặt.'));
      setStage('consent');
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!window.confirm('Rút lại đồng ý và xoá mẫu khuôn mặt? Bạn sẽ không chấm công bằng khuôn mặt được nữa.')) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await ShiftService.withdrawFace();
      setInfo(null);
      setMessage('Đã thu hồi đồng ý và xoá mẫu khuôn mặt.');
    } catch (withdrawError) {
      setError(describeShiftError(withdrawError, 'Không thu hồi được đăng ký khuôn mặt.'));
    } finally {
      setBusy(false);
    }
  };

  const view = statusView(info);
  const canWithdraw = Boolean(info && (info.hasApprovedTemplate || info.status === 'PendingApproval'));
  const showActions = stage === 'idle';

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
      ) : (
        <div className="flex flex-col gap-2">
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${toneClass[view.tone]}`}
          >
            {view.tone === 'ok' ? (
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            ) : view.tone === 'bad' ? (
              <ShieldX className="size-3.5" aria-hidden="true" />
            ) : (
              <ScanFace className="size-3.5" aria-hidden="true" />
            )}
            {view.label}
          </span>
          {info && (
            <p className="text-xs text-[var(--text-muted)]">
              Gửi lúc {formatDateTime(info.createdAt)}
              {info.reviewedAt ? ` · duyệt lúc ${formatDateTime(info.reviewedAt)}` : ''}
            </p>
          )}
          {info?.rejectReason && (
            <p className="inline-flex items-start gap-1.5 rounded-lg bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--status-occ)]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Lý do từ chối: {info.rejectReason}
            </p>
          )}
        </div>
      )}

      {message && (
        <p role="status" className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-main)]">
          {message}
        </p>
      )}
      {error && (
        <div className="flex flex-col gap-1.5">
          <p role="alert" className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--status-occ)]">
            {error.message}
          </p>
          {error.hint && <p className="px-3 text-xs text-[var(--text-muted)]">{error.hint}</p>}
        </div>
      )}

      {showActions && (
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
            {info?.hasApprovedTemplate ? 'Đăng ký lại khuôn mặt' : 'Đăng ký khuôn mặt'}
          </button>
          {canWithdraw && (
            <button
              type="button"
              onClick={() => void withdraw()}
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Thu hồi đồng ý
            </button>
          )}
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
            onDone={(images) => void submit(images)}
            onCancel={() => setStage('consent')}
          />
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
