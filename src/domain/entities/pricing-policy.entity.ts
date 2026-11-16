// Bảng giá dịch vụ bãi đỗ (LotPricingPolicy)

/**
 * One window of the weekly peak-hour schedule, Vietnam time.
 * days: ISO numbers of the days the window starts on, 1 = Monday … 7 = Sunday.
 * An end before the start crosses midnight (the window belongs to the day it starts).
 * multiplier: null/undefined uses the tariff's shared peakMultiplier.
 */
export interface PeakWindow {
  start: string; // 'HH:mm'
  end: string; // 'HH:mm', exclusive
  days: number[];
  multiplier?: number | null;
}
// Đồng bộ với Entity Framework: SmartParking.Parking.Domain.Entities.LotPricingPolicy

export interface LotPricingPolicy {
  id: string;
  parkingLotId: string;
  version: number;
  effectiveFrom: string; // ISO UTC
  isCurrent?: boolean;
  isScheduled?: boolean;
  currency?: string; // 'VND'
  graceMinutes: number; // Mặc định 15
  roundingMinutes: number; // Mặc định 15
  firstBlockMinutes: number; // Mặc định 90
  firstBlockPrice: number; // VNĐ, mặc định 30000
  hourlyPrice: number; // VNĐ/h (Ô tô), mặc định 10000
  extendedBlockMinutes: number; // Mặc định 720 (12h)
  extendedBlockPrice: number; // VNĐ, mặc định 75000
  overnightFee: number; // VNĐ (Ô tô), mặc định 50000
  overnightStart: string; // 'HH:mm', mặc định '22:00'
  overnightEnd: string; // 'HH:mm', mặc định '06:00'
  monthlyFee: number; // VNĐ, mặc định 1600000
  maxDynamicMultiplier: number; // Cap of every dynamic multiplier, default 1.50
  // Dynamic pricing US-6.2 / SRS 3.5.2 (optional: older backends do not send them)
  peakStart?: string; // 'HH:mm' Vietnam time, first peak window, default '07:00'
  peakEnd?: string; // default '09:00'
  secondPeakStart?: string | null; // second peak window, null = none; default '17:00'
  secondPeakEnd?: string | null; // default '19:00'
  peakWeekdaysOnly?: boolean; // peak hours Monday to Friday only, default true
  peakMultiplier?: number; // default 1.2
  occupancyMultiplier?: number; // default 1.3
  occupancyThresholdPercent?: number; // % of usable slots in use that raises the price, 70–95, default 85 (released at threshold − 5)
  createdAt?: string;
  createdBy?: string | null;
  /** Weekly peak schedule (older backends do not send it: derive it from the two legacy windows). */
  peakWindows?: PeakWindow[];
}

export type DynamicPricingReason = 'None' | 'PeakHour' | 'HighOccupancy' | 'PeakHourAndHighOccupancy';

// GET /parking-lots/{lotId}/dynamic-pricing: whether a car entering now pays the dynamic price (US-6.2)
export interface DynamicPricingStatus {
  active: boolean;
  multiplier: number;
  reason: DynamicPricingReason;
  peakStart: string; // 'HH:mm' Vietnam time
  peakEnd: string;
  occupancyRate: number; // % of usable slots occupied or reserved, one decimal
  occupancyThresholdPercent?: number; // fuller than this = nearly full
  secondPeakStart?: string | null;
  secondPeakEnd?: string | null;
  peakWeekdaysOnly?: boolean;
  peakMultiplier?: number; // applied in a peak window
  occupancyMultiplier?: number; // applied while nearly full
  maxDynamicMultiplier?: number; // cap when both apply
  peakWindows?: PeakWindow[]; // whole weekly schedule
  todayPeakWindows?: PeakWindow[]; // windows that start today (Vietnam calendar)
}

export interface UpdatePricingRequest {
  effectiveFrom?: string | null; // ISO UTC hoặc null (áp dụng ngay)
  graceMinutes?: number;
  roundingMinutes?: number;
  firstBlockMinutes?: number;
  firstBlockPrice?: number;
  hourlyPrice?: number;
  extendedBlockMinutes?: number;
  extendedBlockPrice?: number;
  overnightFee?: number;
  overnightStart?: string;
  overnightEnd?: string;
  monthlyFee?: number;
  maxDynamicMultiplier?: number;
  peakMultiplier?: number;
  occupancyMultiplier?: number;
  occupancyThresholdPercent?: number;
  /** Replaces the whole weekly schedule (max 10 windows, [] = no peak hours) and wins over the legacy peak fields. */
  peakWindows?: PeakWindow[];
}
