import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AttendanceTab } from '../AttendanceTab';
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
  clockInAt: '2026-11-15T23:00:00Z',
  clockOutAt: null,
  phase: 'Finished',
  isLate: true,
  lateMinutes: 5,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  workedMinutes: 450,
  nightMinutes: 0,
  clockInOutsideGeofence: false,
  clockOutOutsideGeofence: false,
  clockInFace: 'Matched',
  clockOutFace: null,
  reviewStatus: 'PendingReview',
  hasPendingCorrection: false,
  isLocked: false,
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-16T00:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('AttendanceTab', () => {
  it('selects and approves a pending attendance row', async () => {
    const get = vi
      .spyOn(ShiftService, 'getAttendance')
      .mockResolvedValue({ items: [row], page: 1, pageSize: 10, totalCount: 1, totalPages: 1 });
    const approve = vi.spyOn(ShiftService, 'approveAttendance').mockResolvedValue({ approved: 1, skipped: 0 });
    const changed = vi.fn();
    render(<AttendanceTab lotId="lot" version={0} onChanged={changed} />);
    expect(await screen.findByText('An')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      'lot',
      { from: '2026-11-01', to: '2026-11-30', status: 'all' },
      1,
      expect.any(Number),
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn An ngày 16/11/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt (1)' }));
    await waitFor(() => expect(approve).toHaveBeenCalledWith('lot', ['a1']));
    expect(changed).toHaveBeenCalledWith('Đã duyệt 1 dòng chấm công.');
  });
  it('shows empty search results', async () => {
    vi.spyOn(ShiftService, 'getAttendance').mockResolvedValue({
      items: [row],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
    });
    render(<AttendanceTab lotId="lot" version={0} onChanged={vi.fn()} />);
    await screen.findByText('An');
    fireEvent.change(screen.getByLabelText('Tìm nhân viên'), { target: { value: 'không tìm thấy' } });
    expect(screen.getByText('Không có dòng chấm công nào.')).toBeInTheDocument();
  });
});

it('selects all, reports approval failure, and saves an edit', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getAttendance').mockResolvedValue({
    items: [row],
    page: 1,
    pageSize: 10,
    totalCount: 1,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'approveAttendance').mockRejectedValue(new ApiError('Approval failed', 400));
  vi.spyOn(ShiftService, 'getAttendanceHistory').mockResolvedValue([]);
  const edit = vi.spyOn(ShiftService, 'editAttendance').mockResolvedValue(null);
  const changed = vi.fn();
  render(<AttendanceTab lotId="lot" version={0} onChanged={changed} />);
  await screen.findByText('An');
  const boxes = screen.getAllByRole('checkbox');
  fireEvent.click(boxes[0]);
  expect(boxes[1]).toBeChecked();
  fireEvent.click(boxes[0]);
  expect(boxes[1]).not.toBeChecked();
  fireEvent.click(boxes[1]);
  fireEvent.click(boxes[1]);
  expect(boxes[1]).not.toBeChecked();
  fireEvent.click(boxes[1]);
  fireEvent.click(screen.getByRole('button', { name: /Duyệt \(1\)/ }));
  expect(await screen.findByText('Approval failed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Đóng thông báo$/ }));
  expect(screen.queryByText('Approval failed')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Sửa giờ chấm công của An/ }));
  fireEvent.change(screen.getByLabelText(/Lý do sửa/), { target: { value: 'Paper record' } });
  fireEvent.click(screen.getByRole('button', { name: /Lưu giờ/ }));
  await waitFor(() => expect(edit).toHaveBeenCalled());
  expect(changed).toHaveBeenCalled();
});

it('changes the date range and closes the edit dialog', async () => {
  const get = vi
    .spyOn(ShiftService, 'getAttendance')
    .mockResolvedValue({ items: [row], page: 1, pageSize: 10, totalCount: 1, totalPages: 1 });
  vi.spyOn(ShiftService, 'getAttendanceHistory').mockResolvedValue([]);
  render(<AttendanceTab lotId="lot" version={0} onChanged={vi.fn()} />);
  await screen.findByText('An');
  const dates = screen.getAllByDisplayValue(/^2026-11-/);
  fireEvent.change(dates[0], { target: { value: '2026-11-02' } });
  fireEvent.change(dates[1], { target: { value: '2026-11-29' } });
  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith(
      'lot',
      expect.objectContaining({ from: '2026-11-02', to: '2026-11-29' }),
      1,
      expect.any(Number),
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: /Sửa giờ chấm công của An/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('handles status filter, pagination, anomaly badges, skipped approvals, and load error retry', async () => {
  const get = vi
    .spyOn(ShiftService, 'getAttendance')
    .mockRejectedValueOnce(new Error('Lỗi tải'))
    .mockResolvedValue({
      items: [
        {
          ...row,
          assignmentId: 'a-full',
          fullName: null,
          hasPendingCorrection: true,
          isEarlyLeave: true,
          earlyLeaveMinutes: 10,
          clockInOutsideGeofence: true,
          clockOutOutsideGeofence: true,
          workedMinutes: 0,
        },
        {
          ...row,
          assignmentId: 'a-clean',
          fullName: 'Bình',
          isLate: false,
          isLocked: true,
          reviewStatus: 'Approved',
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 25,
      totalPages: 3,
    });
  vi.spyOn(ShiftService, 'approveAttendance')
    .mockResolvedValueOnce({ approved: 1, skipped: 2 })
    .mockRejectedValueOnce(new Error(''));
  const changed = vi.fn();

  render(<AttendanceTab lotId="lot" version={0} onChanged={changed} />);
  expect(await screen.findByText('Lỗi tải')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

  expect(await screen.findByText('Có giải trình')).toBeInTheDocument();
  expect(screen.getByText('Sớm 10p')).toBeInTheDocument();
  expect(screen.getByText('Vào ngoài vùng')).toBeInTheDocument();
  expect(screen.getByText('Ra ngoài vùng')).toBeInTheDocument();
  expect(screen.getByText('Đã chốt kỳ')).toBeInTheDocument();

  // Change status filter
  fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'late' } });
  await waitFor(() => expect(get).toHaveBeenCalledWith('lot', expect.objectContaining({ status: 'late' }), 1, expect.any(Number)));

  // Approve with skipped message
  fireEvent.click(screen.getByRole('checkbox', { name: /Chọn Không rõ tên/ }));
  fireEvent.click(screen.getByRole('button', { name: /Duyệt \(1\)/ }));
  await waitFor(() => expect(changed).toHaveBeenCalledWith('Đã duyệt 1 dòng chấm công. 2 dòng bị bỏ qua (chưa chấm công hoặc đã chốt kỳ).'));

  // Approve fallback error message
  fireEvent.click(screen.getByRole('checkbox', { name: /Chọn Không rõ tên/ }));
  fireEvent.click(screen.getByRole('button', { name: /Duyệt \(1\)/ }));
  expect(await screen.findByText('Không duyệt được chấm công. Vui lòng thử lại.')).toBeInTheDocument();

  // Pagination next page
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await waitFor(() => expect(get).toHaveBeenCalledWith('lot', expect.any(Object), 2, expect.any(Number)));

  // Invalid date range shows error
  const dates = screen.getAllByDisplayValue(/^2026-11-/);
  fireEvent.change(dates[0], { target: { value: '2026-11-28' } });
  fireEvent.change(dates[1], { target: { value: '2026-11-01' } });
  expect(screen.getByText('Ngày kết thúc phải sau ngày bắt đầu.')).toBeInTheDocument();
});
