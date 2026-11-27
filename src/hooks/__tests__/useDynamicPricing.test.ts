import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  currentPeakSegment,
  DEFAULT_PEAK_MULTIPLIER,
  describeSurcharge,
  DYNAMIC_PRICING_POLL_MS,
  formatSurchargePercent,
  isSurcharged,
  useDynamicPricing,
} from '../useDynamicPricing';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import type { DynamicPricingStatus } from '@/domain/entities/pricing-policy.entity';

const LOT_GUID_A = '11111111-1111-1111-1111-111111111111';
const LOT_GUID_B = '22222222-2222-2222-2222-222222222222';

const makeStatus = (overrides: Partial<DynamicPricingStatus> = {}): DynamicPricingStatus => ({
  active: true,
  multiplier: 1.2,
  reason: 'PeakHour',
  peakStart: '07:00',
  peakEnd: '09:00',
  occupancyRate: 0.5,
  ...overrides,
});

describe('useDynamicPricing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('skips API calls for empty or non-GUID lot codes', () => {
    const spy = vi.spyOn(ParkingLotService, 'getDynamicPricing');
    const { result: r1 } = renderHook(() => useDynamicPricing(undefined));
    const { result: r2 } = renderHook(() => useDynamicPricing('lot-outdoor'));

    expect(r1.current).toBeNull();
    expect(r2.current).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('polls dynamic pricing every minute, preserves previous status on null failure, and catches up missed hidden checks', async () => {
    const status1 = makeStatus({ multiplier: 1.2 });
    const status2 = makeStatus({ multiplier: 1.35 });
    const spy = vi
      .spyOn(ParkingLotService, 'getDynamicPricing')
      .mockResolvedValueOnce(status1)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(status2);

    const { result, rerender, unmount } = renderHook(
      ({ lotId }) => useDynamicPricing(lotId),
      { initialProps: { lotId: LOT_GUID_A } }
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current).toEqual(status1);
    expect(spy).toHaveBeenCalledTimes(1);

    // Null check result preserves previous status for same lot
    await act(async () => {
      vi.advanceTimersByTime(DYNAMIC_PRICING_POLL_MS);
      await Promise.resolve();
    });
    expect(result.current).toEqual(status1);
    expect(spy).toHaveBeenCalledTimes(2);

    // While hidden, poll is deferred until tab becomes visible again
    let visState: DocumentVisibilityState = 'hidden';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visState,
    });

    act(() => {
      vi.advanceTimersByTime(DYNAMIC_PRICING_POLL_MS);
    });
    expect(spy).toHaveBeenCalledTimes(2);

    visState = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual(status2);

    // Another visibilitychange with no missed poll does not re-fetch
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(spy).toHaveBeenCalledTimes(3);

    // Changing lotId hides previous lot's answer immediately and ignores cancelled responses
    let resolveB: (s: DynamicPricingStatus | null) => void = () => {};
    spy.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveB = res;
        })
    );
    rerender({ lotId: LOT_GUID_B });
    expect(result.current).toBeNull();

    unmount();
    await act(async () => {
      resolveB(status1);
      await Promise.resolve();
    });
  });

  it('computes surcharge predicates, legacy/explicit peak windows, caps, and Vietnamese descriptions', () => {
    expect(DEFAULT_PEAK_MULTIPLIER).toBe(1.2);
    expect(isSurcharged(null)).toBe(false);
    expect(isSurcharged(makeStatus({ active: false, multiplier: 1.3 }))).toBe(false);
    expect(isSurcharged(makeStatus({ active: true, multiplier: 1.0 }))).toBe(false);
    expect(isSurcharged(makeStatus({ active: true, multiplier: 1.2 }))).toBe(true);
    expect(formatSurchargePercent(1.25)).toBe('+25%');

    // Non-PeakHour reason
    expect(describeSurcharge(makeStatus({ reason: 'HighOccupancy' as any, multiplier: 1.15 }))).toBe(
      '+15% phí gửi xe'
    );

    // Pin to Monday 17:30 Vietnam time (2026-11-23T10:30:00Z)
    vi.setSystemTime(new Date('2026-11-23T10:30:00Z'));

    const withWindows = makeStatus({
      multiplier: 1.5,
      maxDynamicMultiplier: 1.3,
      peakWindows: [{ start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5], multiplier: 1.5 }],
    });
    expect(currentPeakSegment(withWindows)).toEqual({
      window: withWindows.peakWindows![0],
      multiplier: 1.3,
    });
    expect(describeSurcharge(withWindows)).toBe(
      'Giờ cao điểm: +30% cho thời gian gửi trong 17:00–19:00'
    );

    // Legacy two-window fallback on Sunday 08:30 Vietnam time (2026-11-22T01:30:00Z -> UTCDay 0 -> day 7)
    vi.setSystemTime(new Date('2026-11-22T01:30:00Z'));
    const sundayAllDays = makeStatus({
      multiplier: 1.2,
      peakWeekdaysOnly: false,
      peakStart: '07:00',
      peakEnd: '09:00',
      secondPeakStart: '17:00',
      secondPeakEnd: '19:00',
    });
    expect(describeSurcharge(sundayAllDays)).toBe(
      'Giờ cao điểm: +20% cho thời gian gửi trong 07:00–09:00'
    );

    // Weekdays-only on Sunday matches no window -> fallback text
    const sundayWeekdaysOnly = makeStatus({
      multiplier: 1.2,
      peakStart: '07:00',
      peakEnd: '09:00',
    });
    expect(describeSurcharge(sundayWeekdaysOnly)).toBe(
      'Giờ cao điểm: +20% cho thời gian gửi trong khung giờ cao điểm'
    );
  });
});
