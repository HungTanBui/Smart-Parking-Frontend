import { useEffect, useState } from 'react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import type { DynamicPricingStatus, PeakWindow } from '@/domain/entities/pricing-policy.entity';
import { activeWindowAt, ALL_DAYS, WEEKDAYS } from '@/components/admin/peakSchedule';
import { surchargePercent } from '@/services/api/pricing.types';

/** The backend refreshes the nearly-full state every minute, and peak windows start on the minute. */
export const DYNAMIC_PRICING_POLL_MS = 60_000;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dynamic pricing in force for a lot, checked again every minute while the tab is visible; a check skipped while
 * hidden runs as soon as the tab is visible again. Anything that is not a lot id (demo codes such as 'lot-outdoor') gives null without calling the API.
 */
export function useDynamicPricing(lotId?: string | null): DynamicPricingStatus | null {
  // Keyed by lot so an answer for the previous lot never shows for the next one
  const [loaded, setLoaded] = useState<{ lotId: string; status: DynamicPricingStatus | null } | null>(null);

  useEffect(() => {
    if (!lotId || !GUID.test(lotId)) return;

    let cancelled = false;
    // A check skipped while the tab was hidden; only that one is caught up when it shows again,
    // so switching tabs back and forth does not call the API each time
    let missed = false;
    const load = () => {
      if (document.visibilityState === 'hidden') {
        missed = true;
        return;
      }
      missed = false;
      ParkingLotService.getDynamicPricing(lotId).then((status) => {
        if (cancelled) return;
        // A failed check (null) keeps the last answer for this lot: it says nothing about the price
        setLoaded((prev) => (status === null && prev?.lotId === lotId ? prev : { lotId, status }));
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && missed) load();
    };

    load();
    const timer = window.setInterval(load, DYNAMIC_PRICING_POLL_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lotId]);

  return loaded && loaded.lotId === lotId ? loaded.status : null;
}

/** True when a car entering now pays more than the normal price. */
export const isSurcharged = (status: DynamicPricingStatus | null): status is DynamicPricingStatus =>
  !!status?.active && status.multiplier > 1;

// Same defaults as the backend tariff, for an older API that does not send them
export const DEFAULT_PEAK_MULTIPLIER = 1.2;
export const DEFAULT_OCCUPANCY_MULTIPLIER = 1.3;

/** Vietnam weekday (1 = Monday … 7 = Sunday) and "HH:mm" now, whatever the device time zone. */
export const vietnamNow = () => {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const day = vn.getUTCDay() === 0 ? 7 : vn.getUTCDay();
  const time = `${String(vn.getUTCHours()).padStart(2, '0')}:${String(vn.getUTCMinutes()).padStart(2, '0')}`;
  return { day, time };
};

/** Weekly schedule of the status; older backends only send the two legacy windows and the weekdays flag. */
const statusPeakWindows = (status: DynamicPricingStatus): PeakWindow[] => {
  if (status.peakWindows) return status.peakWindows;
  const days = status.peakWeekdaysOnly === false ? ALL_DAYS : WEEKDAYS;
  const windows: PeakWindow[] = [];
  if (status.peakStart && status.peakEnd) windows.push({ start: status.peakStart, end: status.peakEnd, days });
  if (status.secondPeakStart && status.secondPeakEnd) windows.push({ start: status.secondPeakStart, end: status.secondPeakEnd, days });
  return windows;
};

/** "+20%" of a multiplier. */
export const formatSurchargePercent = (multiplier: number) => `+${surchargePercent(multiplier)}%`;

/**
 * Peak window in force now and its capped multiplier; the shared multiplier when no window matches
 * (the whole-price one when no other case applies). One place so the notice and its title never disagree.
 */
export const currentPeakSegment = (status: DynamicPricingStatus): { window?: PeakWindow; multiplier: number } => {
  const cap = status.maxDynamicMultiplier ?? status.multiplier;
  const fullActive = status.reason === 'HighOccupancy' || status.reason === 'PeakHourAndHighOccupancy';
  const shared = status.peakMultiplier ?? DEFAULT_PEAK_MULTIPLIER;
  const windows = statusPeakWindows(status);
  const { day, time } = vietnamNow();
  const segment = activeWindowAt(windows, day, time, shared);
  return {
    window: segment ? windows[segment.windowIndex] : undefined,
    multiplier: Math.min(segment?.multiplier ?? (fullActive ? shared : status.multiplier), cap),
  };
};

/**
 * What a car entering now pays on top of the normal price, in plain words (US-6.2, time-segmented rule):
 * the peak surcharge only covers the time parked inside the window, the nearly-full one covers the whole stay.
 * @param status Dynamic pricing in force.
 * @returns e.g. "Giờ cao điểm: +20% cho thời gian gửi trong 17:00–19:00", "+30% cả lượt khi bãi gần đầy", or both.
 */
export const describeSurcharge = (status: DynamicPricingStatus): string => {
  const cap = status.maxDynamicMultiplier ?? status.multiplier;
  const peakActive = status.reason === 'PeakHour' || status.reason === 'PeakHourAndHighOccupancy';
  const fullActive = status.reason === 'HighOccupancy' || status.reason === 'PeakHourAndHighOccupancy';
  const parts: string[] = [];
  if (peakActive) {
    const { window, multiplier } = currentPeakSegment(status);
    const hours = window ? `${window.start}–${window.end}` : 'khung giờ cao điểm';
    parts.push(`Giờ cao điểm: ${formatSurchargePercent(multiplier)} cho thời gian gửi trong ${hours}`);
  }
  if (fullActive) {
    const full = Math.min(status.occupancyMultiplier ?? DEFAULT_OCCUPANCY_MULTIPLIER, cap);
    parts.push(`${formatSurchargePercent(full)} cả lượt khi bãi gần đầy`);
  }
  return parts.length > 0 ? parts.join(' · ') : `${formatSurchargePercent(status.multiplier)} phí gửi xe`;
};
