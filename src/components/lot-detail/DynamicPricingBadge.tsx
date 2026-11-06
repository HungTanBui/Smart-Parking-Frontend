import React from 'react';
import { TrendingUp } from 'lucide-react';
import { formatMultiplier, isSurcharged, useDynamicPricing } from '@/hooks/useDynamicPricing';

interface DynamicPricingBadgeProps {
  /** Lot id (Guid); anything else shows nothing. */
  lotId?: string | null;
}

/** Small "price raised" tag for lot lists (US-6.2); the lot page explains the cases and asks to confirm. */
const DynamicPricingBadge: React.FC<DynamicPricingBadgeProps> = ({ lotId }) => {
  const status = useDynamicPricing(lotId);
  if (!isSurcharged(status)) return null;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--warning-card-border)] bg-[var(--warning-card-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--warning-card-title)]"
      title="Bãi đang tăng giá phí gửi theo giờ. Mở bãi để xem chi tiết."
    >
      <TrendingUp className="size-3" aria-hidden="true" />
      Tăng giá ×{formatMultiplier(status.multiplier)}
    </span>
  );
};

export default DynamicPricingBadge;
