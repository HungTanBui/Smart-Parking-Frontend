import { describe, expect, it } from 'vitest';
import { formatOnDutySince, normalizeSearch, staffInitials } from '../staffFormat';

describe('staffFormat', () => {
  it('shows on-duty times in Vietnam time (UTC+7), 24-hour, like the admin staff page', () => {
    expect(formatOnDutySince('2026-10-28T08:14:00Z')).toBe('28/10/2026 15:14');
    // 20:05 UTC is already the next day in Vietnam
    expect(formatOnDutySince('2026-10-27T20:05:00Z')).toBe('28/10/2026 03:05');
  });

  it('builds avatar initials from the first and last word', () => {
    expect(staffInitials('Nguyễn Văn An')).toBe('NA');
    expect(staffInitials('An')).toBe('AN');
    expect(staffInitials('  ')).toBe('?');
    expect(staffInitials(null)).toBe('?');
  });

  it('normalizes search text without accents or case', () => {
    expect(normalizeSearch('  Đặng Bình  ')).toBe('dang binh');
    expect(normalizeSearch('NGUYỄN')).toBe('nguyen');
  });
});
