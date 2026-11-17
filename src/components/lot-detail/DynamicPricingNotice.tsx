import React, { useEffect, useRef, useState } from 'react';
import { Clock, Layers, ParkingSquare, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import type { DynamicPricingStatus } from '@/domain/entities/pricing-policy.entity';
import { formatMultiplier, isSurcharged, useDynamicPricing } from '@/hooks/useDynamicPricing';
import { activeWindowAt } from '@/components/admin/peakSchedule';

interface DynamicPricingNoticeProps {
  /** Lot id (Guid). Anything else (demo codes such as 'lot-outdoor') shows nothing. */
  lotId?: string | null;
}

// Released this many points below the threshold (backend DynamicPricingPolicy.HysteresisPoints)
const HYSTERESIS_POINTS = 5;

// Same defaults as the backend tariff, for an older API that does not send them
const DEFAULT_PEAK_MULTIPLIER = 1.2;
const DEFAULT_OCCUPANCY_MULTIPLIER = 1.3;
const DEFAULT_THRESHOLD = 85;

const formatPercent = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** Vietnam weekday (1 = Monday … 7 = Sunday) and "HH:mm" now, whatever the device time zone. */
const vietnamNow = () => {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const day = vn.getUTCDay() === 0 ? 7 : vn.getUTCDay();
  const time = `${String(vn.getUTCHours()).padStart(2, '0')}:${String(vn.getUTCMinutes()).padStart(2, '0')}`;
  return { day, time };
};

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

/** Multiplier of the peak window in force now (windows may have their own); the shared one otherwise. */
const currentPeakMultiplier = (status: DynamicPricingStatus) => {
  const shared = status.peakMultiplier ?? DEFAULT_PEAK_MULTIPLIER;
  if (!status.peakWindows) return shared;
  const { day, time } = vietnamNow();
  return activeWindowAt(status.peakWindows, day, time, shared)?.multiplier ?? shared;
};

interface PricingCase {
  key: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  effect: string;
}

/** Only the cases raising the price right now; the customer does not need the ones that do not apply. */
const activeCases = (status: DynamicPricingStatus): PricingCase[] => {
  const cap = status.maxDynamicMultiplier ?? status.multiplier;
  const peak = Math.min(currentPeakMultiplier(status), cap);
  const full = Math.min(status.occupancyMultiplier ?? DEFAULT_OCCUPANCY_MULTIPLIER, cap);
  const threshold = status.occupancyThresholdPercent ?? DEFAULT_THRESHOLD;
  const peakActive = status.reason === 'PeakHour' || status.reason === 'PeakHourAndHighOccupancy';
  const fullActive = status.reason === 'HighOccupancy' || status.reason === 'PeakHourAndHighOccupancy';
  const cases: PricingCase[] = [];

  if (peakActive) {
    cases.push({
      key: 'peak',
      icon: <Clock className="size-5 shrink-0" aria-hidden="true" />,
      title: 'Đang trong giờ cao điểm',
      detail: peakWindowsText(status),
      effect: `×${formatMultiplier(peak)}`,
    });
  }
  if (fullActive) {
    cases.push({
      key: 'full',
      icon: <ParkingSquare className="size-5 shrink-0" aria-hidden="true" />,
      title: 'Bãi gần đầy',
      detail:
        `${formatPercent(status.occupancyRate)}% chỗ đã có xe (trên ${threshold}%), ` +
        `về giá thường khi còn từ ${threshold - HYSTERESIS_POINTS}% trở xuống`,
      effect: `×${formatMultiplier(full)}`,
    });
  }
  if (peakActive && fullActive) {
    cases.push({
      key: 'both',
      icon: <Layers className="size-5 shrink-0" aria-hidden="true" />,
      title: 'Cả hai cùng lúc',
      detail: `Lấy mức cao hơn, tối đa ×${formatMultiplier(cap)}`,
      effect: `×${formatMultiplier(status.multiplier)}`,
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

  const multiplier = formatMultiplier(status.multiplier);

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
          Bãi đang tăng giá ×{multiplier}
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
          Xe vào bãi lúc này sẽ tính phí gửi theo giờ ×{multiplier}. Phí qua đêm không đổi. Mức giá được chốt khi xe vào
          bãi và giữ nguyên tới lúc ra.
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
