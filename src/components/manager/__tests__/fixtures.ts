import type { DashboardRevenue, LotDashboard } from '@/domain/entities/lot-dashboard.entity';

export const sampleRevenue = (overrides?: Partial<DashboardRevenue>): DashboardRevenue => ({
  totalRevenue: 450000,
  monthlyRevenue: 250000,
  dailyRevenue: 90000,
  rangeRevenue: 250000,
  totalRefunded: 20000,
  totalTransactions: 4,
  byMethod: [
    { method: 'Wallet', amount: 200000, count: 2 },
    { method: 'PayOs', amount: 150000, count: 1 },
    { method: 'Cash', amount: 100000, count: 1 },
    { method: 'Vnpay', amount: 0, count: 0 },
  ],
  recentPayments: [
    {
      id: 'pay-1',
      transactionReference: 'TXN-20261120-01',
      amount: 100000,
      refundedAmount: 10000,
      paymentMethod: 'Wallet',
      paymentType: 'BookingDeposit',
      orderReferenceId: 'RES-101',
      paidAtUtc: '2026-11-20T03:30:00Z',
      orderInfo: 'Đặt chỗ G-A01',
    },
    {
      id: 'pay-2',
      transactionReference: 'TXN-20261120-02',
      amount: 150000,
      refundedAmount: 0,
      paymentMethod: 'PayOs',
      paymentType: 'SessionFee',
      orderReferenceId: 'SES-202',
      paidAtUtc: '2026-11-19T18:15:00Z',
      orderInfo: 'Phí gửi xe 51A-12345',
    },
  ],
  ...overrides,
});

export const sampleDashboard = (overrides?: Partial<LotDashboard>): LotDashboard => ({
  lotId: 'lot-1',
  lotName: 'Bãi Đông Á, "Quận 1"',
  lotStatus: 'Open',
  fromDate: '2026-10-21',
  toDate: '2026-10-27',
  occupancy: { total: 10, available: 5, reserved: 1, occupied: 3, maintenance: 1, unavailable: 0, occupancyRate: 40 },
  checkIns: 12,
  checkOuts: 9,
  peakHour: 8,
  peakHourCheckIns: 4,
  averageParkingMinutes: 95,
  hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, checkIns: hour === 8 ? 4 : 0, checkOuts: hour === 17 ? 3 : 0 })),
  daily: [
    { date: '2026-10-26', checkIns: 5, checkOuts: 4 },
    { date: '2026-10-27', checkIns: 7, checkOuts: 5 },
  ],
  floors: [
    { floorId: 'f1', floorNumber: 1, name: 'Tầng 1', status: 'Open', total: 6, available: 3, reserved: 1, occupied: 2, maintenance: 0, unavailable: 0, occupancyRate: 50 },
    { floorId: 'f2', floorNumber: 2, name: 'Tầng 2', status: 'Maintenance', total: 4, available: 2, reserved: 0, occupied: 1, maintenance: 1, unavailable: 0, occupancyRate: 25 },
  ],
  slotTypes: [
    { slotType: 'Standard', total: 8, inUse: 3 },
    { slotType: 'EV', total: 2, inUse: 1 },
  ],
  pricing: { version: 2, firstBlockMinutes: 60, firstBlockPrice: 20000, hourlyPrice: 10000, overnightFee: 50000, monthlyFee: 1500000, maxDynamicMultiplier: 1.5 },
  revenue: sampleRevenue(),
  revenueNote: 'Doanh thu được tổng hợp trực tiếp từ Payment Service (đã trừ hoàn tiền).',
  ...overrides,
});
