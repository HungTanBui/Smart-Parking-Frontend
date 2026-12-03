import React, { useState } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX } from '@/components/manager/staffFormat';
import { formatDateTime } from '@/components/manager/shifts/shiftFormat';
import type { Correction } from '@/domain/entities/shift.entity';

interface CorrectionReviewDialogProps {
  correction: Correction;
  onApprove: (note: string | undefined) => Promise<void>;
  onReject: (note: string) => Promise<void>;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Duyệt / từ chối một giải trình chấm công. Từ chối bắt buộc nhập lý do. */
export const CorrectionReviewDialog: React.FC<CorrectionReviewDialogProps> = ({
  correction,
  onApprove,
  onReject,
  onDone,
  onClose,
}) => {
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = correction.staffName ?? 'Không rõ tên';

  const submit = async (action: 'approve' | 'reject') => {
    const trimmed = note.trim();
    if (action === 'reject' && trimmed.length === 0) {
      setError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (action === 'reject') await onReject(trimmed);
      else await onApprove(trimmed ? trimmed : undefined);
      onDone(action === 'reject' ? `Đã từ chối giải trình của ${name}.` : `Đã duyệt giải trình của ${name}.`);
    } catch (err) {
      toast.error(errorText(err, 'Không xử lý được giải trình. Vui lòng thử lại.'));
      setError(errorText(err, 'Không xử lý được giải trình. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Giải trình chấm công"
      onClose={onClose}
      busy={busy}
      footer={
        rejecting ? (
          <>
            <SecondaryButton onClick={() => setRejecting(false)} disabled={busy}>
              Quay lại
            </SecondaryButton>
            <SecondaryButton
              onClick={() => submit('reject')}
              disabled={busy}
              className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10"
            >
              {busy ? 'Đang từ chối...' : 'Từ chối'}
            </SecondaryButton>
          </>
        ) : (
          <>
            <SecondaryButton onClick={() => setRejecting(true)} disabled={busy}>
              <X size={15} aria-hidden="true" />
              Từ chối
            </SecondaryButton>
            <PrimaryButton onClick={() => submit('approve')} disabled={busy}>
              <Check size={15} aria-hidden="true" />
              {busy ? 'Đang duyệt...' : 'Duyệt'}
            </PrimaryButton>
          </>
        )
      }
    >
      {error && <Notice type="error" text={error} />}

      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-bold">{name}</span>
        <span className="text-[11px] text-[var(--text-muted)]">Gửi lúc {formatDateTime(correction.createdAt)}</span>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-[var(--text-muted)]">Giờ vào đề nghị</dt>
        <dd className="font-medium tabular-nums">{correction.requestedClockIn ? formatDateTime(correction.requestedClockIn) : '—'}</dd>
        <dt className="text-[var(--text-muted)]">Giờ ra đề nghị</dt>
        <dd className="font-medium tabular-nums">{correction.requestedClockOut ? formatDateTime(correction.requestedClockOut) : '—'}</dd>
        <dt className="text-[var(--text-muted)]">Lý do</dt>
        <dd className="leading-relaxed">{correction.reason}</dd>
      </dl>

      <Field
        label={rejecting ? 'Lý do từ chối' : 'Ghi chú duyệt (không bắt buộc)'}
        htmlFor="correction-note"
        required={rejecting}
        hint={`${note.length}/${NOTE_MAX}`}
      >
        <TextArea
          id="correction-note"
          rows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(null);
          }}
          disabled={busy}
          placeholder={rejecting ? 'Ví dụ: giờ đề nghị không khớp camera' : 'Ví dụ: đã đối chiếu camera'}
        />
      </Field>

      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
        Duyệt sẽ áp giờ đề nghị vào chấm công và đặt trạng thái Đã duyệt; từ chối giữ nguyên giờ trên hệ thống.
      </p>
    </ManagerDialog>
  );
};

export default CorrectionReviewDialog;
