import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { ApiError } from '@/services/api/apiClient';
import { POLICY_ERROR_CODES, type CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';
import { ParkingPolicyContent } from '@/components/booking/ParkingPolicyContent';

type Phase = 'loading' | 'ready' | 'saving' | 'accepted' | 'error';

interface NaviPolicyCardProps {
  /** Lot code from Navi's open_lot_policy action. */
  lotCode: string;
  /** Button text from Navi, e.g. "Xem và đồng ý chính sách Bãi A"; used for the booking-page fallback link. */
  label: string;
  /** Runs once the Backend recorded the consent, so the chat can bring the kept draft back. */
  onAccepted: () => void;
  /** Opens the lot's booking page (fallback when the policy cannot be shown here). */
  onOpenBookingPage: () => void;
}

/**
 * Lets the user read and accept the lot policy inside the chat. The consent is the user's own tick and click, sent
 * straight to the Parking API with their session – never through the assistant, which only asked for it.
 */
export function NaviPolicyCard({ lotCode, label, onAccepted, onOpenBookingPage }: NaviPolicyCardProps) {
  const [policy, setPolicy] = useState<CustomerLotPolicy | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [ticked, setTicked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      const p = await parkingPolicyService.getLotPolicy(lotCode);
      setPolicy(p);
      setPhase(p.accepted ? 'accepted' : 'ready');
    } catch (err) {
      setError((err as Error)?.message || 'Không tải được chính sách bãi đỗ.');
      setPhase('error');
    }
  }, [lotCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const accept = async () => {
    if (!policy || !ticked) return;
    setPhase('saving');
    setError(null);
    try {
      await parkingPolicyService.acceptLotPolicy(lotCode, policy.policyVersionId);
      setPhase('accepted');
      onAccepted();
    } catch (err) {
      if (err instanceof ApiError && err.code === POLICY_ERROR_CODES.versionOutdated) {
        // A newer version was published while reading: show it and ask again
        setTicked(false);
        await load();
        setError('Bãi vừa cập nhật chính sách mới. Bạn đọc lại và đồng ý nhé.');
        return;
      }
      setError((err as Error)?.message || 'Không lưu được việc đồng ý chính sách. Vui lòng thử lại.');
      setPhase('ready');
    }
  };

  if (phase === 'loading') {
    return (
      <div className="px-3 py-2 rounded-xl border border-[var(--border-main)] text-xs flex items-center gap-2 text-[var(--text-muted)]" role="status">
        <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tải chính sách bãi đỗ…
      </div>
    );
  }

  if (phase === 'error' || !policy) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs text-[var(--danger,#dc2626)]" role="alert">{error}</p>
        <button
          type="button"
          onClick={onOpenBookingPage}
          className="w-full px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer text-left"
        >
          <span className="flex-1">{label}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (phase === 'accepted') {
    return (
      <div className="px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs flex items-center gap-2 font-medium text-[var(--text-main)]" role="status">
        <CheckCircle2 size={14} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
        Bạn đã đồng ý chính sách bãi đỗ này.
      </div>
    );
  }

  const checkboxId = `navi-policy-${policy.policyVersionId}`;
  return (
    <div className="rounded-xl border border-[var(--border-main)] p-2.5 space-y-2 text-xs">
      <p className="font-semibold text-[var(--text-main)]">{policy.title}</p>
      <div className="max-h-56 overflow-y-auto pr-1" tabIndex={0} aria-label="Nội dung chính sách bãi đỗ">
        <ParkingPolicyContent clauses={policy.clauses} />
      </div>
      <label htmlFor={checkboxId} className="flex items-start gap-2 cursor-pointer text-[var(--text-main)]">
        <input
          id={checkboxId}
          type="checkbox"
          checked={ticked}
          onChange={(e) => setTicked(e.target.checked)}
          disabled={phase === 'saving'}
          className="mt-0.5 accent-[var(--primary)]"
        />
        <span>Tôi đã đọc và đồng ý chính sách bãi đỗ</span>
      </label>
      {error && <p className="text-[var(--danger,#dc2626)]" role="alert">{error}</p>}
      <button
        type="button"
        onClick={accept}
        disabled={!ticked || phase === 'saving'}
        className="w-full px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--on-primary)] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        {phase === 'saving' && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
        Đồng ý và tiếp tục đặt chỗ
      </button>
    </div>
  );
}
