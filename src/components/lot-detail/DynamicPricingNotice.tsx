import React, { useEffect, useRef, useState } from 'react';
import { Clock, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import type { DynamicPricingStatus } from '@/domain/entities/pricing-policy.entity';
import {
  currentPeakSegment,
  describeSurcharge,
  formatSurchargePercent,
  isSurcharged,
  useDynamicPricing,
} from '@/hooks/useDynamicPricing';

interface DynamicPricingNoticeProps {
  /** Lot id (Guid). Anything else (demo codes such as 'lot-outdoor') shows nothing. */
  lotId?: string | null;
}

const peakWindowsText = (status: DynamicPricingStatus) => {
  // Newer backends send today's windows of the weekly schedule; older ones the two legacy windows
  if (status.todayPeakWindows) {
    const times = status.todayPeakWindows.map((w) => `${w.start} – ${w.end}`);
    return times.length > 0 ? `${times.join(', ')} hôm nay` : 'Theo lịch giờ cao điểm của bãi';
  }
  const windows = [`${status.peakStart} – ${status.peakEnd}`];
  if (status.secondPeakStart && status.secondPeakEnd) windows.push(`${status.secondPeakStart} – ${status.secondPeakEnd}`);
  return `${windows.join(', ')} (${status.peakWeekdaysOnly ? 'thứ 2 – thứ 6' : 'mọi ngày'})`;
};

interface PricingCase {
  key: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  effect: string;
}

/** Only the cases raising the price right now (peak hours is the only one since the occupancy surcharge was removed). */
const activeCases = (status: DynamicPricingStatus): PricingCase[] => {
  const peak = currentPeakSegment(status).multiplier;
  const cases: PricingCase[] = [];

  if (status.reason === 'PeakHour') {
    cases.push({
      key: 'peak',
      icon: <Clock className="size-5 shrink-0" aria-hidden="true" />,
      title: 'Đang trong giờ cao điểm',
      detail: peakWindowsText(status),
      effect: formatSurchargePercent(peak),
    });
  }
  return cases;
};

/**
 * Warning shown to a customer viewing a lot whenever its dynamic price starts or changes (US-6.2). It lists the
 * cases raising the price right now and closes only with "Xác nhận". The lot is checked
 * again every minute; a new or different surcharge asks again, and a return to the normal price shows a short toast.
 */
const DynamicPricingNotice: React.FC<DynamicPricingNoticeProps> = ({ lotId }) => {
  const status = useDynamicPricing(lotId);
  const surcharge = isSurcharged(status) ? `${lotId}|${status.multiplier}|${status.reason}` : null;
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const previous = useRef<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // null = no answer yet or the request failed: neither means the price went back to normal
    if (!status) return;
    // Only a surcharge seen on this same lot can end; moving to another lot is not a price change
    if (previous.current?.startsWith(`${lotId}|`) && !surcharge) {
      toast.info('Bãi đã trở lại giá thường.', { duration: 5000 });
      // The next surcharge is a new one and must be confirmed again
      setConfirmed(null);
    }
    previous.current = surcharge;
  }, [lotId, status, surcharge]);

  const visible = surcharge !== null && surcharge !== confirmed;

  useEffect(() => {
    if (visible) buttonRef.current?.focus();
  }, [visible]);

  if (!visible || !isSurcharged(status)) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      data-lenis-prevent
      // Clicking the backdrop must not move focus to the page behind
      onMouseDown={(e) => e.preventDefault()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dynamic-pricing-title"
        aria-describedby="dynamic-pricing-desc"
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-[var(--warning-card-border)] bg-[var(--bg-surface)] p-6 shadow-2xl sm:p-8"
        // Escape must not close it and Tab must not reach the page behind: the customer has to confirm
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.stopPropagation();
          if (e.key === 'Tab') {
            e.preventDefault();
            buttonRef.current?.focus();
          }
        }}
      >
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-[var(--warning-card-bg)]">
          <TrendingUp className="size-9 text-[var(--warning-card-title)]" aria-hidden="true" />
        </div>

        <h2
          id="dynamic-pricing-title"
          className="text-center text-2xl font-extrabold leading-tight text-[var(--warning-card-title)] sm:text-3xl"
        >
          {describeSurcharge(status)}
        </h2>

        <ul className="mt-5 space-y-2">
          {activeCases(status).map((item) => (
            <li
              key={item.key}
              data-testid={`pricing-case-${item.key}`}
              className="flex items-start gap-3 rounded-xl border border-[var(--warning-card-border)] bg-[var(--warning-card-bg)] px-4 py-3 text-[var(--warning-card-text)]"
            >
              <span className="mt-0.5">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{item.title}</span>
                <span className="mt-0.5 block text-sm">{item.detail}</span>
              </span>
              <span className="shrink-0 font-bold">{item.effect}</span>
            </li>
          ))}
        </ul>

        <p id="dynamic-pricing-desc" className="mt-5 text-center text-sm leading-relaxed text-[var(--text-muted)]">
          Chỉ phần thời gian gửi trong khung giờ cao điểm bị tính thêm; phí qua đêm không đổi. Bãi đầy hay vắng không làm
          đổi giá.
        </p>

        <button
          ref={buttonRef}
          type="button"
          onClick={() => setConfirmed(surcharge)}
          className="mt-6 w-full rounded-xl bg-[var(--primary)] py-3.5 text-base font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
        >
          Xác nhận
        </button>
      </div>
    </div>
  );
};

export default DynamicPricingNotice;
