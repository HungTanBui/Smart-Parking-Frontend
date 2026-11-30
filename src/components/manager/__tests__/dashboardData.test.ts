import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  currentMonthVn,
  dashboardExcelFileName,
  formatHourRange,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  formatVnDateTimeShort,
  lastDaysRange,
  monthRange,
  paymentMethodLabel,
  paymentTypeLabel,
  resolvePaymentPlate,
  slotTypeLabel,
  todayVn,
  transactionTypeLabel,
  vehicleTypeLabel,
} from '../dashboardData';
import { sampleDashboard } from './fixtures';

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
});
