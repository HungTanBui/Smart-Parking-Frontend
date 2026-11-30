// Dashboard một bãi cho chủ bãi (Manager): GET /api/v1/manager/parking-lots/{lotId}/dashboard?from=&to=
// Ngày / giờ theo giờ Việt Nam (UTC+7). Lượt vào / ra lấy từ lịch sử trạng thái ô.
// revenue tổng hợp từ Payment Service (hoặc null nếu Payment Service chưa phản hồi; revenueNote giải thích).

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
  slotType: string; // 'Standard' | 'EV'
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

export interface RevenueByMethod {
  method: string;
  amount: number;
  count: number;
}

export interface DailyRevenuePoint {
  date: string; // 'yyyy-MM-dd'
  netRevenue: number;
  refundedAmount: number;
  transactionCount: number;
}

export interface RevenueByTypeItem {
  paymentType: string;
  amount: number;
  count: number;
}

export interface DashboardPaymentItem {
  id: string;
  transactionReference: string;
  amount: number;
  refundedAmount: number;
  paymentMethod: string;
  paymentType: string;
  orderReferenceId: string;
  paidAtUtc: string;
  orderInfo: string;
  vehiclePlate?: string;
  vehicleType?: string;
  transactionType?: string;
}

export interface DashboardRevenue {
  totalRevenue: number;
  monthlyRevenue: number;
  dailyRevenue: number;
  rangeRevenue: number;
  totalRefunded: number;
  totalTransactions: number;
  byMethod: RevenueByMethod[];
  recentPayments: DashboardPaymentItem[];
  availableYears?: number[];
  dailyBreakdown?: DailyRevenuePoint[];
  byPaymentType?: RevenueByTypeItem[];
}

export interface WeekdayHeatmapRow {
  dayOfWeek: number; // 0 = Thứ 2 .. 6 = Chủ nhật
  hourlyCheckIns: number[]; // 24 giờ (0–23, giờ VN)
}

export interface ZoneHeatmapItem {
  zoneId: string;
  floorId: string;
  zoneCode: string;
  zoneName: string;
  total: number;
  available: number;
  reserved: number;
  occupied: number;
  maintenance: number;
  unavailable: number;
  occupancyRate: number;
  checkIns: number;
}

export interface SlotHeatmapItem {
  slotId: string;
  floorId: string;
  zoneId: string;
  slotCode: string;
  status: string;
  slotType: string;
  isNearElevator: boolean;
  row?: number | null;
  col?: number | null;
  checkIns: number;
}

export interface DashboardHeatmap {
  weekdayHourly: WeekdayHeatmapRow[];
  zones: ZoneHeatmapItem[];
  slots: SlotHeatmapItem[];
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
  revenue: DashboardRevenue | null;
  revenueNote: string;
  availableReportYears?: number[];
  heatmap?: DashboardHeatmap | null;
}
