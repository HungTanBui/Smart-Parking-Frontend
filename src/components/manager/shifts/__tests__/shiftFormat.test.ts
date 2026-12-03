import { describe, expect, it, vi } from 'vitest';
import * as f from '../shiftFormat';

describe('shift formatting', () => {
  it('formats Vietnam dates, times and overnight assignments', () => {
    const a = {
      startsAt: '2026-11-16T15:00:00Z',
      endsAt: '2026-11-16T23:00:00Z',
      breakStartsAt: '2026-11-16T17:00:00Z',
      breakEndsAt: '2026-11-16T17:30:00Z',
      breakMinutes: 30,
    };
    expect(f.formatTime(null)).toBe('—');
    expect(f.assignmentHoursLabel(a)).toBe('22:00–06:00 (+1)');
    expect(f.assignmentBreakLabel(a)).toBe('nghỉ 00:00–00:30');
    expect(f.assignmentBreakLabel({})).toBeNull();
    expect(f.formatDateTime(a.startsAt)).toBe('16/11/2026 22:00');
    expect(f.formatDate('2026-11-16')).toBe('16/11/2026');
    expect(f.isoToVnInput(a.startsAt)).toBe('2026-11-16T22:00');
    expect(f.isoToVnInput(null)).toBe('');
    expect(f.vnInputToIso('2026-11-16T22:00')).toBe(a.startsAt.replace('Z', '.000Z'));
    expect(f.vnInputToIso('')).toBeNull();
    expect(f.assignmentPaidMinutes(a)).toBe(450);
    expect(f.assignmentPaidMinutes({ ...a, breakMinutes: 600 })).toBe(0);
  });
  it('calculates weeks, month boundaries and range errors', () => {
    expect(f.weekdayDateLabel('2026-11-16')).toBe('T2 16/11');
    expect(f.mondayOf('2026-11-22')).toBe('2026-11-16');
    expect(f.weekDates('2026-11-16')).toHaveLength(7);
    expect(f.currentMonday(new Date('2026-11-15T18:00:00Z'))).toBe('2026-11-16');
    expect(f.currentMonthRange(new Date('2024-02-15T00:00:00Z'))).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(f.rangeError('', '')).toBeTruthy();
    expect(f.rangeError('2026-11-02', '2026-11-01')).toBeTruthy();
    expect(f.rangeError('2026-01-01', '2026-02-01')).toBeTruthy();
    expect(f.rangeError('2026-11-01', '2026-11-30')).toBeNull();
  });
  it('describes shift durations, breaks and display tones', () => {
    expect(f.shiftLengthMinutes('22:00', '06:00')).toBe(480);
    expect(f.shiftLengthMinutes('bad', '06:00')).toBe(0);
    expect(f.isOvernightShift('22:00', '06:00')).toBe(true);
    expect(f.shiftTone('06:00')).toBe('morning');
    expect(f.shiftTone('11:00')).toBe('afternoon');
    expect(f.shiftTone('17:00')).toBe('night');
    expect(f.shiftHoursLabel({ startTime: '22:00', endTime: '06:00' })).toBe('22:00–06:00 (+1)');
    expect(f.shiftBreakLabel({ breakStartTime: '00:00', breakEndTime: '00:30' })).toBe('nghỉ 00:00–00:30');
    expect(f.shiftBreakLabel({})).toBeNull();
    expect(f.hoursText(450)).toBe('7,5 giờ');
    expect(f.minutesText(450)).toBe('7g 30p');
    expect(f.minutesText(480)).toBe('8g');
  });
});

describe('saveBlob', () => {
  it('downloads the blob under the given name and frees the object URL', () => {
    const create = vi.fn(() => 'blob:export');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('cham-cong.csv');
      expect(this.getAttribute('href')).toBe('blob:export');
      expect(document.body.contains(this)).toBe(true);
    });
    const blob = new Blob(['a,b']);

    f.saveBlob(blob, 'cham-cong.csv');

    expect(create).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith('blob:export');
    expect(document.querySelector('a[download]')).toBeNull();
    click.mockRestore();
  });
});
