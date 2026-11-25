import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AssignmentDetailDialog } from '../AssignmentDetailDialog';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';

afterEach(() => {
  vi.useRealTimers();
});
const assignment: ShiftAssignment = {
  id: 'a1',
  shiftId: 's1',
  shiftName: 'Ca sáng',
  staffUserId: 'u1',
  workDate: '2026-11-16',
  positionId: 'p1',
  position: 'Cổng',
  note: null,
  startsAt: '2026-11-15T23:00:00Z',
  endsAt: '2026-11-16T07:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot',
  lotName: null,
  attendance: null,
  phase: 'Upcoming',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
};
describe('AssignmentDetailDialog', () => {
  it('shows assignment details and removes only after confirmation', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const removed = vi.fn();
    render(
      <AssignmentDetailDialog
        assignment={assignment}
        staffName="An"
        onRemove={remove}
        onRemoved={removed}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('Cổng')).toBeInTheDocument();
    expect(screen.getByText(/nghỉ 30 phút/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('a1'));
    expect(removed).toHaveBeenCalledWith('Đã bỏ phân công Ca sáng của An ngày 16/11/2026.');
  });
  it('does not allow removal after clock in', () => {
    const attendance = {
      clockInAt: '2026-11-15T23:00:00Z',
      clockOutAt: null,
      clockInOutsideGeofence: true,
      clockOutOutsideGeofence: false,
      clockInFace: 'Matched' as const,
      clockOutFace: 'NotChecked' as const,
      reviewStatus: 'PendingReview' as const,
      workedMinutes: 0,
      nightMinutes: 0,
    };
    render(
      <AssignmentDetailDialog
        assignment={{ ...assignment, attendance, isLate: true, lateMinutes: 5 }}
        staffName="An"
        onRemove={vi.fn()}
        onRemoved={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Bỏ phân công' })).toBeDisabled();
    expect(screen.getByText('Trễ 5 phút')).toBeInTheDocument();
    expect(screen.getByText('Vào ca ngoài vùng')).toBeInTheDocument();
  });
});

it('keeps an assignment and displays a removal failure', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  const remove = vi.fn().mockRejectedValue(new ApiError('Removal failed', 400));
  render(
    <AssignmentDetailDialog
      assignment={assignment}
      staffName="An"
      onRemove={remove}
      onRemoved={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Giữ lại$/ }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
  expect(await screen.findByText('Removal failed')).toBeInTheDocument();
});

describe('AssignmentDetailDialog replacement, keepVacancy and late marks', () => {
  it('shows Đổi người only when shift has not started and has no clock-in', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'));

    const onReplace = vi.fn();
    const { rerender } = render(
      <AssignmentDetailDialog
        assignment={assignment}
        staffName="An"
        onRemove={vi.fn()}
        onRemoved={vi.fn()}
        onReplace={onReplace}
        onClose={vi.fn()}
      />
    );

    const replaceBtn = screen.getByRole('button', { name: 'Đổi người' });
    fireEvent.click(replaceBtn);
    expect(onReplace).toHaveBeenCalledTimes(1);

    // Đã tới giờ bắt đầu ca -> ẩn Đổi người
    vi.setSystemTime(new Date('2026-11-15T23:05:00Z'));
    rerender(
      <AssignmentDetailDialog
        assignment={assignment}
        staffName="An"
        onRemove={vi.fn()}
        onRemoved={vi.fn()}
        onReplace={onReplace}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Đổi người' })).not.toBeInTheDocument();
  });

  it('sends keepVacancy=true when checkbox is checked on removal', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const removed = vi.fn();
    render(
      <AssignmentDetailDialog
        assignment={assignment}
        staffName="An"
        onRemove={remove}
        onRemoved={removed}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    const checkbox = screen.getByRole('checkbox', { name: 'Giữ ô trống để tìm người thay' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('a1', true));
  });

  it('shows late without clock-in notice, hides Đổi người, and surfaces backend error if remove fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T23:20:00Z'));
    const { ApiError } = await import('@/services/api/apiClient');
    const remove = vi.fn().mockRejectedValue(new ApiError('Ca đã bắt đầu, không thể gỡ.', 400, undefined, 'SHIFT_ASSIGNMENT_STARTED'));

    render(
      <AssignmentDetailDialog
        assignment={{ ...assignment, phase: 'Open', isMissingClockIn: true, lateMinutes: 20 }}
        staffName="An"
        onRemove={remove}
        onRemoved={vi.fn()}
        onReplace={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Đã trễ 20 phút, chưa chấm công vào')).toBeInTheDocument();
    expect(screen.getByText('Gọi nhân viên hoặc gỡ ca và giữ ô trống để tìm người thay.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đổi người' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ phân công' }));
    expect(await screen.findByText('Ca đã bắt đầu, không thể gỡ.')).toBeInTheDocument();
  });
});
