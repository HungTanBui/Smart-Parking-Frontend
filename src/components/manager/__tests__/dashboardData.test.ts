import { describe, expect, it } from 'vitest';
import {
  addDays,
  dashboardCsvFileName,
  dashboardToCsv,
  formatHourRange,
  formatMinutes,
  lastDaysRange,
  todayVn,
} from '../dashboardData';
import { sampleDashboard } from './fixtures';

describe('dashboardData', () => {
  it('uses Vietnam dates for the range (UTC+7)', () => {
    // 20:00 UTC on 27/10 is already 28/10 in Vietnam
    const now = new Date('2026-10-27T20:00:00Z');
    expect(todayVn(now)).toBe('2026-10-28');
    expect(lastDaysRange(7, now)).toEqual({ from: '2026-10-22', to: '2026-10-28' });
    expect(lastDaysRange(1, now)).toEqual({ from: '2026-10-28', to: '2026-10-28' });
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formats minutes and hours briefly', () => {
    expect(formatMinutes(95)).toBe('1g 35p');
    expect(formatMinutes(40)).toBe('40p');
    expect(formatMinutes(120)).toBe('2g');
    expect(formatMinutes(null)).toBe('–');
    expect(formatHourRange(23)).toBe('23:00–00:00');
    expect(formatHourRange(null)).toBe('–');
  });

  it('exports every table to CSV with a BOM, escaping commas and quotes', () => {
    const csv = dashboardToCsv(sampleDashboard());
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Bãi,"Bãi Đông Á, ""Quận 1"""');
    expect(lines).toContain('Lượt vào,12');
    expect(lines).toContain('Doanh thu,Chờ module thanh toán');
    expect(lines).toContain('08:00–09:00,4,0');
    expect(lines).toContain('2026-10-27,7,5');
    expect(lines).toContain('Tầng 2,4,2,1,0,1,0,25');
    expect(lines).toContain('Sạc điện (EV),2,1');
  });

  it('builds an ASCII file name', () => {
    expect(dashboardCsvFileName(sampleDashboard())).toBe('dashboard-bai-dong-a-quan-1-2026-10-21-2026-10-27.csv');
  });
});
