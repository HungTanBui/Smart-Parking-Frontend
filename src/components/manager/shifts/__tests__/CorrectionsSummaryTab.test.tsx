import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CorrectionsSummaryTab } from '../CorrectionsSummaryTab';
import { ShiftService } from '@/services/api/shift.service';
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-16T00:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('CorrectionsSummaryTab', () => {
  it('shows empty corrections and summary and opens the lock dialog', async () => {
    vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 10,
      totalCount: 0,
      totalPages: 1,
    });
    const summary = vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([]);
    vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([]);
    render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Không có giải trình nào đang chờ.')).toBeInTheDocument();
    expect(await screen.findByText('Chưa có dữ liệu công trong khoảng ngày này.')).toBeInTheDocument();
    expect(summary).toHaveBeenCalledWith('lot', '2026-11-01', '2026-11-30');
    fireEvent.click(screen.getByRole('button', { name: 'Chốt kỳ công' }));
    expect(screen.getByRole('dialog', { name: 'Chốt kỳ công' })).toBeInTheDocument();
  });
});

describe('correction review', () => {
  it('renders a pending request and approves it through the dialog', async () => {
    const correction = {
      id: 'c1',
      assignmentId: 'a1',
      staffUserId: 'u1',
      staffName: 'An',
      requestedClockIn: '2026-11-16T00:00:00Z',
      requestedClockOut: null,
      reason: 'Quên chấm công',
      status: 'Pending' as const,
      createdAt: '2026-11-16T00:00:00Z',
      reviewedAt: null,
      reviewNote: null,
    };
    vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
      items: [correction],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
    });
    vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([
      {
        staffUserId: 'u1',
        fullName: 'An',
        shifts: 2,
        workedMinutes: 900,
        nightMinutes: 60,
        lateCount: 1,
        earlyLeaveCount: 0,
        absentCount: 0,
        missingClockOutCount: 0,
        pendingCount: 1,
      },
    ]);
    vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([]);
    const approve = vi.spyOn(ShiftService, 'approveCorrection').mockResolvedValue(null);
    const changed = vi.fn();
    render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem & xử lý' }));
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(approve).toHaveBeenCalledWith('lot', 'c1', undefined));
    expect(changed).toHaveBeenCalledWith('Đã duyệt giải trình của An.');
  });
});

it('reports a CSV failure and locks a changed date range', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'downloadSummaryCsv').mockRejectedValue(new ApiError('CSV failed', 400));
  const lock = vi.spyOn(ShiftService, 'lockPeriod').mockResolvedValue(null);
  const changed = vi.fn();
  render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={changed} />);
  await screen.findByRole('button', { name: /Tải CSV/ });
  const dates = screen.getAllByDisplayValue(/^2026-11-/);
  fireEvent.change(dates[0], { target: { value: '2026-11-02' } });
  fireEvent.change(dates[1], { target: { value: '2026-11-29' } });
  fireEvent.click(screen.getByRole('button', { name: /Tải CSV/ }));
  expect(await screen.findByText('CSV failed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Đóng thông báo$/ }));
  expect(screen.queryByText('CSV failed')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Chốt kỳ công/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Chốt kỳ$/ }));
  await waitFor(() => expect(lock).toHaveBeenCalledWith('lot', '2026-11-02', '2026-11-29'));
  expect(changed).toHaveBeenCalled();
});

it('rejects a correction and closes the review and lock dialogs', async () => {
  const correction = {
    id: 'c1',
    assignmentId: 'a1',
    staffUserId: 'u1',
    staffName: 'An',
    requestedClockIn: null,
    requestedClockOut: null,
    reason: 'Paper record',
    status: 'Pending' as const,
    createdAt: '2026-11-16T00:00:00Z',
    reviewedAt: null,
    reviewNote: null,
  };
  vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
    items: [correction],
    page: 1,
    pageSize: 10,
    totalCount: 1,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([]);
  const reject = vi.spyOn(ShiftService, 'rejectCorrection').mockResolvedValue(null);
  render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Xem & xử lý/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Từ chối$/ }));
  fireEvent.change(screen.getByLabelText(/Lý do từ chối/), { target: { value: 'Incorrect' } });
  fireEvent.click(screen.getByRole('button', { name: /^Từ chối$/ }));
  await waitFor(() => expect(reject).toHaveBeenCalledWith('lot', 'c1', 'Incorrect'));
  fireEvent.click(screen.getByRole('button', { name: /Xem & xử lý/ }));
  fireEvent.click(screen.getAllByRole('button', { name: /^Đóng$/ })[0]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Chốt kỳ công/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('opens and closes a locked period', async () => {
  const lock = {
    id: 'l1',
    lotId: 'lot',
    from: '2026-11-01',
    to: '2026-11-30',
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
    lockedBy: 'manager',
    lockedAt: '2026-12-01T00:00:00Z',
  };
  vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([lock]);
  render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /01\/11\/2026.*30\/11\/2026/ }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^Đóng$/ })[0]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('supports part filtering, successful CSV download, viewing lock badge, anomaly counts, and errors', async () => {
  const lock = {
    id: 'l1',
    lotId: 'lot',
    from: '2026-11-01',
    to: '2026-11-30',
    fromDate: '2026-11-01',
    toDate: '2026-11-30',
    lockedBy: 'manager',
    lockedAt: '2026-12-01T00:00:00Z',
  };
  vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 5,
    totalCount: 0,
    totalPages: 1,
  });
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([
    {
      staffUserId: 'u1',
      fullName: null,
      shifts: 1,
      workedMinutes: 480,
      nightMinutes: 0,
      lateCount: 0,
      earlyLeaveCount: 1,
      absentCount: 1,
      missingClockOutCount: 1,
      pendingCount: 0,
    },
  ]);
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([lock]);
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:csv'), revokeObjectURL: vi.fn() });
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(ShiftService, 'downloadSummaryCsv')
    .mockResolvedValueOnce({ blob: new Blob(['a']), fileName: 'sum.csv' })
    .mockRejectedValueOnce(new Error(''));

  const { unmount } = render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} part="summary" />);
  expect(await screen.findByText('Kỳ đã chốt')).toBeInTheDocument();
  expect(screen.getByText('Không rõ tên')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Tải CSV/ }));
  await waitFor(() => expect(clickSpy).toHaveBeenCalled());

  fireEvent.click(screen.getByRole('button', { name: /Tải CSV/ }));
  expect(await screen.findByText('Không tải được CSV. Vui lòng thử lại.')).toBeInTheDocument();

  const dates = screen.getAllByDisplayValue(/^2026-11-/);
  fireEvent.change(dates[0], { target: { value: '2026-11-28' } });
  fireEvent.change(dates[1], { target: { value: '2026-11-01' } });
  expect(screen.getByText('Ngày kết thúc phải sau ngày bắt đầu.')).toBeInTheDocument();
  clickSpy.mockRestore();
  unmount();

  render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} part="corrections" />);
  expect(await screen.findByText('Không có giải trình nào đang chờ.')).toBeInTheDocument();
});

it('shows query errors and pagination for corrections and summary', async () => {
  vi.spyOn(ShiftService, 'getCorrections').mockRejectedValueOnce(new Error('Lỗi giải trình'));
  vi.spyOn(ShiftService, 'getSummary').mockRejectedValueOnce(new Error('Lỗi tổng hợp'));
  vi.spyOn(ShiftService, 'getLocks').mockRejectedValueOnce(new Error('Lỗi kỳ công'));

  const { unmount } = render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} />);
  expect(await screen.findByText('Lỗi giải trình')).toBeInTheDocument();
  expect(await screen.findByText('Lỗi tổng hợp')).toBeInTheDocument();
  expect(await screen.findByText('Lỗi kỳ công')).toBeInTheDocument();
  unmount();

  const correctionsSpy = vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue({
    items: [
      {
        id: 'c1',
        assignmentId: 'a1',
        staffUserId: 'u1',
        staffName: null,
        requestedClockIn: null,
        requestedClockOut: '2026-11-16T08:00:00Z',
        reason: 'Quên',
        status: 'Pending',
        createdAt: '2026-11-16T00:00:00Z',
        reviewedAt: null,
        reviewNote: null,
      },
    ],
    page: 1,
    pageSize: 5,
    totalCount: 10,
    totalPages: 2,
  });
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue(
    Array.from({ length: 20 }, (_, i) => ({
      staffUserId: `u-${i}`,
      fullName: `NV ${i}`,
      shifts: 1,
      workedMinutes: 480,
      nightMinutes: 0,
      lateCount: 0,
      earlyLeaveCount: 0,
      absentCount: 0,
      missingClockOutCount: 0,
      pendingCount: 0,
    })),
  );
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([]);

  render(<CorrectionsSummaryTab lotId="lot" version={0} onChanged={vi.fn()} />);
  expect(await screen.findByRole('rowheader', { name: 'Không rõ tên' })).toBeInTheDocument();
  const nextButtons = screen.getAllByRole('button', { name: 'Trang sau' });
  expect(nextButtons).toHaveLength(2);
  fireEvent.click(nextButtons[0]);
  await waitFor(() => expect(correctionsSpy).toHaveBeenCalledWith('lot', 'Pending', 2, 5));
  fireEvent.click(nextButtons[1]);
  expect(screen.getByRole('rowheader', { name: 'NV 19' })).toBeInTheDocument();
  expect(screen.queryByRole('rowheader', { name: 'NV 0' })).not.toBeInTheDocument();
});
