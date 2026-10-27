// Dashboard một bãi cho chủ bãi (Manager): GET /api/v1/manager/parking-lots/{lotId}/dashboard?from=&to=
// Ngày / giờ theo giờ Việt Nam (UTC+7). Lượt vào / ra lấy từ lịch sử trạng thái ô.
// revenue luôn null cho tới khi có module thanh toán (revenueNote giải thích).

import type { LotSlotCounts } from './parking-lot.entity';

export interface HourlyTraffic {
  hour: number; // 0–23
  checkIns: number;
  checkOuts: number;
}

export interface DailyTraffic {
  date: string; // 'yyyy-MM-dd'
  checkIns: number;
  checkOuts: number;
}

export interface FloorOccupancy {
  floorId: string;
  floorNumber: number;
  name: string;
  status: string; // 'Open' | 'Maintenance'
  total: number;
  available: number;
  reserved: number;
  occupied: number;
  maintenance: number;
  unavailable: number;
  occupancyRate: number;
}

export interface SlotTypeUsage {
  slotType: string; // 'Standard' | 'VIP' | 'Handicap' | 'EV' | 'SubscriptionOnly'
  total: number;
  inUse: number;
}

export interface DashboardPricing {
  version: number;
  firstBlockMinutes: number;
  firstBlockPrice: number;
  hourlyPrice: number;
  overnightFee: number;
  monthlyFee: number;
  maxDynamicMultiplier: number;
}

export interface LotDashboard {
  lotId: string;
  lotName: string;
  lotStatus: string;
  fromDate: string;
  toDate: string;
  occupancy: LotSlotCounts;
  checkIns: number;
  checkOuts: number;
  peakHour: number | null;
  peakHourCheckIns: number;
  averageParkingMinutes: number | null;
  hourly: HourlyTraffic[];
  daily: DailyTraffic[];
  floors: FloorOccupancy[];
  slotTypes: SlotTypeUsage[];
  pricing: DashboardPricing | null;
  revenue: unknown | null;
  revenueNote: string;
}
