import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage from '../StaffCheckInOutPage';
import { ShiftService } from '@/services/api/shift.service';
import { checkinService } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import type { FacePoseCheck, ShiftAssignment } from '@/domain/entities/shift.entity';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const openShift = (): ShiftAssignment => ({
  id: 'asg-gate-1',
  shiftId: 'shift-1',
  shiftName: 'Ca sáng',
  staffUserId: 'staff-1',
  workDate: '2026-12-01',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-12-01T01:00:00Z',
  endsAt: '2026-12-01T09:00:00Z',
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
});

const pose = (overrides: Partial<FacePoseCheck> = {}): FacePoseCheck => ({
  faceFound: true,
  issue: null,
  yaw: 0,
  frontal: true,
  box: { x: 40, y: 30, width: 160, height: 200 },
  imageWidth: 480,
  imageHeight: 360,
  ...overrides,
});

const renderPage = () =>
  render(
    <BrowserRouter>
      <StaffCheckInOutPage />
    </BrowserRouter>,
  );

describe('StaffCheckInOutPage – shift check-in gate modal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    useUserStore.setState({
      isLoggedIn: true,
      role: 'staff',
      userId: 'staff-1',
      assignedLots: [{ id: 'lot-1', name: 'Bãi xe Trung tâm', code: 'B1' } as never],
    });
    useParkingLotStore.setState({ activeLotId: 'lot-1' });
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue(null);
  });

  afterEach(() => {
    window.sessionStorage.clear();
    useUserStore.setState({ isLoggedIn: false, role: 'guest', userId: null, assignedLots: [] });
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('blocks ticket gate when staff has no shift today and allows Demo bypass & re-enable', async () => {
    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue(null);
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([]);

    renderPage();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Hôm nay bạn không có ca làm' })).toBeInTheDocument();
    const main = screen.getByRole('main', { hidden: true });
    expect(main).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua (Demo)' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(main).not.toHaveAttribute('aria-hidden');
    expect(screen.getByText(/Đang sử dụng trang soát vé ở chế độ Demo/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bật lại kiểm tra ca' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('allows direct check-in from the blocking modal (including late within shift) and unlocks ticket gate', async () => {
    const shift = openShift();
    const workingShift: ShiftAssignment = {
      ...shift,
      phase: 'Working',
      isLate: true,
      lateMinutes: 15,
      attendance: {
        clockInAt: '2026-12-01T01:15:00Z',
        clockOutAt: null,
        clockInOutsideGeofence: false,
        clockOutOutsideGeofence: false,
        clockInFace: 'Matched',
        clockOutFace: 'NotChecked',
        reviewStatus: 'AutoApproved',
        workedMinutes: 0,
        nightMinutes: 0,
      },
    };

    const poseQueue: FacePoseCheck[] = [
      pose({ yaw: 0.01 }),
      pose({ yaw: 0.02 }),
      pose({ yaw: 0.03 }),
      pose({ yaw: 0.35, frontal: false }),
      pose({ yaw: 0.36, frontal: false }),
    ];

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      strokeRect: vi.fn(),
      drawImage: vi.fn(),
      lineWidth: 0,
      strokeStyle: '',
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,frame');

    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue(shift);
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([shift]);
    vi.spyOn(ShiftService, 'getFaceChallenge').mockResolvedValue('turnLeft');
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(
      async () => poseQueue.shift() ?? pose({ yaw: 0.36, frontal: false }),
    );
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(workingShift);

    renderPage();

    const gateDialog = await screen.findByRole('dialog');
    expect(within(gateDialog).getByRole('heading', { name: 'Chưa check-in vào ca làm' })).toBeInTheDocument();
    expect(within(gateDialog).getByText('Ca sáng')).toBeInTheDocument();

    fireEvent.click(within(gateDialog).getByRole('button', { name: 'Check-in ngay' }));

    const clockDialog = await screen.findByRole('dialog');
    expect(within(clockDialog).getByRole('heading', { name: 'Vào ca' })).toBeInTheDocument();
    fireEvent.click(within(clockDialog).getByRole('button', { name: 'Xác nhận' }));

    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('main')).not.toHaveAttribute('aria-hidden');
  });

  it('does not show blocking modal when staff has already checked in', async () => {
    const working: ShiftAssignment = {
      ...openShift(),
      phase: 'Working',
      attendance: {
        clockInAt: '2026-12-01T01:00:00Z',
        clockOutAt: null,
        clockInOutsideGeofence: false,
        clockOutOutsideGeofence: false,
        clockInFace: 'Matched',
        clockOutFace: 'NotChecked',
        reviewStatus: 'AutoApproved',
        workedMinutes: 0,
        nightMinutes: 0,
      },
    };
    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue(working);
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([working]);

    renderPage();

    await waitFor(() => expect(ShiftService.getCurrentShift).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveAttribute('aria-hidden');
  });

  it('disables ticket gate workspace when modal is dismissed so header logout remains usable', async () => {
    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue(null);
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([]);

    renderPage();

    const gateDialog = await screen.findByRole('dialog');
    fireEvent.click(within(gateDialog).getByRole('button', { name: 'Đóng thông báo' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveAttribute('aria-hidden');
    expect(screen.getByText('Trang soát vé đang bị vô hiệu hóa')).toBeInTheDocument();

    const workspace = screen.getByTestId('ticket-gate-workspace');
    expect(workspace).toHaveAttribute('aria-disabled', 'true');
    expect(workspace).toHaveClass('pointer-events-none');

    fireEvent.click(screen.getByRole('button', { name: 'Xem thông báo' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua (Demo)' }));
    expect(workspace).not.toHaveAttribute('aria-disabled');
    expect(workspace).not.toHaveClass('pointer-events-none');
  });
});
