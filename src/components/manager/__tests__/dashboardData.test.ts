import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  aggregateRevenueByMonth,
  aggregateTrafficByMonth,
  computeCapacityMetrics,
  currentMonthVn,
  currentQuarterVn,
  currentYearVn,
  dashboardExcelFileName,
  filterPaymentsInRange,
  formatHourRange,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  formatVndCompact,
  formatVnDateTimeShort,
  heatLevel,
  lastDaysRange,
  monthRange,
  paymentMethodLabel,
  paymentTypeLabel,
  quarterRange,
  resolveDailyRevenue,
  resolvePaymentPlate,
  resolveRevenueByMethodInRange,
  resolveRevenueByType,
  slotTypeLabel,
  todayVn,
  topHeatmapPeaks,
  transactionTypeLabel,
  vehicleTypeLabel,
  yearRange,
} from '../dashboardData';
import { sampleDashboard, sampleHeatmap } from './fixtures';

describe('dashboardData', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses Vietnam dates for the range (UTC+7) including default clock arguments', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-27T20:00:00Z'));

    expect(todayVn()).toBe('2026-10-28');
    expect(lastDaysRange(7)).toEqual({ from: '2026-10-22', to: '2026-10-28' });
    expect(lastDaysRange(1)).toEqual({ from: '2026-10-28', to: '2026-10-28' });
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(currentMonthVn()).toBe('2026-10');
    expect(monthRange('2026-10')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(currentMonthVn(new Date('2026-10-31T18:00:00Z'))).toBe('2026-11');
  });

  it('computes full calendar month ranges including leap years and fallbacks', () => {
    const refNow = new Date('2026-11-21T03:00:00Z');
    expect(monthRange('2026-10', refNow)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(monthRange('2026-11', refNow)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange('2026-02', refNow)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2024-02', refNow)).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(monthRange('invalid', refNow)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('formats minutes, hours, payment labels, and VN date-time briefly', () => {
    expect(formatMinutes(95)).toBe('1g 35p');
    expect(formatMinutes(40)).toBe('40p');
    expect(formatMinutes(120)).toBe('2g');
    expect(formatMinutes(null)).toBe('–');
    expect(formatHourRange(23)).toBe('23:00–00:00');
    expect(formatHourRange(null)).toBe('–');
    expect(paymentMethodLabel('Wallet')).toBe('Ví SPACEIN');
    expect(paymentMethodLabel('PayOs')).toBe('PayOS');
    expect(paymentTypeLabel('BookingDeposit')).toBe('Đặt chỗ');
    // 2026-11-19T18:15:00Z -> 20/11 01:15 in UTC+7
    expect(formatVnDateTimeShort('2026-11-19T18:15:00Z')).toBe('20/11 01:15');
    expect(formatVnDateTimeShort('invalid')).toBe('–');
  });

  it('builds ASCII Excel file names for all-time, year, and month scopes', () => {
    const lot = sampleDashboard();
    expect(dashboardExcelFileName(lot, 'all')).toBe('bao-cao-bai-dong-a-quan-1-toan-thoi-gian.xlsx');
    expect(dashboardExcelFileName(lot, 'year', 2025)).toBe('bao-cao-bai-dong-a-quan-1-2025.xlsx');
    expect(dashboardExcelFileName(lot, 'month', 2026, 9)).toBe('bao-cao-bai-dong-a-quan-1-2026-09.xlsx');
  });

  it('formats transaction types, vehicle types, and fallback plates consistently', () => {
    expect(transactionTypeLabel('HourlyBooking', 'BookingDeposit')).toBe('Đặt chỗ theo giờ');
    expect(transactionTypeLabel('ManualHourly', 'SessionFee')).toBe('Theo giờ (NV nhập)');
    expect(transactionTypeLabel('MonthlyRenewal', 'MonthlySubscription')).toBe('Gia hạn vé tháng');
    expect(transactionTypeLabel('', 'MonthlySubscription')).toBe('Vé tháng');
    expect(transactionTypeLabel('', '')).toBe('–');

    expect(vehicleTypeLabel('ev')).toBe('Ô tô · Điện');
    expect(vehicleTypeLabel('hybrid')).toBe('Ô tô · Hybrid');
    expect(vehicleTypeLabel('gas/oil')).toBe('Ô tô · Xăng');
    expect(vehicleTypeLabel('car4')).toBe('Ô tô 4 chỗ');
    expect(vehicleTypeLabel('')).toBe('');

    expect(resolvePaymentPlate({ vehiclePlate: '51A-842.19', orderInfo: 'ignored' })).toBe('51A-842.19');
    expect(resolvePaymentPlate({ vehiclePlate: '', orderInfo: 'Thu thủ công tại cổng ra 51G-661.20 · Ô tô (Xăng)' })).toBe('51G-661.20');
    expect(resolvePaymentPlate({ vehiclePlate: '', orderInfo: 'Không có biển số' })).toBe('–');
    expect(resolvePaymentPlate({ vehiclePlate: null as unknown as string, orderInfo: null as unknown as string })).toBe('–');
  });

  it('formats numbers, percents, short dates, unknown labels, null CSV cells, and empty slug filenames', () => {
    expect(formatNumber(1200)).toBe('1.200');
    expect(formatVnd(20000)).toBe('20.000đ');
    expect(formatPercent(40.6)).toBe('41%');
    expect(formatShortDate('2026-10-27')).toBe('27/10');
    expect(slotTypeLabel('CustomSlot')).toBe('CustomSlot');
    expect(paymentMethodLabel('CustomPay')).toBe('CustomPay');
    expect(paymentTypeLabel('CustomType')).toBe('CustomType');
    expect(transactionTypeLabel('BookingDeposit', null)).toBe('Đặt chỗ');
    expect(transactionTypeLabel('CustomTx', null)).toBe('CustomTx');
    expect(transactionTypeLabel(null, 'CustomPayType')).toBe('CustomPayType');
    expect(vehicleTypeLabel('CustomVehicle')).toBe('CustomVehicle');

    const base = sampleDashboard();
    expect(dashboardExcelFileName({ ...base, lotName: '---' }, 'all')).toBe('bao-cao-bai-do-toan-thoi-gian.xlsx');
    expect(dashboardExcelFileName({ ...base, lotName: '---' }, 'year', 2026)).toBe('bao-cao-bai-do-2026.xlsx');
  });

  it('formats compact VND, resolves daily/type revenue fallbacks, computes capacity, heat levels, and top heatmap peaks', () => {
    expect(formatVndCompact(1_500_000_000)).toBe('1,5tỷ');
    expect(formatVndCompact(2_400_000)).toBe('2,4tr');
    expect(formatVndCompact(250_000)).toBe('250k');
    expect(formatVndCompact(800)).toBe('800đ');

    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(10, 0)).toBe(0);
    expect(heatLevel(2, 10)).toBe(1);
    expect(heatLevel(4, 10)).toBe(2);
    expect(heatLevel(7, 10)).toBe(3);
    expect(heatLevel(10, 10)).toBe(4);

    const hm = sampleHeatmap();
    const peaks = topHeatmapPeaks(hm.weekdayHourly, 2);
    expect(peaks).toHaveLength(2);
    expect(peaks[0]).toMatchObject({ dayOfWeek: 0, dayLabel: 'Thứ 2', hour: 8, checkIns: 8 });
    expect(peaks[1]).toMatchObject({ dayOfWeek: 4, dayLabel: 'Thứ 6', hour: 18, checkIns: 5 });

    // Server-provided breakdown takes priority
    const withServerRev = sampleDashboard({
      heatmap: hm,
      revenue: {
        ...sampleDashboard().revenue!,
        dailyBreakdown: [{ date: '2026-10-26', netRevenue: 120_000, refundedAmount: 0, transactionCount: 2 }],
        byPaymentType: [{ paymentType: 'HourlySession', amount: 120_000, count: 2 }],
      },
    });
    expect(resolveDailyRevenue(withServerRev)).toEqual([{ date: '2026-10-26', netRevenue: 120_000, refundedAmount: 0, transactionCount: 2 }]);
    expect(resolveRevenueByType(withServerRev)).toEqual([{ paymentType: 'HourlySession', amount: 120_000, count: 2 }]);

    // Client fallback aggregation from recentPayments within [fromDate, toDate]
    const fallbackDash = sampleDashboard({
      fromDate: '2026-11-19',
      toDate: '2026-11-21',
      daily: [
        { date: '2026-11-19', checkIns: 2, checkOuts: 1 },
        { date: '2026-11-20', checkIns: 5, checkOuts: 4 },
      ],
      revenue: {
        ...sampleDashboard().revenue!,
        recentPayments: [
          ...sampleDashboard().revenue!.recentPayments,
          {
            id: 'pay-bad-date',
            transactionReference: 'TXN-BAD',
            amount: 50_000,
            refundedAmount: 0,
            paymentMethod: 'Cash',
            paymentType: 'SessionFee',
            orderReferenceId: 'S-BAD',
            paidAtUtc: 'invalid-date',
            orderInfo: '',
            transactionType: '',
          },
          {
            id: 'pay-out',
            transactionReference: 'TXN-OUT',
            amount: 70_000,
            refundedAmount: 0,
            paymentMethod: 'Cash',
            paymentType: '',
            orderReferenceId: 'S-OUT',
            paidAtUtc: '2026-10-01T00:00:00Z',
            orderInfo: '',
            transactionType: '',
          },
        ],
      },
    });
    const dailyFb = resolveDailyRevenue(fallbackDash);
    expect(dailyFb.find((r) => r.date === '2026-11-20')).toEqual({
      date: '2026-11-20',
      netRevenue: 240_000,
      refundedAmount: 10_000,
      transactionCount: 2,
    });
    const typeFb = resolveRevenueByType(fallbackDash);
    expect(typeFb[0].paymentType).toBe('HourlySession');
    expect(typeFb.some((t) => t.paymentType === 'SessionFee')).toBe(true);

    expect(resolveDailyRevenue(sampleDashboard({ revenue: null }))).toEqual([]);
    expect(resolveRevenueByType(sampleDashboard({ revenue: null }))).toEqual([]);

    const cap = computeCapacityMetrics(sampleDashboard());
    expect(cap.usableSlots).toBe(9);
    expect(cap.availabilityRate).toBe(90);
    expect(cap.turnoverRate).toBe(0.67);
    expect(cap.avgRevenuePerTx).toBe(112_500);
    expect(cap.peakDay?.date).toBe('2026-10-27');

    const zeroCap = computeCapacityMetrics(
      sampleDashboard({
        occupancy: { total: 0, available: 0, reserved: 0, occupied: 0, maintenance: 0, unavailable: 0, occupancyRate: 0 },
        daily: [],
        revenue: null,
      })
    );
    expect(zeroCap.availabilityRate).toBe(0);
    expect(zeroCap.turnoverRate).toBe(0);
    expect(zeroCap.avgRevenuePerTx).toBe(0);
  });

  it('computes Vietnam quarters, full years, period-scoped payments/methods, and monthly rollups', () => {
    const refNow = new Date('2026-11-21T03:00:00Z');
    expect(currentQuarterVn(refNow)).toBe('2026-Q4');
    expect(currentYearVn(refNow)).toBe(2026);
    expect(quarterRange('2026-Q1', refNow)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(quarterRange('2024-Q1', refNow)).toEqual({ from: '2024-01-01', to: '2024-03-31' });
    expect(quarterRange('2026-Q2', refNow)).toEqual({ from: '2026-04-01', to: '2026-06-30' });
    expect(quarterRange('2026-Q3', refNow)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
    expect(quarterRange('2026-Q4', refNow)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(quarterRange('invalid', refNow)).toEqual({ from: '2026-10-01', to: '2026-12-31' });

    expect(yearRange(2025, refNow)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(yearRange(1990, refNow)).toEqual({ from: '2026-01-01', to: '2026-12-31' });

    const payments = [
      ...sampleDashboard().revenue!.recentPayments,
      {
        id: 'pay-nov19',
        transactionReference: 'TXN-19',
        amount: 40_000,
        refundedAmount: 0,
        paymentMethod: 'Cash',
        paymentType: 'SessionFee',
        orderReferenceId: 'S-19',
        paidAtUtc: '2026-11-19T05:00:00Z',
        orderInfo: '',
      },
      {
        id: 'pay-custom',
        transactionReference: 'TXN-CUSTOM',
        amount: 25_000,
        refundedAmount: 5_000,
        paymentMethod: 'Momo',
        paymentType: 'SessionFee',
        orderReferenceId: 'S-C',
        paidAtUtc: '2026-11-20T09:00:00Z',
        orderInfo: '',
      },
      {
        id: 'pay-invalid',
        transactionReference: 'TXN-INV',
        amount: 10_000,
        refundedAmount: 0,
        paymentMethod: 'Cash',
        paymentType: 'SessionFee',
        orderReferenceId: 'S-I',
        paidAtUtc: 'not-a-date',
        orderInfo: '',
      },
    ];

    const nov20Only = filterPaymentsInRange(payments, '2026-11-20', '2026-11-20');
    expect(nov20Only.map((p) => p.id)).toEqual(['pay-1', 'pay-2', 'pay-custom']);

    const methodsNov20 = resolveRevenueByMethodInRange(payments, '2026-11-20', '2026-11-20', []);
    expect(methodsNov20).toEqual([
      { method: 'Wallet', amount: 90_000, count: 1 },
      { method: 'PayOs', amount: 150_000, count: 1 },
      { method: 'Vnpay', amount: 0, count: 0 },
      { method: 'Cash', amount: 0, count: 0 },
      { method: 'Momo', amount: 20_000, count: 1 },
    ]);

    const fallbackMethods = [{ method: 'Wallet', amount: 500_000, count: 5 }];
    expect(resolveRevenueByMethodInRange([], '2026-11-01', '2026-11-30', fallbackMethods, 500_000)).toEqual(
      fallbackMethods
    );

    const monthlyTraffic = aggregateTrafficByMonth(
      [
        { date: '2026-01-05', checkIns: 10, checkOuts: 8 },
        { date: '2026-01-20', checkIns: 5, checkOuts: 4 },
        { date: '2026-11-03', checkIns: 12, checkOuts: 11 },
        { date: '2025-01-01', checkIns: 99, checkOuts: 99 },
      ],
      2026
    );
    expect(monthlyTraffic).toHaveLength(12);
    expect(monthlyTraffic[0]).toEqual({ label: 'Thg 1', title: 'Tháng 01/2026', a: 15, b: 12 });
    expect(monthlyTraffic[10]).toEqual({ label: 'Thg 11', title: 'Tháng 11/2026', a: 12, b: 11 });

    const monthlyRevenue = aggregateRevenueByMonth(
      [
        { date: '2026-02-01', netRevenue: 100_000, refundedAmount: 10_000, transactionCount: 2 },
        { date: '2026-02-15', netRevenue: 200_000, refundedAmount: 0, transactionCount: 3 },
        { date: '2025-02-01', netRevenue: 999_000, refundedAmount: 0, transactionCount: 1 },
      ],
      2026
    );
    expect(monthlyRevenue).toHaveLength(12);
    expect(monthlyRevenue[1]).toEqual({
      label: 'Thg 2',
      title: 'Tháng 02/2026',
      netRevenue: 300_000,
      refundedAmount: 10_000,
      transactionCount: 5,
    });
  });
});
