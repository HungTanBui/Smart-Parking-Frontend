import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import ManagerShiftsPage from '../ManagerShiftsPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ShiftService } from '@/services/api/shift.service';
import { PayrollService } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type {
  AttendanceLock,
  AttendanceRow,
  AttendanceSummaryRow,
  Correction,
  FaceEnrollmentInfo,
  LotSchedule,
  Shift,
  ShiftAssignment,
} from '@/domain/entities/shift.entity';

const lots = (items: { id: string; name: string; isActive?: boolean }[]) => ({
  items: items.map((l) => ({ code: l.id.toUpperCase(), isActive: true, ...l })),
  page: 1,
  pageSize: 50,
  totalCount: items.length,
  totalPages: 1,
});

const TWO_LOTS = lots([
  { id: 'lot-a', name: 'Bãi A' },
  { id: 'lot-b', name: 'Bãi B' },
]);

const shift = (overrides: Partial<Shift> = {}): Shift => ({
  id: 'shift-1',
  name: 'Ca sáng',
  startTime: '06:00',
  endTime: '14:00',
  breakMinutes: 30,
  breakStartTime: null,
  breakEndTime: null,
  isOvernight: false,
  paidMinutes: 450,
  isActive: true,
  ...overrides,
});

const assignment = (overrides: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: 'asg-1',
  shiftId: 'shift-1',
  shiftName: 'Ca sáng',
  staffUserId: 's1',
  workDate: '2026-11-02',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-11-01T23:00:00Z',
  endsAt: '2026-11-02T07:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-a',
  lotName: null,
  attendance: null,
  phase: 'Upcoming',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  ...overrides,
});

const schedule = (overrides: Partial<LotSchedule> = {}): LotSchedule => ({
  from: '2026-11-02',
  to: '2026-11-08',
  staff: [
    { staffUserId: 's1', fullName: 'Nguyễn An' },
    { staffUserId: 's2', fullName: 'Trần Bình' },
  ],
  assignments: [assignment()],
  ...overrides,
});

const attendanceRow = (overrides: Partial<AttendanceRow> = {}): AttendanceRow => ({
  assignmentId: 'asg-1',
  staffUserId: 's1',
  fullName: 'Nguyễn An',
  workDate: '2026-11-02',
  shiftName: 'Ca sáng',
  startsAt: '2026-11-01T23:00:00Z',
  endsAt: '2026-11-02T07:00:00Z',
  clockInAt: '2026-11-01T23:12:00Z',
  clockOutAt: '2026-11-02T07:03:00Z',
  phase: 'Finished',
  isLate: true,
  lateMinutes: 12,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  workedMinutes: 471,
  nightMinutes: 0,
  clockInOutsideGeofence: true,
  clockOutOutsideGeofence: false,
  clockInFace: 'Mismatch',
  clockOutFace: 'Matched',
  reviewStatus: 'PendingReview',
  hasPendingCorrection: false,
  isLocked: false,
  ...overrides,
});

const correction = (overrides: Partial<Correction> = {}): Correction => ({
  id: 'corr-1',
  assignmentId: 'asg-1',
  staffName: 'Nguyễn An',
  requestedClockIn: '2026-11-01T23:00:00Z',
  requestedClockOut: '2026-11-02T07:00:00Z',
  reason: 'Quên chấm công, camera xác nhận',
  status: 'Pending',
  createdAt: '2026-11-02T08:00:00Z',
  reviewedAt: null,
  reviewNote: null,
  staffUserId: 's1',
  ...overrides,
});

const summaryRow = (overrides: Partial<AttendanceSummaryRow> = {}): AttendanceSummaryRow => ({
  staffUserId: 's1',
  fullName: 'Nguyễn An',
  shifts: 5,
  workedMinutes: 2250,
  nightMinutes: 0,
  lateCount: 1,
  earlyLeaveCount: 0,
  absentCount: 1,
  missingClockOutCount: 0,
  pendingCount: 1,
  ...overrides,
});

/** One page of results, like the paged list endpoints return. */
const paged = <T,>(items: T[], page = 1, totalCount = items.length) => ({
  items,
  page,
  pageSize: 20,
  totalCount,
  totalPages: Math.max(1, Math.ceil(totalCount / 20)),
});

const lock = (overrides: Partial<AttendanceLock> = {}): AttendanceLock => ({
  id: 'lock-1',
  lotId: 'lot-a',
  from: '2026-10-01',
  to: '2026-10-31',
  fromDate: '2026-10-01',
  toDate: '2026-10-31',
  lockedBy: 'm1',
  lockedAt: '2026-11-01T02:00:00Z',
  ...overrides,
});

const enrollment = (overrides: Partial<FaceEnrollmentInfo> = {}): FaceEnrollmentInfo => ({
  id: 'enr-1',
  status: 'PendingApproval',
  createdAt: '2026-11-02T02:00:00Z',
  reviewedAt: null,
  rejectReason: null,
  staffUserId: 's1',
  staffName: 'Nguyễn An',
  consentAt: '2026-11-02T02:00:00Z',
  photos: ['data:image/jpeg;base64,abc'],
  ...overrides,
});

const renderPage = (url = '/manager/shifts') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <><ManagerShiftsPage /><Toaster position="top-right" /></>
    </MemoryRouter>
  );

const setup = (url = '/manager/shifts') => {
  vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
  vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift()]);
  vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue(schedule());
  vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([
    { id: 'pos-1', name: 'Cổng vào', sortOrder: 10, isActive: true },
    { id: 'pos-2', name: 'Trực quầy', sortOrder: 20, isActive: true },
  ]);
  vi.spyOn(ShiftService, 'getAttendance').mockResolvedValue(paged([attendanceRow()]));
  vi.spyOn(ShiftService, 'getAttendanceHistory').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'getCorrections').mockResolvedValue(paged([correction()]));
  vi.spyOn(ShiftService, 'getSummary').mockResolvedValue([summaryRow()]);
  vi.spyOn(ShiftService, 'getLocks').mockResolvedValue([lock()]);
  vi.spyOn(ShiftService, 'getFaceEnrollments').mockResolvedValue(paged([enrollment()]));
  vi.spyOn(PayrollService, 'getLotOvertime').mockResolvedValue([]);
  vi.spyOn(PayrollService, 'getLotLeave').mockResolvedValue([]);
  vi.spyOn(PayrollService, 'getLotSwaps').mockResolvedValue([]);
  renderPage(url);
};

const openTab = async (name: RegExp) => {
  fireEvent.click(await screen.findByRole('tab', { name }));
};

describe('ManagerShiftsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // The fixtures live in the week of Mon 02/11/2026: pin "today" there (only Date, timers stay real)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-02T03:00:00Z'));
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the lot selector and the five tabs, switching tab content', async () => {
    setup();

    expect(await screen.findByRole('heading', { name: /Ca & chấm công/ })).toBeInTheDocument();
    expect(document.title).toBe('Ca & chấm công – SPACEIN');
    expect(screen.getByLabelText('Chọn bãi')).toHaveValue('lot-a');

    const main = screen.getByRole('tablist', { name: 'Ca và chấm công' });
    expect(within(main).getAllByRole('tab').map((t) => t.textContent?.replace(/\d+$/, ''))).toEqual([
      'Thiết lập ca',
      'Lịch phân công',
      'Chấm công',
      'Cần duyệt',
      'Lương',
    ]);

    // Thiết lập ca → Ca làm is the default
    expect(await screen.findByRole('columnheader', { name: 'Tên ca' })).toBeInTheDocument();
    expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    expect(screen.getByText('06:00–14:00')).toBeInTheDocument();
    expect(ShiftService.getShifts).toHaveBeenCalledWith('lot-a', true);

    await openTab(/Lịch phân công/);
    expect(await screen.findByRole('columnheader', { name: 'Ca' })).toBeInTheDocument();
    expect(screen.getAllByText('Nguyễn An').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Ca sáng .*Cổng vào ngày 02\/11\/2026 của Nguyễn An/ })).toBeInTheDocument();
  });

  it('shows the attendance board with bad badges and filters by status', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=attendance');

    expect(await screen.findByRole('columnheader', { name: 'Pha' })).toBeInTheDocument();
    expect(screen.getByText('Trễ 12p')).toBeInTheDocument();
    expect(screen.getByText('Vào ngoài vùng')).toBeInTheDocument();
    expect(screen.getByText('Không khớp')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Bảng chấm công' })).getByText('Chờ duyệt')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'late' } });
    await waitFor(() =>
      expect(ShiftService.getAttendance).toHaveBeenLastCalledWith('lot-a', expect.objectContaining({ status: 'late' }), 1, expect.any(Number))
    );
  });

  it('creates a shift after validating the form, then reloads the list', async () => {
    setup();
    const create = vi.spyOn(ShiftService, 'createShift').mockResolvedValue(shift());
    await screen.findByText('Ca sáng');

    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    const dialog = screen.getByRole('dialog', { name: 'Tạo ca làm việc' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo ca' }));

    expect(await within(dialog).findByText('Vui lòng nhập tên ca.')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Tên ca/), { target: { value: '  Ca tối  ' } });
    fireEvent.change(within(dialog).getByLabelText(/Giờ bắt đầu/), { target: { value: '22:00' } });
    fireEvent.change(within(dialog).getByLabelText(/Giờ kết thúc/), { target: { value: '06:00' } });
    expect(within(dialog).getByText('Ca qua đêm: kết thúc vào ngày hôm sau.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Nghỉ \(phút\)/), { target: { value: '30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo ca' }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith('lot-a', { name: 'Ca tối', startTime: '22:00', endTime: '06:00', breakMinutes: 30, breakStartTime: '01:45' })
    );
    expect(await screen.findByText('Đã tạo ca làm việc.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(ShiftService.getShifts).toHaveBeenCalledTimes(2));
  });

  it('assigns a shift over several days from the schedule', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    const assign = vi.spyOn(ShiftService, 'assignShifts').mockResolvedValue([assignment(), assignment({ id: 'asg-2' })]);

    await screen.findByRole('columnheader', { name: 'Ca' });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    const dialog = screen.getByRole('dialog', { name: 'Phân công ca' });

    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Ngày 03/11/2026' }));
    fireEvent.change(within(dialog).getByLabelText(/Vị trí/), { target: { value: 'pos-2' } });
    fireEvent.change(within(dialog).getByLabelText(/Ghi chú/), { target: { value: 'Trực quầy chính' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phân công' }));

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'lot-a',
        expect.objectContaining({
          shiftId: 'shift-1',
          staffUserId: 's1',
          positionId: 'pos-2',
          note: 'Trực quầy chính',
        })
      )
    );
    const request = assign.mock.calls[0][1];
    expect(request.dates).toHaveLength(2);
    expect(await screen.findByText('Đã phân công 2 ca.')).toBeInTheDocument();
  });

  it('approves the selected attendance rows and reports skipped ones', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=attendance');
    const approve = vi.spyOn(ShiftService, 'approveAttendance').mockResolvedValue({ approved: 1, skipped: 1 });

    await screen.findByRole('columnheader', { name: 'Pha' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn Nguyễn An ngày 02/11/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt (1)' }));

    await waitFor(() => expect(approve).toHaveBeenCalledWith('lot-a', ['asg-1']));
    expect(await screen.findByText(/Đã duyệt 1 dòng chấm công\. 1 dòng bị bỏ qua/)).toBeInTheDocument();
  });

  it('requires a note before rejecting a correction', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=approvals&view=corrections');
    const reject = vi.spyOn(ShiftService, 'rejectCorrection').mockResolvedValue(correction({ status: 'Rejected' }));

    await screen.findByRole('columnheader', { name: 'Giờ đề nghị' });
    fireEvent.click(screen.getByRole('button', { name: 'Xem & xử lý' }));
    const dialog = screen.getByRole('dialog', { name: 'Giải trình chấm công' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));
    expect(await within(dialog).findByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
    expect(reject).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Lý do từ chối/), { target: { value: 'Giờ không khớp camera' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));

    await waitFor(() => expect(reject).toHaveBeenCalledWith('lot-a', 'corr-1', 'Giờ không khớp camera'));
    expect(await screen.findByText('Đã từ chối giải trình của Nguyễn An.')).toBeInTheDocument();
  });

  it('downloads the summary CSV through the service', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=summary');
    const download = vi
      .spyOn(ShiftService, 'downloadSummaryCsv')
      .mockResolvedValue({ blob: new Blob(['csv']), fileName: 'cham-cong.csv' });
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    // jsdom logs a "navigation" warning for the download anchor
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    fireEvent.click(await screen.findByRole('button', { name: 'Tải CSV' }));

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(click.mock.contexts[0]).toHaveProperty('download', 'cham-cong.csv');

    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download.mock.calls[0][0]).toBe('lot-a');
    expect(download.mock.calls[0][1]).toMatch(/^\d{4}-\d{2}-01$/);
  });

  it('opens a locked period in a dialog with its summary and a CSV download', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=summary');
    const download = vi
      .spyOn(ShiftService, 'downloadSummaryCsv')
      .mockResolvedValue({ blob: new Blob(['csv']), fileName: 'ky-10.csv' });
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    fireEvent.click(await screen.findByRole('button', { name: /01\/10\/2026 – 31\/10\/2026/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Kỳ công 01/10/2026 – 31/10/2026' });
    await waitFor(() => expect(ShiftService.getSummary).toHaveBeenLastCalledWith('lot-a', '2026-10-01', '2026-10-31'));
    expect(within(dialog).getByText('Kỳ đã chốt')).toBeInTheDocument();
    expect(await within(dialog).findByRole('region', { name: 'Tổng hợp công của kỳ' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Tải CSV/ }));
    await waitFor(() => expect(download).toHaveBeenCalledWith('lot-a', '2026-10-01', '2026-10-31'));
  });

  it('pages the attendance board through the server', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=attendance');
    vi.mocked(ShiftService.getAttendance).mockResolvedValue(paged([attendanceRow()], 1, 45));
    fireEvent.click(await screen.findByRole('button', { name: /Làm mới/ }));
    expect(await screen.findByText('45')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    await waitFor(() =>
      expect(ShiftService.getAttendance).toHaveBeenCalledWith('lot-a', expect.objectContaining({ status: 'all' }), 2, expect.any(Number))
    );
  });

  it('lists the lot positions and adds a new one', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=positions');
    const create = vi
      .spyOn(ShiftService, 'createPosition')
      .mockResolvedValue({ id: 'pos-3', name: 'Khu sạc EV', sortOrder: 30, isActive: true });

    expect(await screen.findByRole('columnheader', { name: 'Tên vị trí' })).toBeInTheDocument();
    expect(screen.getByText('Trực quầy')).toBeInTheDocument();
    expect(ShiftService.getPositions).toHaveBeenCalledWith('lot-a', true);

    fireEvent.click(screen.getByRole('button', { name: 'Thêm vị trí' }));
    const dialog = screen.getByRole('dialog', { name: 'Thêm vị trí' });
    expect(within(dialog).getByLabelText(/Thứ tự hiển thị/)).toHaveValue(30);
    fireEvent.change(within(dialog).getByLabelText(/Tên vị trí/), { target: { value: ' Khu sạc EV ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));

    await waitFor(() => expect(create).toHaveBeenCalledWith('lot-a', { name: 'Khu sạc EV', sortOrder: 30 }));
    expect(await screen.findByText('Đã thêm vị trí Khu sạc EV.')).toBeInTheDocument();
  });

  it('shows the hours and the fixed break on each schedule chip', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    await screen.findByRole('columnheader', { name: 'Ca' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Cách xem lịch' }), { target: { value: 'staff' } });
    await screen.findByRole('columnheader', { name: 'Nhân viên' });
    vi.mocked(ShiftService.getSchedule).mockResolvedValue({
      ...schedule(),
      assignments: [
        assignment({ breakStartsAt: '2026-11-02T03:00:00Z', breakEndsAt: '2026-11-02T03:30:00Z' }),
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/ }));
    expect(await screen.findByText('nghỉ 10:00–10:30')).toBeInTheDocument();
    const chip = screen.getByRole('button', { name: /Ca sáng 06:00–14:00 Cổng vào ngày 02\/11\/2026/ });
    expect(within(chip).getByText('06:00–14:00')).toBeInTheDocument();
  });

  it('lists shifts as rows by default, flags empty days and preselects the shift when adding', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    expect(await screen.findByRole('columnheader', { name: 'Ca' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Cách xem lịch' })).toHaveValue('shift');
    expect(screen.getAllByText('Chưa có ai').length).toBeGreaterThan(0);
    expect(screen.getByRole('row', { name: /Số người trực/ })).toHaveTextContent('1');
    expect(screen.getByText(/Tổng giờ tuần/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Phân công Ca sáng ngày 03/11/2026' }));
    const dialog = screen.getByRole('dialog', { name: 'Phân công ca' });
    expect(within(dialog).getByRole('checkbox', { name: 'Ngày 03/11/2026' })).toBeChecked();
  });

  it('sums up a busy cell and lists everyone on that shift when opened', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    await screen.findByRole('columnheader', { name: 'Ca' });
    vi.mocked(ShiftService.getSchedule).mockResolvedValue({
      ...schedule(),
      assignments: [assignment(), assignment({ id: 'asg-2', staffUserId: 's2' })],
    });
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/ }));

    const cell = await screen.findByRole('button', { name: 'Ca sáng ngày 02/11/2026: 2 người' });
    expect(within(cell).getByText('+1 người khác')).toBeInTheDocument();

    fireEvent.click(cell);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Nguyễn An')).toBeInTheDocument();
    expect(within(dialog).getByText('Trần Bình')).toBeInTheDocument();
  });

  it('shows the server message for SHIFT_OVERLAP when assigning', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    vi.spyOn(ShiftService, 'assignShifts').mockRejectedValue(
      new ApiError('Nhân viên đã có ca làm việc trùng thời gian. (2026-11-03)', 400, undefined, 'SHIFT_OVERLAP')
    );

    await screen.findByRole('columnheader', { name: 'Ca' });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    const dialog = screen.getByRole('dialog', { name: 'Phân công ca' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phân công' }));

    expect(await within(dialog).findByText('Nhân viên đã có ca làm việc trùng thời gian. (2026-11-03)')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows pending face enrollments and approves one', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=face');
    const approve = vi.spyOn(ShiftService, 'approveFaceEnrollment').mockResolvedValue(enrollment({ status: 'Approved' }));

    expect(await screen.findByAltText('Ảnh đăng ký khuôn mặt 1 của Nguyễn An')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));

    await waitFor(() => expect(approve).toHaveBeenCalledWith('lot-a', 'enr-1'));
    expect(await screen.findByText('Đã duyệt khuôn mặt của Nguyễn An.')).toBeInTheDocument();
  });

  it('warns about labour-law problems in the week schedule', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=schedule');
    await screen.findByRole('columnheader', { name: 'Ca' });
    expect(screen.queryByRole('status', { name: 'Cảnh báo luật lao động' })).not.toBeInTheDocument();

    vi.mocked(ShiftService.getSchedule).mockResolvedValue({
      ...schedule(),
      warnings: [
        { staffUserId: 's1', code: 'SHORT_REST_BETWEEN_SHIFTS', date: '2026-11-03', message: 'Chỉ nghỉ 8 giờ giữa hai ca (luật: tối thiểu 12 giờ).' },
        { staffUserId: 's2', code: 'OVER_WEEKLY_HOURS', date: '2026-11-02', message: 'Làm 56 giờ trong tuần (luật: tối đa 48 giờ).' },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/ }));

    const box = await screen.findByRole('status', { name: 'Cảnh báo luật lao động' });
    expect(within(box).getByText('Lịch tuần này vi phạm thời giờ làm việc (2)')).toBeInTheDocument();
    expect(within(box).getByText('Nguyễn An')).toBeInTheDocument();
    expect(within(box).getByText('Trần Bình')).toBeInTheDocument();
    expect(within(box).getByText(/Chỉ nghỉ 8 giờ giữa hai ca/)).toBeInTheDocument();
    expect(within(box).getByText(/Làm 56 giờ trong tuần/)).toBeInTheDocument();
  });

  it('switches the parts of a tab, keeping them in the link, and opens old links in the right place', async () => {
    setup();
    await screen.findByText('Ca sáng');

    const setupParts = screen.getByRole('tablist', { name: 'Phần của Thiết lập ca' });
    fireEvent.click(within(setupParts).getByRole('tab', { name: /Vị trí/ }));
    expect(await screen.findByText('Trực quầy')).toBeInTheDocument();
    expect(within(setupParts).getByRole('tab', { name: /Vị trí/ })).toHaveAttribute('aria-selected', 'true');

    await openTab(/^Chấm công$/);
    const attendanceParts = screen.getByRole('tablist', { name: 'Phần của Chấm công' });
    expect(within(attendanceParts).getByRole('tab', { name: /Bảng chấm công/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(attendanceParts).getByRole('tab', { name: /Tổng hợp & chốt kỳ/ }));
    expect(await screen.findByRole('button', { name: 'Chốt kỳ công' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem & xử lý' })).not.toBeInTheDocument();
  });

  it('opens an old summary link on the attendance summary, and an unknown view on the first part', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=summary');
    expect(await screen.findByRole('button', { name: 'Chốt kỳ công' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Chấm công$/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the first part when the view in the link is unknown', async () => {
    setup('/manager/shifts?lotId=lot-a&tab=setup&view=nope');
    expect(await screen.findByText('Ca sáng')).toBeInTheDocument();
  });

  it('counts what waits for the manager on the approvals tab and each of its parts', async () => {
    setup();
    vi.mocked(PayrollService.getLotOvertime).mockResolvedValue([{ id: 'o-1' }, { id: 'o-2' }] as never);
    vi.mocked(PayrollService.getLotSwaps).mockRejectedValue(new Error('down'));

    const approvals = await screen.findByRole('tab', { name: /Cần duyệt/ });
    // 1 correction + 1 face enrollment (the overtime mock above lands on the next reload)
    await waitFor(() => expect(within(approvals).getByLabelText(/đang chờ/)).toBeInTheDocument());
    fireEvent.click(approvals);
    const parts = screen.getByRole('tablist', { name: 'Loại việc cần duyệt' });
    expect(within(parts).getByRole('tab', { name: /Giải trình/ })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('button', { name: 'Xem & xử lý' })).toBeInTheDocument();
    expect(PayrollService.getLotOvertime).toHaveBeenCalledWith('lot-a', 'Pending');
    expect(PayrollService.getLotSwaps).toHaveBeenCalledWith('lot-a', 'Accepted');

    fireEvent.click(within(parts).getByRole('tab', { name: /Khuôn mặt/ }));
    expect(await screen.findByAltText('Ảnh đăng ký khuôn mặt 1 của Nguyễn An')).toBeInTheDocument();
    fireEvent.click(within(parts).getByRole('tab', { name: /Nghỉ phép/ }));
    expect(await screen.findByText('Chưa có đơn nghỉ.')).toBeInTheDocument();
    expect(screen.queryByText('Chưa có đơn làm thêm giờ.')).not.toBeInTheDocument();
    fireEvent.click(within(parts).getByRole('tab', { name: /Đổi ca/ }));
    expect(await screen.findByText(/Chưa có yêu cầu đổi ca/)).toBeInTheDocument();
  });

  it('opens the requests and payroll tabs of the selected lot', async () => {
    vi.spyOn(PayrollService, 'getLotPeriods').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getLotProfiles').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getGrades').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValue({ parkingLotId: 'lot-a', region: 1, weeklyRestDay: 'Sunday', isDefault: true });
    setup();

    await openTab(/Cần duyệt/);
    fireEvent.click(within(screen.getByRole('tablist', { name: 'Loại việc cần duyệt' })).getByRole('tab', { name: /Làm thêm giờ/ }));
    expect(await screen.findByText('Chưa có đơn làm thêm giờ.')).toBeInTheDocument();
    expect(PayrollService.getLotOvertime).toHaveBeenCalledWith('lot-a');

    await openTab(/^Lương$/);
    expect(await screen.findByText('Bãi chưa có nhân viên trực.')).toBeInTheDocument();
    expect(PayrollService.getLotPeriods).toHaveBeenCalledWith('lot-a');
  });

  it('asks the owner to contact the admin when no lot is assigned', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([]) as any);
    const getShifts = vi.spyOn(ShiftService, 'getShifts');

    renderPage();

    expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeInTheDocument();
    expect(getShifts).not.toHaveBeenCalled();
  });

  it('sends a signed-in non-manager back to their own home page', () => {
    useUserStore.getState().login({ name: 'Admin', role: 'admin' });
    const getLots = vi.spyOn(ParkingLotService, 'getMyLots');

    renderPage();

    expect(screen.queryByRole('heading', { name: /Ca & chấm công/ })).not.toBeInTheDocument();
    expect(getLots).not.toHaveBeenCalled();
  });
});
