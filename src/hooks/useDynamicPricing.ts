import { useEffect, useState } from 'react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import type { DynamicPricingStatus } from '@/domain/entities/pricing-policy.entity';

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

export const formatMultiplier = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
