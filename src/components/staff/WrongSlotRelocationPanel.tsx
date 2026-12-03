import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  checkinService,
  type SlotViolationRecord,
  type ParkingSessionSummary,
} from '@/services/api/checkin.service';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { formatVnDateTime } from '@/utils/dateTime';

export interface WrongSlotRelocationPanelProps {
  lotId: string;
  prefilledSlotCode?: string | null;
  onRelocationChanged?: () => void;
}

export const WrongSlotRelocationPanel: React.FC<WrongSlotRelocationPanelProps> = ({
  lotId,
  prefilledSlotCode,
  onRelocationChanged,
}) => {
  const [releaseQueue, setReleaseQueue] = useState<SlotViolationRecord[]>([]);
  const [pendingList, setPendingList] = useState<SlotViolationRecord[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [misplacedSlotCode, setMisplacedSlotCode] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [reviewedSession, setReviewedSession] = useState<ParkingSessionSummary | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    if (!lotId) return;
    const [legacy, releases] = await Promise.all([
      checkinService.getSlotViolations(lotId, 'PendingRelocation'),
      checkinService.getSlotViolations(lotId, 'PendingSlotRelease'),
    ]);
    setPendingList(legacy.filter((item) => item.status === 'PendingRelocation'));
    setReleaseQueue(releases.filter((item) => item.status === 'PendingSlotRelease'));
  }, [lotId]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  useEffect(() => {
    return useNotificationStore.subscribe((state, prev) => {
      const pushed = state.lastReceived;
      if (!pushed || pushed === prev.lastReceived) return;
      if (pushed.category === 'Violation') {
        void loadPending();
      }
    });
  }, [loadPending]);

  const openModal = () => {
    setMisplacedSlotCode(prefilledSlotCode && prefilledSlotCode !== 'Chưa chọn' ? prefilledSlotCode : '');
    setLicensePlate('');
    setNotes('');
    setReviewedSession(null);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!misplacedSlotCode.trim()) {
      setErrorMsg('Vui lòng nhập mã ô đỗ bị đậu sai.');
      return;
    }
    if (!licensePlate.trim()) {
      setErrorMsg('Vui lòng nhập biển số xe đậu sai.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (!reviewedSession) {
        const session = await checkinService.lookupActiveSessionByPlate(licensePlate, lotId, { throwOnError: true });
        if (!session?.assignedSlotCode || session.assignedSlotCode === 'Chưa chọn') {
          setErrorMsg('Không tìm thấy lượt gửi xe đang gán ô cho biển số này.');
          return;
        }
        setReviewedSession(session);
        return;
      }
      const created = await checkinService.reportWrongSlot({
        parkingLotId: lotId,
        misplacedSlotCode: misplacedSlotCode.trim().toUpperCase(),
        licensePlate: licensePlate.trim().toUpperCase(),
        notes: notes.trim() || undefined,
        expectedSessionId: reviewedSession.id,
        expectedSlotCode: reviewedSession.assignedSlotCode,
      });
      toast.success(
        `Xe ${created.licensePlate} đã ghi nhận phạt. Ô ${created.originalSlotCode} trở về Trống.`,
      );
      setIsModalOpen(false);
      await loadPending();
      onRelocationChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể ghi nhận xe đậu sai vị trí.');
      await loadPending();
    } finally {
      setSubmitting(false);
    }
  };

  const retrySlotRelease = async (item: SlotViolationRecord) => {
    setActingId(item.id);
    try {
      await checkinService.reportWrongSlot({
        parkingLotId: lotId,
        expectedSessionId: item.sessionId,
        expectedSlotCode: item.originalSlotCode,
        misplacedSlotCode: item.misplacedSlotCode,
        licensePlate: item.licensePlate,
      });
      toast.success(`Đã gỡ ô ${item.originalSlotCode} và ghi nhận phạt.`);
      onRelocationChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể hoàn tất gỡ ô.');
    } finally {
      setActingId(null);
      await loadPending();
    }
  };

  const handleConfirmRelocation = async (item: SlotViolationRecord) => {
    setActingId(item.id);
    try {
      await checkinService.confirmRelocation(item.id, lotId);
      toast.success(`Đã di dời xe ${item.licensePlate} vào ô phạt ${item.targetPenaltySlotCode}.`);
      await loadPending();
      onRelocationChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xác nhận di dời.');
    } finally {
      setActingId(null);
    }
  };

  const handleCancelReport = async (item: SlotViolationRecord) => {
    setActingId(item.id);
    try {
      await checkinService.cancelWrongSlotReport(item.id, lotId, 'Nhân viên hủy báo cáo');
      toast.info(`Đã hủy báo cáo và giải phóng ô phạt ${item.targetPenaltySlotCode}.`);
      await loadPending();
      onRelocationChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy báo cáo.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <>
      {releaseQueue.length > 0 && (
        <ul aria-label="Yêu cầu gỡ ô đang xử lý" className="space-y-2 px-4 py-2 text-sm">
          {releaseQueue.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3">
              <span>{item.licensePlate} · Gỡ ô {item.originalSlotCode}</span>
              <button type="button" disabled={actingId !== null} onClick={() => void retrySlotRelease(item)}
                className="rounded-lg border border-[var(--border-main)] px-2 py-1 text-xs font-semibold">
                Thử lại
              </button>
            </li>
          ))}
        </ul>
      )}
      {pendingList.length > 0 && (
        <div
          role="alert"
          data-testid="relocation-alert-banner"
          className="px-4 py-2 bg-[var(--status-error-bg)] border-b border-[var(--status-error-border)] text-[var(--danger-text)] flex items-center gap-2 text-xs font-bold"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{pendingList.length} xe cần dời sang khu vực phạt</span>
        </div>
      )}

      <div className="px-4 py-2 bg-[var(--bg-surface)] border-b border-[var(--border-main)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors cursor-pointer"
          >
            <AlertTriangle className="size-3.5" />
            <span>
              {prefilledSlotCode && prefilledSlotCode !== 'Chưa chọn'
                ? `Báo đậu sai (${prefilledSlotCode})`
                : 'Báo đậu sai ô'}
            </span>
          </button>

          {pendingList.length > 0 && (
            <span className="text-[var(--text-muted)] font-medium">
              Đang chờ di dời: <strong className="text-[var(--text-main)] tabular-nums">{pendingList.length}</strong> xe
            </span>
          )}
        </div>

        {pendingList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {pendingList.map((item) => {
              const isOverstay = item.type === 'Overstay';
              const slotOrigin = item.originalSlotCode || item.misplacedSlotCode;
              const showMisplacedNote =
                !isOverstay &&
                Boolean(item.misplacedSlotCode) &&
                item.misplacedSlotCode !== item.originalSlotCode;

              return (
                <div
                  key={item.id}
                  className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--status-error-border)]"
                >
                  {isOverstay ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-600 text-white">
                      Quá giờ
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--status-res)] text-white">
                      Đỗ sai chỗ
                    </span>
                  )}
                  <span className="font-bold text-[var(--text-main)] tabular-nums">
                    {item.licensePlate}
                  </span>
                  <span className="text-[var(--text-main)] font-medium tabular-nums">
                    {slotOrigin}
                    {showMisplacedNote && (
                      <span className="text-[var(--text-muted)]">
                        {' '}(đỗ tại {item.misplacedSlotCode})
                      </span>
                    )}
                  </span>
                  <ArrowRight className="size-3 text-[var(--danger-text)] shrink-0" aria-hidden="true" />
                  <span className="font-bold text-[var(--danger-text)] tabular-nums">
                    Ô phạt {item.targetPenaltySlotCode}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatVnDateTime(item.reportedAtUtc, { showSeconds: false })} · {item.reportedByStaffName || 'Nhân viên'}
                  </span>
                  <button
                    type="button"
                    disabled={actingId === item.id}
                    onClick={() => handleConfirmRelocation(item)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="size-3" />
                    <span>Đã di dời</span>
                  </button>
                  <button
                    type="button"
                    disabled={actingId === item.id}
                    onClick={() => handleCancelReport(item)}
                    aria-label="Hủy báo cáo"
                    title="Hủy báo cáo"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--status-error-bg)] disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-amber-500" />
                <h3 className="font-bold text-base text-[var(--text-main)]">
                  Báo cáo xe đậu sai vị trí
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleReportSubmit} className="p-5 flex flex-col gap-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="wrong-slot-code" className="text-xs font-semibold text-[var(--text-main)]">
                  Vị trí ô đỗ bị đậu sai <span className="text-red-500">*</span>
                </label>
                <input
                  id="wrong-slot-code"
                  type="text"
                  value={misplacedSlotCode}
                  onChange={(e) => { setMisplacedSlotCode(e.target.value.toUpperCase()); setReviewedSession(null); }}
                  placeholder="Ví dụ: G-A05"
                  className="px-3 py-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="wrong-slot-plate" className="text-xs font-semibold text-[var(--text-main)]">
                  Biển số xe đậu sai <span className="text-red-500">*</span>
                </label>
                <input
                  id="wrong-slot-plate"
                  type="text"
                  value={licensePlate}
                  onChange={(e) => { setLicensePlate(e.target.value.toUpperCase()); setReviewedSession(null); }}
                  placeholder="Ví dụ: 51A-123.45"
                  className="px-3 py-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="wrong-slot-notes" className="text-xs font-semibold text-[var(--text-main)]">
                  Ghi chú (tùy chọn)
                </label>
                <textarea
                  id="wrong-slot-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: Đậu chiếm chỗ khách đặt trước..."
                  className="px-3 py-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-none"
                />
              </div>

              {reviewedSession && (
                <p role="status" className="rounded-lg border border-[var(--border-main)] p-3 text-sm text-[var(--text-main)]">
                  Xe {reviewedSession.entryLicensePlate} được cấp ô <strong>{reviewedSession.assignedSlotCode}</strong> và đang đậu tại <strong>{misplacedSlotCode}</strong>.
                  Chỉ xác nhận sau khi kiểm tra ô được cấp thực tế đang trống.
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--primary)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Đang xử lý...' : reviewedSession ? 'Gỡ ô và ghi nhận phạt' : 'Tra cứu lượt gửi xe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
