import { describe, it, expect } from 'vitest';
import { DEFAULT_ADMIN_LOT } from '../index';
import { BOOKING_STATUS_CONFIG } from '../booking.entity';
import { POLICY_ERROR_CODES, POLICY_LIMITS } from '../parking-policy.entity';
import {
  CATEGORY_LABELS,
  CONTRACT_LABELS,
  LEAVE_TYPE_LABELS,
  PERIOD_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  WEEKDAY_LABELS,
} from '../payroll.entity';
import {
  ATTENDANCE_CHANGE_SOURCE_LABELS,
  ATTENDANCE_PHASE_LABELS,
  ATTENDANCE_REVIEW_STATUS_LABELS,
  FACE_CHECK_LABELS,
  FACE_ENROLLMENT_STATUS_LABELS,
  FACE_POSE_ISSUE_LABELS,
} from '../shift.entity';
import { DEFAULT_USER_PAGE_SIZE, MANAGED_ROLES } from '../user-management.entity';

describe('domain entity constants and label dictionaries', () => {
  it('exposes DEFAULT_ADMIN_LOT via barrel export', () => {
    expect(DEFAULT_ADMIN_LOT.status).toBe('inactive');
    expect(DEFAULT_ADMIN_LOT.pricing.peakMultiplier).toBe(1.0);
  });

  it('exposes BOOKING_STATUS_CONFIG for all booking statuses', () => {
    expect(BOOKING_STATUS_CONFIG.pending_payment.label).toBe('Chờ thanh toán');
    expect(BOOKING_STATUS_CONFIG.confirmed.label).toBe('Chờ gửi xe');
    expect(BOOKING_STATUS_CONFIG.canceled.label).toBe(BOOKING_STATUS_CONFIG.cancelled.label);
  });

  it('exposes parking policy limits and error codes', () => {
    expect(POLICY_LIMITS.clausesMin).toBe(1);
    expect(POLICY_LIMITS.clausesMax).toBe(30);
    expect(POLICY_ERROR_CODES.notAccepted).toBe('POLICY_NOT_ACCEPTED');
  });

  it('exposes payroll and shift Vietnamese label dictionaries', () => {
    expect(CONTRACT_LABELS.FullTime).toBe('Toàn thời gian');
    expect(PERIOD_STATUS_LABELS.Paid).toBe('Đã trả');
    expect(REQUEST_STATUS_LABELS.Approved).toBe('Đã duyệt');
    expect(LEAVE_TYPE_LABELS.Annual).toBe('Phép năm');
    expect(WEEKDAY_LABELS.Monday).toBe('Thứ Hai');
    expect(CATEGORY_LABELS.ShiftLead).toBe('Trưởng ca');

    expect(ATTENDANCE_PHASE_LABELS.Working).toBe('Đang làm');
    expect(FACE_CHECK_LABELS.Matched).toBe('Khớp');
    expect(ATTENDANCE_REVIEW_STATUS_LABELS.Approved).toBe('Đã duyệt');
    expect(FACE_ENROLLMENT_STATUS_LABELS.Approved).toBe('Đã duyệt');
    expect(ATTENDANCE_CHANGE_SOURCE_LABELS.ManagerEdit).toBe('Quản lý sửa');
    expect(FACE_POSE_ISSUE_LABELS.FACE_NOT_FOUND).toBe('Không thấy khuôn mặt');
  });

  it('exposes user management pagination defaults and role configs', () => {
    expect(DEFAULT_USER_PAGE_SIZE).toBe(6);
    expect(MANAGED_ROLES.map((r) => r.value)).toEqual(['admin', 'manager', 'staff', 'user']);
  });
});
