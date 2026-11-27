import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VacancyDialog } from '../VacancyDialog';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import type { Vacancy } from '@/domain/entities/shift.entity';

const vacancy: Vacancy = {
  id: 'vac-1',
  shiftId: 's1',
  shiftName: 'Ca sáng',
  workDate: '2026-11-25',
  startsAt: '2026-11-24T23:00:00Z',
  endsAt: '2026-11-25T07:00:00Z',
  positionId: 'p1',
  positionName: 'Cổng vào',
  formerStaffUserId: 'u1',
  formerStaffName: 'Nguyễn An',
  reason: 'Leave',
  reasonText: 'nghỉ phép',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VacancyDialog', () => {
  it('displays vacancy details, candidates, and fills vacancy on submit', async () => {
    vi.spyOn(ShiftService, 'getVacancyCandidates').mockResolvedValue([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null },
      { staffUserId: 'u3', fullName: 'Lê Chi', available: false, reason: 'Đang nghỉ phép' },
    ]);
    const fillSpy = vi.spyOn(ShiftService, 'fillVacancy').mockResolvedValue({ id: 'a-new' } as never);
    const onResolved = vi.fn();

    render(<VacancyDialog lotId="lot-1" vacancy={vacancy} onResolved={onResolved} onClose={vi.fn()} />);

    expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    expect(screen.getByText('25/11/2026')).toBeInTheDocument();
    expect(screen.getByText('Cổng vào')).toBeInTheDocument();
    expect(screen.getByText('nghỉ phép (Nguyễn An)')).toBeInTheDocument();

    const fillBtn = screen.getByRole('button', { name: 'Xếp người này' });
    expect(fillBtn).toBeDisabled();

    const availRadio = await screen.findByRole('radio', { name: /Trần Bình/ });
    expect(screen.getByRole('radio', { name: /Lê Chi/ })).toBeDisabled();
    expect(screen.getByText('Đang nghỉ phép')).toBeInTheDocument();

    fireEvent.click(availRadio);
    expect(fillBtn).toBeEnabled();
    fireEvent.click(fillBtn);

    await waitFor(() => expect(fillSpy).toHaveBeenCalledWith('lot-1', 'vac-1', 'u2'));
    expect(onResolved).toHaveBeenCalledWith('Đã xếp Trần Bình vào Ca sáng ngày 25/11/2026.');
  });

  it('requires confirmation to dismiss a vacancy', async () => {
    vi.spyOn(ShiftService, 'getVacancyCandidates').mockResolvedValue([]);
    const dismissSpy = vi.spyOn(ShiftService, 'dismissVacancy').mockResolvedValue(undefined);
    const onResolved = vi.fn();

    render(<VacancyDialog lotId="lot-1" vacancy={vacancy} onResolved={onResolved} onClose={vi.fn()} />);
    await screen.findByText('Không có nhân viên nào phù hợp.');

    fireEvent.click(screen.getByRole('button', { name: 'Không cần người thay' }));
    expect(dismissSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Đóng ca trống này\?/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.queryByText(/Đóng ca trống này\?/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Không cần người thay' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đóng ca trống' }));

    await waitFor(() => expect(dismissSpy).toHaveBeenCalledWith('lot-1', 'vac-1'));
    expect(onResolved).toHaveBeenCalledWith('Đã đóng ca trống Ca sáng ngày 25/11/2026.');
  });

  it('keeps dialog open and shows 400 error on fill or dismiss failure', async () => {
    vi.spyOn(ShiftService, 'getVacancyCandidates').mockResolvedValue([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null },
    ]);
    vi.spyOn(ShiftService, 'fillVacancy').mockRejectedValue(new ApiError('Nhân viên làm quá 48 giờ/tuần.', 400));
    vi.spyOn(ShiftService, 'dismissVacancy').mockRejectedValue(new ApiError('Ca trống đã được đóng trước đó.', 400));
    const onResolved = vi.fn();

    render(<VacancyDialog lotId="lot-1" vacancy={vacancy} onResolved={onResolved} onClose={vi.fn()} />);

    fireEvent.click(await screen.findByRole('radio', { name: /Trần Bình/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xếp người này' }));
    expect(await screen.findByText('Nhân viên làm quá 48 giờ/tuần.')).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Không cần người thay' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đóng ca trống' }));
    expect(await screen.findByText('Ca trống đã được đóng trước đó.')).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();
  });

  it('shows load error, retries, and handles unknown candidate/former staff names', async () => {
    const getSpy = vi
      .spyOn(ShiftService, 'getVacancyCandidates')
      .mockRejectedValueOnce(new ApiError('Lỗi tải ứng viên', 400))
      .mockResolvedValueOnce([{ staffUserId: 'u2', fullName: null as any, available: true, reason: null }]);
    vi.spyOn(ShiftService, 'fillVacancy').mockResolvedValue({ id: 'a-new' } as never);
    const onResolved = vi.fn();

    render(
      <VacancyDialog
        lotId="lot-1"
        vacancy={{ ...vacancy, formerStaffName: null }}
        onResolved={onResolved}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByText('Lỗi tải ứng viên')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Không rõ tên/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xếp người này' }));

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith('Đã xếp Không rõ tên vào Ca sáng ngày 25/11/2026.'));
    expect(getSpy).toHaveBeenCalledTimes(2);
  });
});
