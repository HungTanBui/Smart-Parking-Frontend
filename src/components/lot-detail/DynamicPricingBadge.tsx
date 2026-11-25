import React from 'react';
import { TrendingUp } from 'lucide-react';
import { describeSurcharge, isSurcharged, useDynamicPricing } from '@/hooks/useDynamicPricing';

interface DynamicPricingBadgeProps {
  /** Lot id (Guid); anything else shows nothing. */
  lotId?: string | null;
}

/** Small surcharge tag for lot lists (US-6.2); the lot page explains the cases and asks to confirm. */
const DynamicPricingBadge: React.FC<DynamicPricingBadgeProps> = ({ lotId }) => {
  const status = useDynamicPricing(lotId);
  if (!isSurcharged(status)) return null;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--warning-card-border)] bg-[var(--warning-card-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--warning-card-title)]"
      title="Chỉ phần thời gian gửi trong khung giờ cao điểm bị tính thêm. Mở bãi để xem chi tiết."
    >
      <TrendingUp className="size-3" aria-hidden="true" />
      {describeSurcharge(status)}
    </span>
  );
};

export default DynamicPricingBadge;
