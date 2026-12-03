import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  FaceBadge,
  OutsideGeofenceNote,
  PhaseBadge,
  PositionBadge,
  ReviewBadge,
  WorkedMinutes,
} from '../ShiftStatusBadges';
import type { AttendancePhase, AttendanceReviewStatus, FaceCheck } from '@/domain/entities/shift.entity';

describe('PhaseBadge', () => {
  it.each<[AttendancePhase, string]>([
    ['Upcoming', 'Sắp tới'],
    ['Open', 'Đang mở chấm công'],
    ['Working', 'Đang làm'],
    ['Finished', 'Đã xong'],
    ['Absent', 'Vắng'],
    ['MissingClockOut', 'Thiếu giờ ra'],
  ])('shows the Vietnamese label for %s', (phase, label) => {
    render(<PhaseBadge phase={phase} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('uses the phase colour class', () => {
    const { container } = render(<PhaseBadge phase="Absent" />);
    expect(container.firstElementChild?.className).toContain('--status-occ');
  });
});

describe('ReviewBadge', () => {
  it.each<[AttendanceReviewStatus, string]>([
    ['AutoApproved', 'Tự duyệt'],
    ['PendingReview', 'Chờ duyệt'],
    ['Approved', 'Đã duyệt'],
  ])('shows the Vietnamese label for %s', (status, label) => {
    const { container } = render(<ReviewBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    // Only a pending review carries the question-shield icon.
    expect(container.querySelectorAll('svg')).toHaveLength(status === 'PendingReview' ? 1 : 0);
  });
});

describe('PositionBadge', () => {
  it('shows the position name', () => {
    render(<PositionBadge position="Cổng vào" />);
    expect(screen.getByText('Cổng vào')).toBeInTheDocument();
  });
});

describe('FaceBadge', () => {
  it.each<[FaceCheck, string]>([
    ['Matched', 'Khớp'],
    ['NotChecked', 'Chưa kiểm tra'],
    ['Mismatch', 'Không khớp'],
    ['LivenessFailed', 'Nghi ảnh giả'],
    ['NotEnrolled', 'Chưa đăng ký'],
    ['Unavailable', 'Không khả dụng'],
  ])('shows the Vietnamese label for %s', (face, label) => {
    const { container } = render(<FaceBadge face={face} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('colours a match green, an unchecked face muted and a failure red', () => {
    const { container: matched } = render(<FaceBadge face="Matched" />);
    expect(matched.firstElementChild?.className).toContain('--status-avail');

    const { container: unchecked } = render(<FaceBadge face="NotChecked" />);
    expect(unchecked.firstElementChild?.className).toContain('--text-muted');

    const { container: failed } = render(<FaceBadge face="Mismatch" />);
    expect(failed.firstElementChild?.className).toContain('--status-res');
  });
});

describe('OutsideGeofenceNote', () => {
  it('uses the default warning text', () => {
    render(<OutsideGeofenceNote />);
    expect(screen.getByText('Ngoài phạm vi bãi')).toBeInTheDocument();
  });

  it('shows the provided reason instead', () => {
    render(<OutsideGeofenceNote>Đã chấm công cách bãi 2 km</OutsideGeofenceNote>);
    expect(screen.getByText('Đã chấm công cách bãi 2 km')).toBeInTheDocument();
    expect(screen.queryByText('Ngoài phạm vi bãi')).not.toBeInTheDocument();
  });
});

describe('WorkedMinutes', () => {
  it('shows the given label with a clock icon', () => {
    const { container } = render(<WorkedMinutes label="Chưa chấm công" />);
    expect(screen.getByText('Chưa chấm công')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
