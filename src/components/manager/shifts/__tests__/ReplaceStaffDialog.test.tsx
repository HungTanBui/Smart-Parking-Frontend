import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReplaceStaffDialog } from '../ReplaceStaffDialog';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';

const assignment: ShiftAssignment = {
  id: 'a1',
  shiftId: 's1',
  shiftName: 'Ca sáng',
  staffUserId: 'u1',
  workDate: '2026-11-25',
  positionId: 'p1',
  position: 'Cổng',
  note: null,
  startsAt: '2026-11-24T23:00:00Z',
  endsAt: '2026-11-25T07:00:00Z',
  breakMinutes: 0,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-1',
  lotName: null,
  attendance: null,
  phase: 'Upcoming',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ReplaceStaffDialog', () => {
  it('lists available and unavailable candidates, validates reason, and submits', async () => {
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValue([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null },
      { staffUserId: 'u3', fullName: 'Lê Chi', available: false, reason: 'Trùng ca khác' },
    ]);
    const replaceSpy = vi.spyOn(ShiftService, 'replaceStaff').mockResolvedValue({ ...assignment, staffUserId: 'u2' });
    const onReplaced = vi.fn();

    render(
      <ReplaceStaffDialog
        lotId="lot-1"
        assignment={assignment}
        currentStaffName="Nguyễn An"
        onReplaced={onReplaced}
        onClose={vi.fn()}
      />
    );

    const availRadio = (await screen.findByRole('radio', { name: /Trần Bình/ })) as HTMLInputElement;
    const unavailRadio = screen.getByRole('radio', { name: /Lê Chi/ }) as HTMLInputElement;
    expect(availRadio).toBeEnabled();
    expect(unavailRadio).toBeDisabled();
    expect(screen.getByText('Trùng ca khác')).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: 'Xác nhận đổi' });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(availRadio);
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: '   ' } });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: '  Xin nghỉ đột xuất  ' } });
    expect(screen.getByText('21/200')).toBeInTheDocument();
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    await waitFor(() => expect(replaceSpy).toHaveBeenCalledWith('lot-1', 'a1', 'u2', 'Xin nghỉ đột xuất'));
    expect(onReplaced).toHaveBeenCalledWith('Đã đổi Nguyễn An sang Trần Bình');
  });

  it('keeps dialog open and shows server 400 error on submit failure', async () => {
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValue([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null },
    ]);
    vi.spyOn(ShiftService, 'replaceStaff').mockRejectedValue(new ApiError('Ca làm đã bắt đầu, không thể đổi người.', 400));
    const onReplaced = vi.fn();
    const onClose = vi.fn();

    render(
      <ReplaceStaffDialog
        lotId="lot-1"
        assignment={assignment}
        currentStaffName="Nguyễn An"
        onReplaced={onReplaced}
        onClose={onClose}
      />
    );

    fireEvent.click(await screen.findByRole('radio', { name: /Trần Bình/ }));
    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: 'Đổi ca' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đổi' }));

    expect(await screen.findByText('Ca làm đã bắt đầu, không thể đổi người.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Đổi người trực' })).toBeInTheDocument();
    expect(onReplaced).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows load error and retries loading candidates', async () => {
    const getSpy = vi
      .spyOn(ShiftService, 'getReplacements')
      .mockRejectedValueOnce(new ApiError('Lỗi tải ứng viên', 400))
      .mockResolvedValueOnce([{ staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null }]);

    render(
      <ReplaceStaffDialog
        lotId="lot-1"
        assignment={assignment}
        currentStaffName="Nguyễn An"
        onReplaced={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByText('Lỗi tải ứng viên')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('radio', { name: /Trần Bình/ })).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('handles candidate with null name and all-busy list', async () => {
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValueOnce([
      { staffUserId: 'u2', fullName: null as any, available: true, reason: null },
    ]);
    vi.spyOn(ShiftService, 'replaceStaff').mockResolvedValue({ ...assignment, staffUserId: 'u2' });
    const onReplaced = vi.fn();

    render(
      <ReplaceStaffDialog
        lotId="lot-1"
        assignment={assignment}
        currentStaffName="Nguyễn An"
        onReplaced={onReplaced}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(await screen.findByRole('radio', { name: /Không rõ tên/ }));
    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: 'Đổi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đổi' }));
    await waitFor(() => expect(onReplaced).toHaveBeenCalledWith('Đã đổi Nguyễn An sang Không rõ tên'));
  });

  it('shows empty availability message when all candidates are unavailable', async () => {
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValueOnce([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: false, reason: 'Bận' },
    ]);

    render(
      <ReplaceStaffDialog
        lotId="lot-1"
        assignment={assignment}
        currentStaffName="Nguyễn An"
        onReplaced={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByText('Hiện không có nhân viên nào sẵn sàng nhận ca này.')).toBeInTheDocument();
  });
});
