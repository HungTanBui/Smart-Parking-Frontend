import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditAttendanceDialog } from '../EditAttendanceDialog';
import { ShiftService } from '@/services/api/shift.service';
import type { AttendanceRow } from '@/domain/entities/shift.entity';
const row: AttendanceRow = {
  assignmentId: 'a1',
  staffUserId: 'u1',
  fullName: 'An',
  workDate: '2026-11-16',
  shiftName: 'Sáng',
  startsAt: '2026-11-15T23:00:00Z',
  endsAt: '2026-11-16T07:00:00Z',
  clockInAt: null,
  clockOutAt: null,
  phase: 'Finished',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  workedMinutes: 0,
  nightMinutes: 0,
  clockInOutsideGeofence: false,
  clockOutOutsideGeofence: false,
  clockInFace: null,
  clockOutFace: null,
  reviewStatus: null,
  hasPendingCorrection: false,
  isLocked: false,
};
afterEach(() => vi.restoreAllMocks());
describe('EditAttendanceDialog', () => {
  it('validates times and reason, then saves Vietnam time as UTC', async () => {
    const history = vi.spyOn(ShiftService, 'getAttendanceHistory').mockResolvedValue([]);
    const submit = vi.fn().mockResolvedValue(undefined);
    const saved = vi.fn();
    render(<EditAttendanceDialog lotId="lot" row={row} onSubmit={submit} onSaved={saved} onClose={vi.fn()} />);
    expect(await screen.findByText('Chưa có lần sửa giờ nào.')).toBeInTheDocument();
    expect(history).toHaveBeenCalledWith('lot', 'a1');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giờ' }));
    expect(screen.getByText('Nhập ít nhất giờ vào hoặc giờ ra.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Giờ vào (VN)'), { target: { value: '2026-11-16T06:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giờ' }));
    expect(screen.getByText(/Vui lòng nhập lý do/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Lý do sửa/), { target: { value: '  Theo bảng giấy  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giờ' }));
    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith({
        clockInAt: '2026-11-15T23:00:00.000Z',
        clockOutAt: null,
        reason: 'Theo bảng giấy',
      }),
    );
    expect(saved).toHaveBeenCalledWith('Đã sửa giờ chấm công.');
  });
  it('disables edits on a locked period and shows history errors', async () => {
    vi.spyOn(ShiftService, 'getAttendanceHistory').mockRejectedValue(new Error('Lỗi lịch sử'));
    render(
      <EditAttendanceDialog
        lotId="lot"
        row={{ ...row, isLocked: true }}
        onSubmit={vi.fn()}
        onSaved={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Lưu giờ' })).toBeDisabled();
    expect(await screen.findByText('Lỗi lịch sử')).toBeInTheDocument();
  });
});

it('retries history and shows save failure', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  const history = vi
    .spyOn(ShiftService, 'getAttendanceHistory')
    .mockRejectedValueOnce(new ApiError('History failed', 400))
    .mockResolvedValue([]);
  render(
    <EditAttendanceDialog
      lotId="lot"
      row={row}
      onSubmit={vi.fn().mockRejectedValue(new ApiError('Save failed', 400))}
      onSaved={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(await screen.findByText('History failed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tải lại lịch sử/ }));
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByLabelText(/Giờ vào/), { target: { value: '2026-11-16T10:00' } });
  fireEvent.change(screen.getByLabelText(/Giờ ra/), { target: { value: '2026-11-16T09:00' } });
  fireEvent.change(screen.getByLabelText(/Lý do sửa/), { target: { value: 'Paper record' } });
  fireEvent.click(screen.getByRole('button', { name: /Lưu giờ/ }));
  expect(screen.getByText(/Giờ vào phải trước giờ ra/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Giờ ra/), { target: { value: '2026-11-16T11:00' } });
  fireEvent.click(screen.getByRole('button', { name: /Lưu giờ/ }));
  expect(await screen.findByText('Save failed')).toBeInTheDocument();
});

it('shows a history entry and a retry error', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getAttendanceHistory')
    .mockResolvedValueOnce([
      {
        id: 'h1',
        source: 'Manager',
        changedAt: '2026-11-16T00:00:00Z',
        oldClockIn: null,
        newClockIn: null,
        oldClockOut: null,
        newClockOut: null,
        reason: 'Paper record',
      },
    ] as never)
    .mockRejectedValueOnce(new ApiError('Retry failed', 400));
  render(<EditAttendanceDialog lotId="lot" row={row} onSubmit={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} />);
  expect(await screen.findByText(/Paper record/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tải lại lịch sử/ }));
  expect(await screen.findByText('Retry failed')).toBeInTheDocument();
});
