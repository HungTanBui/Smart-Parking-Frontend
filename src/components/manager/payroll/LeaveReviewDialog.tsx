import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DangerButton, Field, Modal, Notice, PrimaryButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo } from '@/components/admin/adminHelpers';
import { ReadableSelect, ReadableTextArea, vnTime } from '@/components/payroll/PayrollUi';
import { LEAVE_TYPE_LABELS, type LeaveImpact, type LeaveReplacement, type LeaveRequest } from '@/domain/entities/payroll.entity';
import type { ReplacementCandidate } from '@/domain/entities/shift.entity';
import { PayrollService } from '@/services/api/payroll.service';
import { ShiftService } from '@/services/api/shift.service';

const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

interface LeaveReviewDialogProps {
  lotId: string;
  item: LeaveRequest;
  onReview: (approve: boolean, note: string, replacements?: LeaveReplacement[]) => Promise<unknown>;
  onClose: () => void;
}

/** Hộp thoại duyệt đơn nghỉ phép, kèm danh sách ca bị ảnh hưởng và chọn người thay (không bắt buộc). */
const LeaveReviewDialog: React.FC<LeaveReviewDialogProps> = ({ lotId, item, onReview, onClose }) => {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [impacts, setImpacts] = useState<LeaveImpact[]>([]);
  const [candidatesByAssignment, setCandidatesByAssignment] = useState<Record<string, ReplacementCandidate[]>>({});
  const [selected, setSelected] = useState<Record<string, string>>({});

  useEffect(() => {
    if (item.status !== 'Pending') return;
    let cancelled = false;
    PayrollService.getLeaveImpact(lotId, item.id)
      .then(async (list) => {
        if (cancelled) return;
        setImpacts(list);
        if (list.length === 0) return;
        const entries = await Promise.all(
          list.map(async (imp) => {
            const candidates = await ShiftService.getReplacements(lotId, imp.assignmentId).catch(() => []);
            return [imp.assignmentId, candidates.filter((c) => c.available)] as const;
          })
        );
        if (cancelled) return;
        setCandidatesByAssignment(Object.fromEntries(entries));
      })
      .catch(() => {
        if (!cancelled) setImpacts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [lotId, item.id, item.status]);

  const submit = async (approve: boolean) => {
    if (!approve && note.trim().length === 0) {
      setError('Vui lòng nhập lý do từ chối.');
      return;
    }

    const replacements: LeaveReplacement[] = approve
      ? impacts
          .filter((imp) => Boolean(selected[imp.assignmentId]))
          .map((imp) => ({ assignmentId: imp.assignmentId, staffUserId: selected[imp.assignmentId] }))
      : [];

    setBusy(true);
    setError(null);
    try {
      await onReview(approve, note.trim(), replacements.length > 0 ? replacements : undefined);
      onClose();
    } catch (e) {
      const message = toApiErrorInfo(e, 'Không xử lý được đơn.').message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Đơn nghỉ"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <DangerButton onClick={() => submit(false)} disabled={busy}>
            Từ chối
          </DangerButton>
          <PrimaryButton onClick={() => submit(true)} disabled={busy}>
            Duyệt
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        <p>
          {item.staffName} xin nghỉ {LEAVE_TYPE_LABELS[item.type].toLowerCase()} {item.days} ngày làm việc. Duyệt sẽ gỡ các ca
          chưa bắt đầu trong những ngày nghỉ.
        </p>

        {impacts.length > 0 && (
          <div className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] p-3 flex flex-col gap-2.5">
            <p className="font-semibold text-[var(--warning-card-title)]">
              Đơn này làm trống {impacts.length} ca:{' '}
              {impacts.map((imp) => `${imp.shiftName} ${shortDate(imp.workDate)}`).join(', ')}
            </p>
            <div className="flex flex-col gap-2">
              {impacts.map((imp) => {
                const available = candidatesByAssignment[imp.assignmentId] ?? [];
                return (
                  <div
                    key={imp.assignmentId}
                    className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-2.5 flex flex-col gap-1.5"
                  >
                    <div className="font-semibold text-[var(--text-main)] tabular-nums">
                      {imp.shiftName} {shortDate(imp.workDate)} ({vnTime(imp.startsAt)}–{vnTime(imp.endsAt)}) · {imp.positionName}
                    </div>
                    <Field label="Người thay (không bắt buộc)" htmlFor={`leave-replace-${imp.assignmentId}`}>
                      <ReadableSelect
                        id={`leave-replace-${imp.assignmentId}`}
                        value={selected[imp.assignmentId] ?? ''}
                        onChange={(e) => setSelected((prev) => ({ ...prev, [imp.assignmentId]: e.target.value }))}
                        disabled={busy}
                      >
                        <option value="">Để trống ca</option>
                        {available.map((c) => (
                          <option key={c.staffUserId} value={c.staffUserId}>
                            {c.fullName ?? 'Không rõ tên'}
                          </option>
                        ))}
                      </ReadableSelect>
                    </Field>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--warning-card-text)]">
              Ca không chọn người thay sẽ hiện là ca thiếu người trên lịch.
            </p>
          </div>
        )}

        {error && <Notice type="error" text={error} />}
        <Field label="Ghi chú (bắt buộc khi từ chối)" htmlFor="review-note">
          <ReadableTextArea
            id="review-note"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
};

export default LeaveReviewDialog;
