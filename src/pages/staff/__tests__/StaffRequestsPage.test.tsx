import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StaffRequestsPage from '../StaffRequestsPage';
import { ShiftService } from '@/services/api/shift.service';
import { PayrollService } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';

const shift = (overrides: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: 'asg-open',
  shiftId: 'shift-morning',
  shiftName: 'Ca sáng',
  staffUserId: 'staff-1',
  workDate: '2026-11-04',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-11-04T01:00:00Z',
  endsAt: '2026-11-04T09:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-1',
  lotName: 'Bãi xe Trung tâm',
  attendance: null,
  phase: 'Open',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  ...overrides,
});

const finished = (id: string, workDate: string) =>
  shift({ id, workDate, startsAt: `${workDate}T01:00:00Z`, endsAt: `${workDate}T09:00:00Z`, phase: 'Finished' });

const renderPage = () =>
  render(
    <MemoryRouter>
      <StaffRequestsPage />
    </MemoryRouter>
  );

describe('StaffRequestsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({ isLoggedIn: false, role: 'staff' });
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([shift(), finished('asg-finished', '2026-11-03')]);
    vi.spyOn(ShiftService, 'getMyAttendance').mockResolvedValue([finished('asg-finished', '2026-11-03'), finished('asg-old', '2026-10-20')]);
    vi.spyOn(PayrollService, 'getMyPayslips').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getMyOvertime').mockResolvedValue([]);
  });

  it('sets its title, shows the payslips and offers this week and past shifts once each for overtime', async () => {
    document.title = 'Trước';
    const { unmount } = renderPage();
    expect(document.title).toBe('Đơn từ & Lương – SPACEIN');
    expect(screen.getByRole('heading', { name: 'Đơn từ & Lương' })).toBeInTheDocument();

    const section = await screen.findByRole('region', { name: 'Đơn từ và lương' });
    expect(await within(section).findByText('Chưa có phiếu lương nào được chốt.')).toBeInTheDocument();
    await waitFor(() => expect(ShiftService.getMyAttendance).toHaveBeenCalled());

    fireEvent.click(within(section).getByRole('tab', { name: 'Làm thêm giờ' }));
    await waitFor(() => expect(within(section).getByRole('button', { name: 'Xin làm thêm' })).toBeEnabled());
    fireEvent.click(within(section).getByRole('button', { name: 'Xin làm thêm' }));
    const options = within(within(screen.getByRole('dialog', { name: 'Xin làm thêm giờ' })).getByLabelText('Ca *')).getAllByRole('option');
    expect(options.map((o) => o.getAttribute('value'))).toEqual(['asg-open', 'asg-finished', 'asg-old']);

    unmount();
    expect(document.title).toBe('Trước');
  });

  it('still shows the payslips when the shifts cannot be loaded, and says why', async () => {
    vi.spyOn(ShiftService, 'getMyShifts').mockRejectedValue(new ApiError('Mất kết nối máy chủ.', 503));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/Vẫn xem được phiếu lương/);
    expect(await screen.findByText('Chưa có phiếu lương nào được chốt.')).toBeInTheDocument();
  });
});
