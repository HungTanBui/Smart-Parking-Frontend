import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  attendanceHistoryRange,
  describeShiftError,
  evaluateClockInTiming,
  evaluateClockOutTiming,
  formatDate,
  formatDateTime,
  formatMinutes,
  formatTime,
  formatWorkDate,
  isTerminalShiftError,
  pendingReviewReasons,
  phaseBadgeClass,
  reviewBadgeClass,
  toVnLocalInputValue,
  vnLocalInputToUtcIso,
  vnToday,
  vnWeekRange,
} from '../shiftFormat';
import { ApiError } from '@/services/api/apiClient';
import type { AttendanceSummary, FaceCheck } from '@/domain/entities/shift.entity';
import { assignment, attendance } from './fixtures';

afterEach(() => {
  vi.useRealTimers();
});

describe('formatTime', () => {
  it('formats an ISO timestamp as Vietnam time', () => {
    expect(formatTime('2026-11-04T01:00:00Z')).toBe('08:00');
    expect(formatTime('2026-11-04T17:30:00Z')).toBe('00:30');
  });

  it('falls back to --:-- for missing or invalid values', () => {
    expect(formatTime(null)).toBe('--:--');
    expect(formatTime(undefined)).toBe('--:--');
    expect(formatTime('')).toBe('--:--');
    expect(formatTime('not-a-date')).toBe('--:--');
  });
});

describe('formatDate', () => {
  it('formats an ISO timestamp as a Vietnam date', () => {
    expect(formatDate('2026-11-04T01:00:00Z')).toBe('04/11/2026');
    // 18:00 UTC is already the next day in Vietnam.
    expect(formatDate('2026-11-04T18:00:00Z')).toBe('05/11/2026');
  });

  it('falls back to an em dash for missing or invalid values', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('nope')).toBe('—');
  });
});

describe('formatDateTime', () => {
  it('joins the Vietnam time and date', () => {
    expect(formatDateTime('2026-11-04T01:12:00Z')).toBe('08:12 · 04/11/2026');
  });

  it('falls back to an em dash when there is no value', () => {
    expect(formatDateTime(null)).toBe('—');
  });
});

describe('formatMinutes', () => {
  it('formats minutes and hours', () => {
    expect(formatMinutes(0)).toBe('0 phút');
    expect(formatMinutes(45)).toBe('45 phút');
    expect(formatMinutes(90)).toBe('1 giờ 30 phút');
    expect(formatMinutes(120)).toBe('2 giờ');
  });

  it('rounds and clamps values', () => {
    expect(formatMinutes(89.6)).toBe('1 giờ 30 phút');
    expect(formatMinutes(-30)).toBe('0 phút');
  });

  it('falls back to an em dash for missing or invalid values', () => {
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(undefined)).toBe('—');
    expect(formatMinutes(Number.NaN)).toBe('—');
  });
});

describe('toVnLocalInputValue', () => {
  it('renders a Date as a Vietnam datetime-local value', () => {
    expect(toVnLocalInputValue(new Date('2026-11-04T01:00:00Z'))).toBe('2026-11-04T08:00');
  });

  it('rolls over the date when Vietnam time is on the next day', () => {
    expect(toVnLocalInputValue(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01T03:00');
  });
});

describe('vnLocalInputToUtcIso', () => {
  it('treats the input as Vietnam time and returns ISO UTC', () => {
    expect(vnLocalInputToUtcIso('2026-11-04T08:00')).toBe('2026-11-04T01:00:00.000Z');
    expect(vnLocalInputToUtcIso('  2026-11-04T23:30  ')).toBe('2026-11-04T16:30:00.000Z');
  });

  it('returns null for values that are not yyyy-MM-ddTHH:mm', () => {
    expect(vnLocalInputToUtcIso('')).toBeNull();
    expect(vnLocalInputToUtcIso('2026-11-04')).toBeNull();
    expect(vnLocalInputToUtcIso('2026-11-04T08:00:30')).toBeNull();
    expect(vnLocalInputToUtcIso('2026-11-4T08:00')).toBeNull();
    expect(vnLocalInputToUtcIso('tomorrow')).toBeNull();
  });
});

describe('vnToday / addDays', () => {
  it('uses the Vietnam calendar day, not the local one', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T17:30:00Z')); // 00:30 on 05/11 in Vietnam
    expect(vnToday()).toBe('2026-11-05');
  });

  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2026-11-04', 1)).toBe('2026-11-05');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });
});

describe('vnWeekRange', () => {
  it('returns Monday to Sunday of the current week', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T03:00:00Z')); // Wednesday
    expect(vnWeekRange()).toEqual({ from: '2026-11-02', to: '2026-11-08' });
  });

  it('keeps Sunday in the week that started on Monday', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-08T03:00:00Z')); // Sunday
    expect(vnWeekRange()).toEqual({ from: '2026-11-02', to: '2026-11-08' });
  });
});

describe('attendanceHistoryRange', () => {
  it('spans the last 30 days including today (Vietnam time)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T03:00:00Z'));
    expect(attendanceHistoryRange()).toEqual({ from: '2026-10-05', to: '2026-11-04' });
  });
});

describe('formatWorkDate', () => {
  it('adds the Vietnamese weekday and dd/mm', () => {
    expect(formatWorkDate('2026-11-04')).toBe('T4 04/11');
    expect(formatWorkDate('2026-11-02')).toBe('T2 02/11');
    expect(formatWorkDate('2026-11-08')).toBe('CN 08/11');
  });

  it('returns the raw value when it is not a full date', () => {
    expect(formatWorkDate('2026')).toBe('2026');
    expect(formatWorkDate('not-a-date')).toBe('not-a-date');
  });
});

describe('badge classes', () => {
  it('maps every attendance phase to its class', () => {
    const phases = ['Upcoming', 'Open', 'Working', 'Finished', 'Absent', 'MissingClockOut'] as const;
    for (const phase of phases) expect(phaseBadgeClass(phase)).toContain('border-');
  });

  it('maps every review status to its class', () => {
    expect(reviewBadgeClass('AutoApproved')).toContain('--status-avail');
    expect(reviewBadgeClass('PendingReview')).toContain('--status-res');
    expect(reviewBadgeClass('Approved')).toContain('--primary');
  });
});

describe('pendingReviewReasons', () => {
  const pending = (overrides: Partial<AttendanceSummary> = {}) =>
    assignment({ attendance: attendance({ reviewStatus: 'PendingReview', ...overrides }) });
  const clockInFaceReasons = (face: FaceCheck) =>
    pendingReviewReasons(pending({ clockInFace: face, clockOutAt: null }), 'clockIn');

  it('returns nothing without attendance or when the manager does not need to review', () => {
    expect(pendingReviewReasons(assignment({ attendance: null }), 'clockIn')).toEqual([]);
    expect(pendingReviewReasons(assignment(), 'clockIn')).toEqual([]);
  });

  it('returns nothing when the clock-in was clean', () => {
    expect(pendingReviewReasons(pending({ clockOutAt: null }), 'clockIn')).toEqual([]);
  });

  it('explains a clock-in outside the lot and every failed face check', () => {
    const reasons = pendingReviewReasons(
      pending({ clockOutAt: null, clockInOutsideGeofence: true, clockInFace: 'Mismatch' }),
      'clockIn',
    );
    expect(reasons).toEqual([
      'vị trí vào ca ngoài phạm vi bãi (hơn 300 m hoặc không có toạ độ)',
      'khuôn mặt vào ca không khớp với mẫu đã đăng ký',
    ]);
  });

  it.each<[FaceCheck, string]>([
    ['Mismatch', 'khuôn mặt vào ca không khớp với mẫu đã đăng ký'],
    ['LivenessFailed', 'kiểm tra người thật vào ca không đạt (nghi ảnh giả)'],
    ['NotEnrolled', 'bạn chưa đăng ký khuôn mặt'],
    ['Unavailable', 'dịch vụ nhận diện khuôn mặt tạm thời không khả dụng'],
    ['NotChecked', 'chưa có ảnh khuôn mặt vào ca'],
  ])('explains the clock-in face result %s', (face, expected) => {
    expect(clockInFaceReasons(face)).toEqual([expected]);
  });

  it('does not duplicate clock-in issues for a clean clock-in face', () => {
    expect(clockInFaceReasons('Matched')).toEqual([]);
  });

  it('also reports clock-in issues when reviewing a finished shift', () => {
    const reasons = pendingReviewReasons(
      pending({ clockInFace: 'NotChecked', clockInOutsideGeofence: true }),
      'clockIn',
    );
    expect(reasons).toHaveLength(2);
  });

  it('reports the clock-out position and face result when ending a shift', () => {
    const reasons = pendingReviewReasons(
      pending({ clockInOutsideGeofence: true, clockOutOutsideGeofence: true, clockOutFace: 'LivenessFailed' }),
      'clockOut',
    );
    // ReviewStatus stays PendingReview from the clock-in, so clock-in issues are listed too.
    expect(reasons).toEqual([
      'vị trí vào ca ngoài phạm vi bãi (hơn 300 m hoặc không có toạ độ)',
      'vị trí kết thúc ca ngoài phạm vi bãi (hơn 300 m hoặc không có toạ độ)',
      'kiểm tra người thật kết thúc ca không đạt (nghi ảnh giả)',
    ]);
  });

  it('reports a missing clock-out photo', () => {
    expect(pendingReviewReasons(pending({ clockOutFace: 'NotChecked' }), 'clockOut')).toEqual([
      'chưa có ảnh khuôn mặt kết thúc ca',
    ]);
  });

  it('returns nothing when the clock-out was clean', () => {
    expect(
      pendingReviewReasons(pending({ clockOutOutsideGeofence: false, clockOutFace: 'Matched' }), 'clockOut'),
    ).toEqual([]);
  });

  it('reports only the face result when the clock-out was inside the lot', () => {
    expect(
      pendingReviewReasons(pending({ clockOutOutsideGeofence: false, clockOutFace: 'Mismatch' }), 'clockOut'),
    ).toEqual(['khuôn mặt kết thúc ca không khớp với mẫu đã đăng ký']);
  });
});

describe('isTerminalShiftError', () => {
  it('marks errors that retrying cannot fix', () => {
    for (const code of [
      'ATTENDANCE_OUTSIDE_WINDOW',
      'ATTENDANCE_ALREADY_CLOCKED_IN',
      'ATTENDANCE_NOT_CLOCKED_IN',
      'ATTENDANCE_ALREADY_CLOCKED_OUT',
      'ATTENDANCE_PERIOD_LOCKED',
      'SHIFT_ASSIGNMENT_NOT_FOUND',
      'SHIFT_ASSIGNMENT_STARTED',
      'ATTENDANCE_TIME_INVALID',
    ]) {
      expect(isTerminalShiftError(code)).toBe(true);
    }
  });

  it('lets the user retry unknown or missing codes', () => {
    expect(isTerminalShiftError(undefined)).toBe(false);
    expect(isTerminalShiftError('FACE_SERVICE_UNAVAILABLE')).toBe(false);
  });
});

describe('describeShiftError', () => {
  it('keeps the server message and adds the hint for a known code', () => {
    const result = describeShiftError(
      new ApiError('Kỳ công đã chốt.', 400, undefined, 'ATTENDANCE_PERIOD_LOCKED'),
      'fallback',
    );
    expect(result.message).toBe('Kỳ công đã chốt.');
    expect(result.code).toBe('ATTENDANCE_PERIOD_LOCKED');
    expect(result.hint).toMatch(/Kỳ công của ngày này đã được quản lý chốt/);
  });

  it('has no hint for an unknown code', () => {
    const result = describeShiftError(new ApiError('Lạ.', 500, undefined, 'SOMETHING_NEW'), 'fallback');
    expect(result).toEqual({ message: 'Lạ.', code: 'SOMETHING_NEW', hint: undefined });
  });

  it('uses the fallback when the server message is empty', () => {
    expect(describeShiftError(new ApiError(''), 'Không chấm công được.')).toEqual({
      message: 'Không chấm công được.',
      code: undefined,
      hint: undefined,
    });
  });

  it('passes through a plain Error message', () => {
    expect(describeShiftError(new Error('Mất mạng'), 'fallback')).toEqual({ message: 'Mất mạng' });
  });

  it('falls back for empty or non-Error rejections', () => {
    expect(describeShiftError(new Error(''), 'fallback')).toEqual({ message: 'fallback' });
    expect(describeShiftError('oops', 'fallback')).toEqual({ message: 'fallback' });
    expect(describeShiftError(undefined, 'fallback')).toEqual({ message: 'fallback' });
  });
});

describe('evaluateClockInTiming', () => {
  const startsAt = '2026-11-04T01:00:00Z'; // 08:00 VN

  it('reports onTime within the starting minute', () => {
    expect(evaluateClockInTiming(startsAt, Date.parse('2026-11-04T01:00:45Z'))).toEqual({
      kind: 'onTime',
      minutes: 0,
      message: null,
    });
  });

  it('reports early minutes when arriving before the shift start minute', () => {
    expect(evaluateClockInTiming(startsAt, Date.parse('2026-11-04T00:50:15Z'))).toEqual({
      kind: 'early',
      minutes: 10,
      message: 'Bạn đã đến sớm 10 phút',
    });
  });

  it('reports late minutes when arriving after the shift start minute', () => {
    expect(evaluateClockInTiming(startsAt, Date.parse('2026-11-04T01:12:00Z'))).toEqual({
      kind: 'late',
      minutes: 12,
      message: 'Bạn đã đến trễ 12 phút',
    });
  });

  it('falls back to onTime for invalid timestamps', () => {
    expect(evaluateClockInTiming('invalid', Date.now())).toEqual({
      kind: 'onTime',
      minutes: 0,
      message: null,
    });
  });
});

describe('evaluateClockOutTiming', () => {
  const endsAt = '2026-11-04T09:00:00Z'; // 16:00 VN

  it('reports onTime, early, after and invalid states', () => {
    expect(evaluateClockOutTiming(endsAt, Date.parse('2026-11-04T09:00:10Z'))).toEqual({
      kind: 'onTime',
      minutes: 0,
      message: null,
    });
    expect(evaluateClockOutTiming(endsAt, Date.parse('2026-11-04T08:45:00Z'))).toEqual({
      kind: 'early',
      minutes: 15,
      message: 'Bạn đang kết thúc ca sớm 15 phút',
    });
    expect(evaluateClockOutTiming(endsAt, Date.parse('2026-11-04T09:20:00Z'))).toEqual({
      kind: 'after',
      minutes: 20,
      message: 'Đã qua giờ kết thúc ca 20 phút',
    });
    expect(evaluateClockOutTiming('invalid', Date.now())).toEqual({
      kind: 'onTime',
      minutes: 0,
      message: null,
    });
  });
});
