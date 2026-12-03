import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MapPin } from 'lucide-react';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import CandidateList from '@/components/manager/shifts/CandidateList';
import { assignmentHoursLabel, formatDate } from '@/components/manager/shifts/shiftFormat';
import type { ReplacementCandidate, ShiftAssignment } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

const REASON_MAX = 200;

interface ReplaceStaffDialogProps {
  lotId: string;
  assignment: ShiftAssignment;
  currentStaffName: string;
  onReplaced: (message: string) => void;
  onClose: () => void;
}

/** Hộp thoại đổi người trực cho một phân công chưa bắt đầu. */
export const ReplaceStaffDialog: React.FC<ReplaceStaffDialogProps> = ({
  lotId,
  assignment,
  currentStaffName,
  onReplaced,
  onClose,
}) => {
  const [candidates, setCandidates] = useState<ReplacementCandidate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadCandidates = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    ShiftService.getReplacements(lotId, assignment.id)
      .then((list) => {
        setCandidates(list);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(errorText(err, 'Không tải được danh sách nhân viên thay thế.'));
        setLoading(false);
      });
  }, [lotId, assignment.id]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = reason.trim();
    if (!selectedId || !trimmedReason) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await ShiftService.replaceStaff(lotId, assignment.id, selectedId, trimmedReason);
      const chosen = candidates?.find((c) => c.staffUserId === selectedId);
      const newName = chosen?.fullName ?? 'Không rõ tên';
      onReplaced(`Đã đổi ${currentStaffName} sang ${newName}`);
    } catch (err) {
      toast.error(errorText(err, 'Không đổi được nhân viên. Vui lòng thử lại.'));
      setSubmitError(errorText(err, 'Không đổi được nhân viên. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Đổi người trực"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton
            type="submit"
            form="replace-staff-form"
            disabled={!selectedId || reason.trim().length === 0 || busy || loading}
          >
            {busy ? 'Đang đổi...' : 'Xác nhận đổi'}
          </PrimaryButton>
        </>
      }
    >
      <form id="replace-staff-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {submitError && <Notice type="error" text={submitError} />}

        <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 text-xs flex flex-col gap-1">
          <div className="font-bold text-sm text-[var(--text-main)]">
            {assignment.shiftName} · {formatDate(assignment.workDate)}
          </div>
          <div className="text-[var(--text-muted)] tabular-nums">
            {assignmentHoursLabel(assignment)} · Hiện tại: <strong className="text-[var(--text-main)]">{currentStaffName}</strong>
          </div>
          <div className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <MapPin size={12} aria-hidden="true" />
            <span>{assignment.position}</span>
          </div>
        </div>

        <CandidateList
          name="replace-candidate"
          legend="Chọn nhân viên thay thế"
          candidates={candidates}
          loading={loading}
          error={loadError}
          selectedId={selectedId}
          disabled={busy}
          onSelect={setSelectedId}
          onRetry={loadCandidates}
        />

        <Field label="Lý do đổi" htmlFor="replace-reason" required hint={`${reason.length}/${REASON_MAX}`}>
          <TextArea
            id="replace-reason"
            rows={3}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
            placeholder="Ví dụ: Nhân viên bận đột xuất"
          />
        </Field>
      </form>
    </ManagerDialog>
  );
};

export default ReplaceStaffDialog;
