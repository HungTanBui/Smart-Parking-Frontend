import type { AttendanceSummary, ShiftAssignment } from '@/domain/entities/shift.entity';

export const attendance = (overrides: Partial<AttendanceSummary> = {}): AttendanceSummary => ({
  clockInAt: '2026-11-03T01:12:00Z',
  clockOutAt: '2026-11-03T09:00:00Z',
  clockInOutsideGeofence: false,
  clockOutOutsideGeofence: false,
  clockInFace: 'Matched',
  clockOutFace: 'Matched',
  reviewStatus: 'AutoApproved',
  workedMinutes: 438,
  nightMinutes: 0,
  ...overrides,
});

export const assignment = (overrides: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: 'asg-1',
  shiftId: 'shift-morning',
  shiftName: 'Ca sáng',
  staffUserId: 'staff-1',
  workDate: '2026-11-03',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-11-03T01:00:00Z',
  endsAt: '2026-11-03T09:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-1',
  lotName: 'Bãi xe Trung tâm',
  attendance: null,
  phase: 'Finished',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  ...overrides,
});
