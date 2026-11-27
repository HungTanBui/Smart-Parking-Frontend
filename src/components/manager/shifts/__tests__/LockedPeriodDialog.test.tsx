import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LockedPeriodDialog } from '../LockedPeriodDialog';
import { ShiftService } from '@/services/api/shift.service';
import type { AttendanceLock } from '@/domain/entities/shift.entity';
const lock: AttendanceLock = {
  id: 'l1',
  lotId: 'lot',
  from: '2026-11-01',
  to: '2026-11-30',
  fromDate: '2026-11-01',
  toDate: '2026-11-30',
  lockedBy: 'manager',
  lockedAt: '2026-12-01T00:00:00Z',
};
afterEach(() => vi.restoreAllMocks());
describe('LockedPeriodDialog', () => {
  it('loads and displays the staff summary', async () => {
    const get = vi
      .spyOn(ShiftService, 'getSummary')
      .mockResolvedValue([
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
          pendingCount: 0,
        },
      ]);
    render(<LockedPeriodDialog lotId="lot" lock={lock} onClose={vi.fn()} />);
    expect(await screen.findByRole('rowheader', { name: 'An' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('lot', '2026-11-01', '2026-11-30');
    expect(screen.getAllByText('15g')).toHaveLength(2);
  });
  it('reports download failures for an empty period', async () => {
    vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([]);
    const download = vi.spyOn(ShiftService, 'downloadSummaryCsv').mockRejectedValue(new Error('Tải thất bại'));
    render(<LockedPeriodDialog lotId="lot" lock={lock} onClose={vi.fn()} />);
    expect(await screen.findByText('Kỳ này không có ca nào.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tải CSV' }));
    expect(await screen.findByText('Tải thất bại')).toBeInTheDocument();
    await waitFor(() => expect(download).toHaveBeenCalledWith('lot', '2026-11-01', '2026-11-30'));
  });
});

it('shows a summary load failure', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getSummary').mockRejectedValue(new ApiError('Summary failed', 400));
  render(<LockedPeriodDialog lotId="lot" lock={lock} onClose={vi.fn()} />);
  expect(await screen.findByText('Summary failed')).toBeInTheDocument();
});

it('downloads CSV successfully and renders null staff name with anomalies', async () => {
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([
    {
      staffUserId: 'u2',
      fullName: null,
      shifts: 1,
      workedMinutes: 480,
      nightMinutes: 0,
      lateCount: 0,
      earlyLeaveCount: 1,
      absentCount: 1,
      missingClockOutCount: 0,
      pendingCount: 0,
    },
  ]);
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:lock'), revokeObjectURL: vi.fn() });
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const download = vi.spyOn(ShiftService, 'downloadSummaryCsv').mockResolvedValue({ blob: new Blob(['x']), fileName: 'lock.csv' });

  render(<LockedPeriodDialog lotId="lot" lock={lock} onClose={vi.fn()} />);
  expect(await screen.findByRole('rowheader', { name: 'Không rõ tên' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Tải CSV' }));
  await waitFor(() => expect(download).toHaveBeenCalledWith('lot', '2026-11-01', '2026-11-30'));
  expect(clickSpy).toHaveBeenCalled();
  clickSpy.mockRestore();
});
