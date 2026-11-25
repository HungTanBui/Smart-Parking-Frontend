import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FaceEnrollmentTab } from '../FaceEnrollmentTab';
import { ShiftService } from '@/services/api/shift.service';
import type { FaceEnrollmentInfo } from '@/domain/entities/shift.entity';
const enrollment: FaceEnrollmentInfo = {
  id: 'e1',
  status: 'PendingApproval',
  staffName: 'An',
  createdAt: '2026-11-01T00:00:00Z',
  reviewedAt: null,
  rejectReason: null,
  photos: [],
};
afterEach(() => vi.restoreAllMocks());
describe('FaceEnrollmentTab', () => {
  it('shows empty pending enrollments', async () => {
    vi.spyOn(ShiftService, 'getFaceEnrollments').mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 10,
      totalCount: 0,
      totalPages: 1,
    });
    render(<FaceEnrollmentTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Không có hồ sơ khuôn mặt nào chờ duyệt.')).toBeInTheDocument();
  });
  it('requires a reason and rejects an enrollment', async () => {
    vi.spyOn(ShiftService, 'getFaceEnrollments').mockResolvedValue({
      items: [enrollment],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
    });
    const reject = vi.spyOn(ShiftService, 'rejectFaceEnrollment').mockResolvedValue(null);
    const changed = vi.fn();
    render(<FaceEnrollmentTab lotId="lot" version={0} onChanged={changed} />);
    expect(await screen.findByText('Không có ảnh đính kèm.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));
    expect(screen.getByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: '  Ảnh mờ  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));
    await waitFor(() => expect(reject).toHaveBeenCalledWith('lot', 'e1', 'Ảnh mờ'));
    expect(changed).toHaveBeenCalledWith('Đã từ chối đăng ký khuôn mặt của An.');
  });
});

it('shows approval and rejection errors', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getFaceEnrollments').mockResolvedValue({
    items: [enrollment],
    page: 1,
    pageSize: 10,
    totalCount: 1,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'approveFaceEnrollment').mockRejectedValue(new ApiError('Approval failed', 400));
  vi.spyOn(ShiftService, 'rejectFaceEnrollment').mockRejectedValue(new ApiError('Rejection failed', 400));
  render(<FaceEnrollmentTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /^Duyệt$/ }));
  expect(await screen.findByText('Approval failed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Đóng thông báo$/ }));
  expect(screen.queryByText('Approval failed')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Từ chối$/ }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Blurred photo' } });
  fireEvent.click(within(dialog).getByRole('button', { name: /^Từ chối$/ }));
  expect(await screen.findByText('Rejection failed')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
