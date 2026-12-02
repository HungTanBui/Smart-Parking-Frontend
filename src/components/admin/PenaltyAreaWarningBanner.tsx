import React from 'react';
import { AlertTriangle } from 'lucide-react';

export const PENALTY_AREA_MISSING_WARNING =
  'Bãi chưa có khu vực phạt. Hãy đánh dấu một khu hoặc một dãy ô là khu vực phạt – bãi không mở cửa được khi chưa có.';

export function formatPenaltySlotSummary(
  penaltySlotCount?: number | null,
  availablePenaltySlotCount?: number | null
): string | null {
  if (typeof penaltySlotCount !== 'number') return null;
  if (typeof availablePenaltySlotCount === 'number') {
    return `Khu phạt: ${penaltySlotCount} ô (${availablePenaltySlotCount} trống)`;
  }
  return `Khu phạt: ${penaltySlotCount} ô`;
}

export interface PenaltyAreaWarningBannerProps {
  penaltySlotCount?: number | null;
  className?: string;
}

/**
 * Displays a prominent red warning when the backend explicitly reports 0 penalty slots.
 * Missing/undefined counts mean unknown so nothing is rendered.
 */
export const PenaltyAreaWarningBanner: React.FC<PenaltyAreaWarningBannerProps> = ({
  penaltySlotCount,
  className = '',
}) => {
  if (penaltySlotCount !== 0) return null;

  return (
    <div
      role="alert"
      data-testid="penalty-area-warning-banner"
      className={`p-3.5 rounded-2xl text-sm font-medium flex items-start gap-2.5 bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] ${className}`.trim()}
    >
      <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{PENALTY_AREA_MISSING_WARNING}</span>
    </div>
  );
};

export default PenaltyAreaWarningBanner;
