import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MapPin } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import CandidateList from '@/components/manager/shifts/CandidateList';
import { assignmentHoursLabel, formatDate } from '@/components/manager/shifts/shiftFormat';
import type { ReplacementCandidate, Vacancy } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

interface VacancyDialogProps {
  lotId: string;
  vacancy: Vacancy;
  onResolved: (message: string) => void;
  onClose: () => void;
}

/** Hộp thoại xử lý ca thiếu người: xếp người thay hoặc đóng ca trống. */
export const VacancyDialog: React.FC<VacancyDialogProps> = ({ lotId, vacancy, onResolved, onClose }) => {
  const [candidates, setCandidates] = useState<ReplacementCandidate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCandidates = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    ShiftService.getVacancyCandidates(lotId, vacancy.id)
      .then((list) => {
        setCandidates(list);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(errorText(err, 'Không tải được danh sách nhân viên phù hợp.'));
        setLoading(false);
      });
  }, [lotId, vacancy.id]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  const fill = async () => {
    if (!selectedId) return;
    setBusy(true);
    setActionError(null);
    try {
      await ShiftService.fillVacancy(lotId, vacancy.id, selectedId);
      const chosen = candidates?.find((c) => c.staffUserId === selectedId);
      const staffName = chosen?.fullName ?? 'Không rõ tên';
      onResolved(`Đã xếp ${staffName} vào ${vacancy.shiftName} ngày ${formatDate(vacancy.workDate)}.`);
    } catch (err) {
      toast.error(errorText(err, 'Không xếp được nhân viên vào ca. Vui lòng thử lại.'));
      setActionError(errorText(err, 'Không xếp được nhân viên vào ca. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await ShiftService.dismissVacancy(lotId, vacancy.id);
      onResolved(`Đã đóng ca trống ${vacancy.shiftName} ngày ${formatDate(vacancy.workDate)}.`);
    } catch (err) {
      toast.error(errorText(err, 'Không đóng được ca trống. Vui lòng thử lại.'));
      setActionError(errorText(err, 'Không đóng được ca trống. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Ca thiếu người"
      onClose={onClose}
      busy={busy}
      footer={
        confirmingDismiss ? (
          <>
            <SecondaryButton onClick={() => setConfirmingDismiss(false)} disabled={busy}>
              Quay lại
            </SecondaryButton>
            <SecondaryButton
              onClick={dismiss}
              disabled={busy}
              className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10"
            >
              {busy ? 'Đang đóng...' : 'Xác nhận đóng ca trống'}
            </SecondaryButton>
          </>
        ) : (
          <>
            <SecondaryButton onClick={onClose} disabled={busy}>
              Đóng
            </SecondaryButton>
            <SecondaryButton
              onClick={() => {
                setActionError(null);
                setConfirmingDismiss(true);
              }}
              disabled={busy}
            >
              Không cần người thay
            </SecondaryButton>
            <PrimaryButton onClick={fill} disabled={!selectedId || busy || loading}>
              {busy ? 'Đang xếp...' : 'Xếp người này'}
            </PrimaryButton>
          </>
        )
      }
    >
      {actionError && <Notice type="error" text={actionError} />}

      <div className="flex flex-col gap-1">
        <div className="text-lg font-bold">{vacancy.shiftName}</div>
        <div className="text-xs text-[var(--text-muted)]">{formatDate(vacancy.workDate)}</div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-[var(--text-muted)]">Thời gian</dt>
        <dd className="font-medium tabular-nums">{assignmentHoursLabel(vacancy)}</dd>
        <dt className="text-[var(--text-muted)]">Vị trí</dt>
        <dd className="font-medium inline-flex items-center gap-1.5">
          <MapPin size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
          {vacancy.positionName}
        </dd>
        <dt className="text-[var(--text-muted)]">Lý do</dt>
        <dd className="font-medium">
          {vacancy.reasonText}
          {vacancy.formerStaffName ? ` (${vacancy.formerStaffName})` : ''}
        </dd>
      </dl>

      <CandidateList
        name="vacancy-candidate"
        legend="Chọn nhân viên xếp vào ca"
        candidates={candidates}
        loading={loading}
        error={loadError}
        selectedId={selectedId}
        disabled={busy || confirmingDismiss}
        onSelect={setSelectedId}
        onRetry={loadCandidates}
      />

      {confirmingDismiss && (
        <p className="text-xs text-[var(--status-occ)] leading-relaxed">
          Đóng ca trống này? Ca sẽ không còn hiện là thiếu người trên lịch.
        </p>
      )}
    </ManagerDialog>
  );
};

export default VacancyDialog;
