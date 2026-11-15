import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StaffShiftsPage from '../StaffShiftsPage';
import { ShiftService } from '@/services/api/shift.service';
import { PayrollService } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type {
  FaceEnrollmentInfo,
  FacePoseCheck,
  ShiftAssignment,
} from '@/domain/entities/shift.entity';

const openShift = (): ShiftAssignment => ({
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
});

const finishedShift = (): ShiftAssignment => ({
  ...openShift(),
  id: 'asg-finished',
  workDate: '2026-11-03',
  startsAt: '2026-11-03T01:00:00Z',
  endsAt: '2026-11-03T09:00:00Z',
  phase: 'Finished',
  isLate: true,
  lateMinutes: 12,
  attendance: {
    clockInAt: '2026-11-03T01:12:00Z',
    clockOutAt: '2026-11-03T09:00:00Z',
    clockInOutsideGeofence: false,
    clockOutOutsideGeofence: false,
    clockInFace: 'Matched',
    clockOutFace: 'Matched',
    reviewStatus: 'AutoApproved',
    workedMinutes: 438,
    nightMinutes: 0,
  },
});

const approvedFace = (): FaceEnrollmentInfo => ({
  id: 'face-1',
  status: 'Approved',
  createdAt: '2026-11-01T03:00:00Z',
  reviewedAt: '2026-11-01T04:00:00Z',
  rejectReason: null,
  hasApprovedTemplate: true,
});

const BOX = { x: 40, y: 30, width: 160, height: 200 };
const pose = (overrides: Partial<FacePoseCheck>): FacePoseCheck => ({
  faceFound: true,
  issue: null,
  yaw: 0,
  frontal: true,
  box: BOX,
  imageWidth: 480,
  imageHeight: 360,
  ...overrides,
});
const noFace = () => pose({ faceFound: false, issue: 'FACE_NOT_FOUND', yaw: null, frontal: false, box: null });

let poseQueue: FacePoseCheck[] = [];

const stopTrack = vi.fn();

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  useUserStore.setState({ isLoggedIn: false, role: 'staff' });

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }),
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
  vi.spyOn(window, 'confirm').mockReturnValue(true);

  poseQueue = [
    noFace(),
    pose({ yaw: 0.01 }),
    pose({ yaw: 0.02 }),
    pose({ yaw: 0.03 }),
    pose({ yaw: 0.35, frontal: false }),
    pose({ yaw: 0.36, frontal: false }),
  ];
  vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => poseQueue.shift() ?? pose({ yaw: 0.36, frontal: false }));
  vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue(openShift());
  vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([openShift(), finishedShift()]);
  vi.spyOn(ShiftService, 'getMyAttendance').mockResolvedValue([finishedShift()]);
  vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(null);
  vi.spyOn(ShiftService, 'getFaceChallenge').mockResolvedValue('turnLeft');
  vi.spyOn(PayrollService, 'getMyPayslips').mockResolvedValue([]);
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <StaffShiftsPage />
    </MemoryRouter>
  );

const waitForCaptureDone = async (callback: () => void) => {
  await waitFor(callback, { timeout: 8000 });
};

describe('StaffShiftsPage', () => {
  it('renders the current shift, the week list, the history and the face section', async () => {
    // The week strip shows the 7 days around "today": pin it to the fixtures' week.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T03:00:00Z'));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Ca làm của tôi' })).toBeInTheDocument();
    expect(await screen.findByText('Ca hiện tại')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Vào ca/ })).toBeInTheDocument();

    const week = await screen.findByRole('region', { name: 'Ca làm tuần này' });
    expect(within(week).getAllByText(/Ca sáng/).length).toBeGreaterThan(0);

    const history = await screen.findByRole('region', { name: 'Lịch sử chấm công' });
    expect(within(history).getByText(/Vào muộn 12 phút/)).toBeInTheDocument();
    expect(within(history).getByRole('button', { name: /Giải trình/ })).toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: 'Khuôn mặt của tôi' })).toBeInTheDocument();
    expect(await screen.findByText('Chưa đăng ký khuôn mặt')).toBeInTheDocument();
    expect(ShiftService.getMyShifts).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('shows the payslips and requests section and offers this week and past shifts once each for overtime', async () => {
    vi.spyOn(PayrollService, 'getMyOvertime').mockResolvedValue([]);
    vi.spyOn(ShiftService, 'getMyAttendance').mockResolvedValue([finishedShift(), { ...finishedShift(), id: 'asg-old', workDate: '2026-10-20' }]);
    renderPage();

    const section = await screen.findByRole('region', { name: 'Đơn từ và lương' });
    expect(await within(section).findByText('Chưa có phiếu lương nào được chốt.')).toBeInTheDocument();
    await waitFor(() => expect(ShiftService.getMyAttendance).toHaveBeenCalled());

    fireEvent.click(within(section).getByRole('tab', { name: 'Làm thêm giờ' }));
    await waitFor(() => expect(within(section).getByRole('button', { name: 'Xin làm thêm' })).toBeEnabled());
    fireEvent.click(within(section).getByRole('button', { name: 'Xin làm thêm' }));

    const options = within(within(screen.getByRole('dialog', { name: 'Xin làm thêm giờ' })).getByLabelText('Ca *')).getAllByRole('option');
    expect(options.map((o) => o.getAttribute('value'))).toEqual(['asg-open', 'asg-finished', 'asg-old']);
  });

  it('opens the shift details when a cell of the week calendar is clicked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T03:00:00Z'));
    renderPage();

    const week = await screen.findByRole('region', { name: 'Ca làm tuần này' });
    fireEvent.click(await within(week).findByRole('button', { name: /Cổng vào[\s\S]*Đã xong/ }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Ca sáng' })).toBeInTheDocument();
    expect(within(dialog).getByText('Cổng vào')).toBeInTheDocument();
    expect(within(dialog).getByText(/08:00 - 16:00/)).toBeInTheDocument();
    expect(within(dialog).getByText('Vào ca muộn 12 phút')).toBeInTheDocument();
    expect(within(dialog).getByText(/Đã làm 7 giờ 18 phút/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('clock-in goes through the guided capture and explains the pending-review reasons', async () => {
    const result: ShiftAssignment = {
      ...openShift(),
      phase: 'Working',
      attendance: {
        clockInAt: '2026-11-04T01:20:00Z',
        clockOutAt: null,
        clockInOutsideGeofence: true,
        clockOutOutsideGeofence: false,
        clockInFace: 'Matched',
        clockOutFace: 'NotChecked',
        reviewStatus: 'PendingReview',
        workedMinutes: 0,
        nightMinutes: 0,
      },
    };
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(result);
    // Sau khi vào ca, lần tải lại thấy ca đang làm.
    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValueOnce(openShift()).mockResolvedValue(result);

    vi.stubEnv('VITE_ATTENDANCE_GEOFENCE_ENABLED', 'true');
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Vào ca/ }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Vào ca' })).toBeInTheDocument();
    // No geolocation in jsdom → continue without coordinates and say so.
    expect(await within(dialog).findByText(/Không lấy được vị trí|không hỗ trợ định vị/)).toBeInTheDocument();

    await waitForCaptureDone(() => expect(clockIn).toHaveBeenCalledTimes(1));

    const [assignmentId, body] = clockIn.mock.calls[0];
    expect(assignmentId).toBe('asg-open');
    expect(body?.challenge).toBe('turnLeft');
    // Xác minh: khung nhìn thẳng nhất + 2 khung quay đầu.
    expect(body?.faceImages).toHaveLength(3);
    expect(body?.latitude).toBeUndefined();

    expect(await screen.findByText(/Chờ quản lý duyệt/)).toBeInTheDocument();
    expect(screen.getByText(/Lý do chờ duyệt: vị trí vào ca ngoài phạm vi bãi/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Kết thúc ca/ })).toBeInTheDocument();
  });

  it('does not ask for the location when the geofence is off (default)', async () => {
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue({ ...openShift(), phase: 'Working' });
    const getPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: getPosition } });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Vào ca/ }));
    const dialog = await screen.findByRole('dialog');

    await waitForCaptureDone(() => expect(clockIn).toHaveBeenCalledTimes(1));
    expect(getPosition).not.toHaveBeenCalled();
    expect(within(dialog).queryByText(/vị trí/i)).not.toBeInTheDocument();
    expect(clockIn.mock.calls[0][1]?.latitude).toBeUndefined();
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('shows the server message when clock-out fails', async () => {
    vi.spyOn(ShiftService, 'getCurrentShift').mockResolvedValue({
      ...openShift(),
      phase: 'Working',
      attendance: {
        clockInAt: '2026-11-04T01:00:00Z',
        clockOutAt: null,
        clockInOutsideGeofence: false,
        clockOutOutsideGeofence: false,
        clockInFace: 'Matched',
        clockOutFace: 'NotChecked',
        reviewStatus: 'AutoApproved',
        workedMinutes: 0,
        nightMinutes: 0,
      },
    });
    const clockOut = vi
      .spyOn(ShiftService, 'clockOut')
      .mockRejectedValue(new ApiError('Đã quá thời gian kết thúc ca, vui lòng gửi giải trình.', 400, undefined, 'ATTENDANCE_OUTSIDE_WINDOW'));

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Kết thúc ca/ }));

    const dialog = await screen.findByRole('dialog');
    await waitForCaptureDone(() => expect(clockOut).toHaveBeenCalledTimes(1));
    expect(
      await within(dialog).findByText('Đã quá thời gian kết thúc ca, vui lòng gửi giải trình.')
    ).toBeInTheDocument();
    // ATTENDANCE_OUTSIDE_WINDOW: gợi ý gửi Giải trình, không mời bấm "Thử lại".
    expect(within(dialog).getByText(/Ngoài khung giờ chấm công/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Thử lại/ })).not.toBeInTheDocument();
  });

  it('submits a correction with the requested times and reason', async () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection').mockResolvedValue({ id: 'corr-1' } as never);

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Giải trình/ }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Giải trình chấm công' })).toBeInTheDocument();
    // Prefilled from the existing clock-in, converted to Vietnam time.
    expect((within(dialog).getByLabelText(/Giờ vào mong muốn/) as HTMLInputElement).value).toBe('2026-11-03T08:12');

    fireEvent.change(within(dialog).getByLabelText(/Giờ ra mong muốn/), { target: { value: '2026-11-03T16:00' } });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Gửi giải trình/ }));

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith('asg-finished', {
      requestedClockIn: '2026-11-03T01:12:00.000Z',
      requestedClockOut: '2026-11-03T09:00:00.000Z',
      reason: 'Quên chấm công ra',
    });
    expect(await screen.findByText(/Đã gửi giải trình/)).toBeInTheDocument();
  });

  it('enrolls a face after the Nghị định 13/2023 consent checkbox', async () => {
    const enroll = vi
      .spyOn(ShiftService, 'enrollFace')
      .mockResolvedValue({ id: 'face-2', status: 'PendingApproval', createdAt: '2026-11-04T02:00:00Z', reviewedAt: null, rejectReason: null, hasApprovedTemplate: false });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng ký khuôn mặt' }));

    const consent = await screen.findByRole('checkbox', { name: /Nghị định 13\/2023/ });
    const continueButton = screen.getByRole('button', { name: 'Tiếp tục' });
    expect(continueButton).toBeDisabled();

    fireEvent.click(consent);
    fireEvent.click(continueButton);

    await waitForCaptureDone(() => expect(enroll).toHaveBeenCalledTimes(1));
    expect(enroll).toHaveBeenCalledWith(expect.arrayContaining([expect.stringContaining('data:image/jpeg')]), 'turnLeft', true);
    expect(enroll.mock.calls[0][0]).toHaveLength(5);
    expect(await screen.findByText(/Đã gửi đăng ký khuôn mặt/)).toBeInTheDocument();
    expect(await screen.findByText('Chờ duyệt')).toBeInTheDocument();
  });

  it('withdraws consent from an approved enrollment', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(approvedFace());
    const withdraw = vi.spyOn(ShiftService, 'withdrawFace').mockResolvedValue(undefined);

    renderPage();
    expect(await screen.findByText('Đã đăng ký – đang dùng để chấm công')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thu hồi đồng ý/ }));

    await waitFor(() => expect(withdraw).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Đã thu hồi đồng ý/)).toBeInTheDocument();
    expect(await screen.findByText('Chưa đăng ký khuôn mặt')).toBeInTheDocument();
  });
});
