import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerStaffPage from '../ManagerStaffPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type { LotStaff } from '@/domain/entities/lot-staff.entity';
import type { LotSchedule, ManagerStaffProfile, ShiftAssignment } from '@/domain/entities/shift.entity';

const lots = (items: { id: string; name: string; isActive?: boolean }[]) => ({
  items: items.map((l) => ({ isActive: true, ...l })),
  page: 1,
  pageSize: 50,
  totalCount: items.length,
  totalPages: 1,
});

const STAFF: Record<string, LotStaff> = {
  'lot-a': {
    lotId: 'lot-a',
    directoryAvailable: true,
    staff: [
      { staffUserId: 's1', fullName: 'Nguyễn An', phoneNumber: '0900000002', isActive: true, assignedFrom: '2026-10-28T08:14:00Z', note: 'Ca sáng' },
      { staffUserId: 's2', fullName: 'Trần Bình', phoneNumber: null, isActive: false, assignedFrom: '2026-10-28T10:00:00Z', note: null },
    ],
  },
  'lot-b': { lotId: 'lot-b', directoryAvailable: true, staff: [] },
};

const TWO_LOTS = lots([{ id: 'lot-a', name: 'Bãi A' }, { id: 'lot-b', name: 'Bãi B' }]);

const sampleProfile = (overrides: Partial<ManagerStaffProfile> = {}): ManagerStaffProfile => ({
  staffUserId: 's1',
  lotId: 'lot-a',
  fullName: 'Nguyễn An',
  phoneNumber: '0900000002',
  isActive: true,
  accountCreatedAt: '2026-10-01T02:00:00Z',
  avatarUrl: null,
  assignedFrom: '2026-10-28T08:14:00Z',
  directoryAvailable: true,
  faceEnrollment: {
    id: 'enr-1',
    status: 'Approved',
    createdAt: '2026-10-29T01:00:00Z',
    reviewedAt: '2026-10-29T02:30:00Z',
    rejectReason: null,
    hasApprovedTemplate: true,
    photos: ['data:image/jpeg;base64,FACEPHOTO'],
  },
  shiftStats: {
    totalShifts: 12,
    completedShifts: 9,
    upcomingShifts: 2,
    workingNow: true,
    totalWorkedMinutes: 2730,
    lateCount: 1,
    absentCount: 0,
    missingClockOutCount: 0,
  },
  recentShifts: [
    {
      assignmentId: 'asg-1',
      workDate: '2026-12-01',
      shiftName: 'Ca sáng',
      position: 'Cổng vào',
      startsAt: '2026-11-30T23:00:00Z',
      endsAt: '2026-12-01T07:00:00Z',
      phase: 'Working',
      clockInAt: '2026-11-30T23:05:00Z',
      clockOutAt: null,
      isLate: false,
      lateMinutes: 0,
      workedMinutes: 0,
    },
  ],
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <ManagerStaffPage />
    </MemoryRouter>
  );

const tableRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);

const emptySchedule = (): LotSchedule => ({
  from: '2026-11-30',
  to: '2026-12-01',
  staff: [],
  assignments: [],
});

const workingShiftFor = (staffUserId: string, overrides: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: `asg-${staffUserId}`,
  shiftId: 'sh-1',
  shiftName: 'Ca sáng',
  staffUserId,
  workDate: '2026-12-01',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-12-01T01:00:00Z',
  endsAt: '2026-12-01T09:00:00Z',
  breakMinutes: 0,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-a',
  lotName: null,
  attendance: null,
  phase: 'Working',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  ...overrides,
});

describe('ManagerStaffPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
    vi.spyOn(ShiftService, 'getManagerStaffProfile').mockResolvedValue(sampleProfile());
    vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue(emptySchedule());
  });

  it('shows the summary cards and one table row per staff member with accurate on-duty / off-duty status', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    const getStaff = vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);
    vi.spyOn(ShiftService, 'getSchedule').mockImplementation(async (lotId) =>
      lotId === 'lot-a' ? { ...emptySchedule(), assignments: [workingShiftFor('s1')] } : emptySchedule()
    );

    renderPage();

    const rows = await screen.findAllByRole('row');
    expect(getStaff).toHaveBeenCalledWith('lot-a');
    expect(getStaff).toHaveBeenCalledWith('lot-b');
    expect(rows).toHaveLength(3);
    expect(screen.getByRole('columnheader', { name: 'Trạng thái' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Trực từ' })).toBeInTheDocument();

    const an = within(tableRows()[0]);
    expect(an.getByRole('rowheader', { name: /Nguyễn An/ })).toBeInTheDocument();
    expect(an.getByText('Ca sáng')).toBeInTheDocument();
    expect(an.getByText('Đang trực')).toBeInTheDocument();
    expect(an.getByText('0900000002')).toBeInTheDocument();
    expect(an.getByText('Bãi A')).toBeInTheDocument();
    expect(an.getByText('28/10/2026 15:14')).toBeInTheDocument();
    expect(within(tableRows()[1]).getByText('Tài khoản đã khoá')).toBeInTheDocument();

    expect(screen.getByText('Tổng số nhân viên').parentElement?.parentElement).toHaveTextContent('2');
    expect(screen.getAllByText('Đang trực')[0].parentElement?.parentElement).toHaveTextContent('1/ 2 nhân viên');
    expect(screen.getByText('Tạm nghỉ').parentElement?.parentElement).toHaveTextContent('0nhân viên');
    expect(screen.queryByText('Đang hoạt động')).not.toBeInTheDocument();

    // The owner assigns / re-notes / unassigns at their lots, but never edits accounts or sees emails
    expect(screen.getByRole('button', { name: 'Phân công nhân viên' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gỡ Nguyễn An khỏi bãi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Điều chuyển|Chỉnh sửa|Mật khẩu/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
    expect(document.title).toBe('Nhân viên – SPACEIN');
  });

  it('shows "Tạm nghỉ" in table and detail modal when active staff has checked out or is not in an active shift', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-a', name: 'Bãi A' }]) as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockResolvedValue({
      lotId: 'lot-a',
      directoryAvailable: true,
      staff: [
        { staffUserId: 's1', fullName: 'Nguyễn An', phoneNumber: '0900000002', isActive: true, assignedFrom: '2026-10-28T08:14:00Z', note: null },
        { staffUserId: 's3', fullName: 'Lê Cúc', phoneNumber: '0900000005', isActive: true, assignedFrom: '2026-10-29T08:00:00Z', note: null },
      ],
    });
    vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      ...emptySchedule(),
      assignments: [
        workingShiftFor('s1'),
        workingShiftFor('s3', { id: 'asg-s3', phase: 'Finished' }),
      ],
    });
    vi.spyOn(ShiftService, 'getManagerStaffProfile').mockResolvedValue(
      sampleProfile({
        staffUserId: 's3',
        fullName: 'Lê Cúc',
        phoneNumber: '0900000005',
        isActive: true,
        shiftStats: {
          totalShifts: 5,
          completedShifts: 5,
          upcomingShifts: 0,
          workingNow: false,
          totalWorkedMinutes: 1200,
          lateCount: 0,
          absentCount: 0,
          missingClockOutCount: 0,
        },
      })
    );

    renderPage();

    const anRow = await screen.findByText('Nguyễn An');
    expect(within(anRow.closest('tr')!).getByText('Đang trực')).toBeInTheDocument();

    const cucRow = screen.getByText('Lê Cúc').closest('tr')!;
    expect(within(cucRow).getByText('Tạm nghỉ')).toBeInTheDocument();
    expect(within(cucRow).queryByText('Đang trực')).not.toBeInTheDocument();
    expect(screen.queryByText('Đang hoạt động')).not.toBeInTheDocument();

    fireEvent.click(within(cucRow).getByText('Lê Cúc'));
    const dialog = await screen.findByRole('dialog', { name: 'Thông tin nhân viên' });
    expect(await within(dialog).findByText('Tạm nghỉ')).toBeInTheDocument();
    expect(within(dialog).queryByText('Đang hoạt động')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Đang trực')).not.toBeInTheDocument();
  });

  it('searches without accents and filters by lot', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);

    renderPage();
    await screen.findByText('Nguyễn An');

    fireEvent.change(screen.getByLabelText('Tìm nhân viên'), { target: { value: 'binh' } });
    expect(tableRows()).toHaveLength(1);
    expect(screen.getByText('Trần Bình')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(tableRows()).toHaveLength(2);
    expect(screen.getByLabelText('Tìm nhân viên')).toHaveFocus();

    fireEvent.change(screen.getByLabelText('Lọc theo bãi'), { target: { value: 'lot-b' } });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Bãi B chưa có nhân viên nào đang trực.')).toBeInTheDocument();
  });

  it('opens a read-only details dialog that closes with Esc and gives focus back', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);

    renderPage();
    const open = await screen.findByRole('button', { name: 'Xem thông tin Nguyễn An' });
    open.focus();
    fireEvent.click(open);

    const dialog = screen.getByRole('dialog', { name: 'Thông tin nhân viên' });
    expect(within(dialog).getByText('Nguyễn An')).toBeInTheDocument();
    expect(within(dialog).getByText('Bãi A')).toBeInTheDocument();
    expect(within(dialog).getByText('28/10/2026 15:14')).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Đóng' })).toHaveFocus();

    expect(await within(dialog).findByText('01/10/2026 09:00')).toBeInTheDocument();
    expect(within(dialog).getByAltText('Ảnh khuôn mặt đã đăng ký của Nguyễn An')).toHaveAttribute(
      'src',
      'data:image/jpeg;base64,FACEPHOTO'
    );
    expect(within(dialog).getByText('Đã duyệt')).toBeInTheDocument();
    expect(within(dialog).getByText('Đang trực')).toBeInTheDocument();
    expect(within(dialog).queryByText('Đang hoạt động')).not.toBeInTheDocument();
    expect(within(dialog).getByText('12')).toBeInTheDocument();
    expect(within(dialog).getByText('45g 30p công')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();
  });

  it('opens the detailed profile dialog when clicking directly on a staff row and retries on error', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);
    const getProfile = vi
      .spyOn(ShiftService, 'getManagerStaffProfile')
      .mockRejectedValueOnce(new ApiError('Không tải được hồ sơ.', 500))
      .mockResolvedValueOnce(sampleProfile());

    renderPage();
    const nameCell = await screen.findByText('Nguyễn An');
    fireEvent.click(nameCell);

    const dialog = screen.getByRole('dialog', { name: 'Thông tin nhân viên' });
    expect(await within(dialog).findByText('Không tải được hồ sơ.')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    expect(await within(dialog).findByAltText('Ảnh khuôn mặt đã đăng ký của Nguyễn An')).toBeInTheDocument();
    expect(getProfile).toHaveBeenCalledTimes(2);
  });

  it('copies the phone number', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sao chép số điện thoại của Nguyễn An' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('0900000002'));
    expect(await screen.findByText('Đã chép')).toBeInTheDocument();
  });

  it('says when a search finds nobody, closes the dialog on the backdrop, and keeps the number when copying fails', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });

    renderPage();
    await screen.findByText('Nguyễn An');

    fireEvent.change(screen.getByLabelText('Tìm nhân viên'), { target: { value: 'không có ai' } });
    expect(screen.getByText('Không tìm thấy nhân viên nào phù hợp.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));

    vi.spyOn(ShiftService, 'getManagerStaffProfile').mockResolvedValue(
      sampleProfile({
        staffUserId: 's2',
        fullName: 'Trần Bình',
        phoneNumber: null,
        isActive: false,
        faceEnrollment: null,
        shiftStats: {
          totalShifts: 0,
          completedShifts: 0,
          upcomingShifts: 0,
          workingNow: false,
          totalWorkedMinutes: 0,
          lateCount: 0,
          absentCount: 0,
          missingClockOutCount: 0,
        },
        recentShifts: [],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem thông tin Trần Bình' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Tài khoản đã khoá')).toBeInTheDocument();
    expect(await within(dialog).findByText('Nhân viên chưa gửi đăng ký khuôn mặt.')).toBeInTheDocument();
    fireEvent.click(dialog.parentElement!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép số điện thoại của Nguyễn An' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
    expect(screen.queryByText('Đã chép')).not.toBeInTheDocument();
    expect(screen.getByText('0900000002')).toBeInTheDocument();
  });

  it('says so when no staff is on duty at any lot', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-b', name: 'Bãi B' }]) as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);

    renderPage();

    expect(await screen.findByText('Chưa có nhân viên nào đang trực tại các bãi của bạn.')).toBeInTheDocument();
  });

  it('asks the owner to contact the admin when no lot is assigned', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([]) as any);
    const getStaff = vi.spyOn(ParkingLotService, 'getLotStaff');

    renderPage();

    expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeInTheDocument();
    expect(getStaff).not.toHaveBeenCalled();
  });

  it('shows the error with a retry button, and loads again on retry', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-a', name: 'Bãi A' }]) as any);
    const getStaff = vi
      .spyOn(ParkingLotService, 'getLotStaff')
      .mockRejectedValueOnce(new ApiError('Không tìm thấy bãi đỗ.', 404))
      .mockImplementation(async (id) => STAFF[id]);

    renderPage();

    expect(await screen.findByText('Không tìm thấy bãi đỗ.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    expect(getStaff).toHaveBeenCalledTimes(2);
  });

  it('still lists the staff when their names could not be loaded', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-a', name: 'Bãi A' }]) as any);
    vi.spyOn(ParkingLotService, 'getLotStaff').mockResolvedValue({
      lotId: 'lot-a',
      directoryAvailable: false,
      staff: [{ staffUserId: 's1', fullName: null, phoneNumber: null, isActive: true, assignedFrom: '2026-10-28T08:14:00Z', note: null }],
    });

    renderPage();

    expect(await screen.findByText('Không rõ tên')).toBeInTheDocument();
    expect(screen.getByText('Không tải được tên nhân viên. Bấm Làm mới để thử lại.')).toBeInTheDocument();
  });

  describe('staff assignment', () => {
    const FREE = [
      { staffUserId: 's3', fullName: 'Lê Cường', phoneNumber: '0900000004' },
      { staffUserId: 's4', fullName: 'Phạm Dung', phoneNumber: null },
    ];

    const setup = () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TWO_LOTS as any);
      const getStaff = vi.spyOn(ParkingLotService, 'getLotStaff').mockImplementation(async (id) => STAFF[id]);
      const getFree = vi.spyOn(ParkingLotService, 'getAvailableStaff').mockResolvedValue(FREE);
      renderPage();
      return { getStaff, getFree };
    };

    it('assigns a free staff member to the chosen lot with a shift note, then reloads the list', async () => {
      const { getStaff, getFree } = setup();
      const assign = vi.spyOn(ParkingLotService, 'assignLotStaff').mockResolvedValue(null);
      await screen.findByText('Nguyễn An');

      fireEvent.click(screen.getByRole('button', { name: 'Phân công nhân viên' }));
      const dialog = screen.getByRole('dialog', { name: 'Phân công nhân viên' });
      expect(within(dialog).getByLabelText(/Bãi/)).toHaveFocus();
      expect(await within(dialog).findByText('Lê Cường')).toBeInTheDocument();
      expect(within(dialog).getByText('Chưa có số điện thoại')).toBeInTheDocument();
      expect(getFree).toHaveBeenCalledTimes(1);

      fireEvent.change(within(dialog).getByLabelText('Tìm nhân viên để phân công'), { target: { value: 'cuong' } });
      expect(within(dialog).queryByText('Phạm Dung')).not.toBeInTheDocument();
      fireEvent.change(within(dialog).getByLabelText(/Bãi/), { target: { value: 'lot-b' } });
      fireEvent.click(within(dialog).getByRole('radio', { name: /Lê Cường/ }));
      fireEvent.change(within(dialog).getByLabelText('Ghi chú ca'), { target: { value: '  Ca tối  ' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Phân công' }));

      await waitFor(() => expect(assign).toHaveBeenCalledWith('lot-b', 's3', 'Ca tối'));
      expect(await screen.findByText('Đã phân công Lê Cường vào Bãi B.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getStaff).toHaveBeenCalledTimes(4));
    });

    it('preselects the filtered lot, asks to pick someone, and refreshes the choices when the person was taken', async () => {
      const { getFree } = setup();
      const assign = vi
        .spyOn(ParkingLotService, 'assignLotStaff')
        .mockRejectedValue(new ApiError('Nhân viên này đang trực ở một bãi khác. Chọn người khác hoặc nhờ Admin gỡ trước.', 409));
      await screen.findByText('Nguyễn An');
      fireEvent.change(screen.getByLabelText('Lọc theo bãi'), { target: { value: 'lot-b' } });

      fireEvent.click(screen.getByRole('button', { name: 'Phân công nhân viên' }));
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByLabelText(/Bãi/)).toHaveValue('lot-b');
      await within(dialog).findByText('Lê Cường');

      fireEvent.click(within(dialog).getByRole('button', { name: 'Phân công' }));
      expect(within(dialog).getByText('Vui lòng chọn nhân viên.')).toBeInTheDocument();
      expect(assign).not.toHaveBeenCalled();

      fireEvent.click(within(dialog).getByRole('radio', { name: /Phạm Dung/ }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Phân công' }));
      expect(await within(dialog).findByText(/đang trực ở một bãi khác/)).toBeInTheDocument();
      await waitFor(() => expect(getFree).toHaveBeenCalledTimes(2));
      expect(await within(dialog).findByRole('radio', { name: /Phạm Dung/ })).not.toBeChecked();

      fireEvent.change(within(dialog).getByLabelText('Tìm nhân viên để phân công'), { target: { value: 'không ai' } });
      expect(within(dialog).getByText('Không tìm thấy nhân viên nào phù hợp.')).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('says when nobody is free, and offers a retry when the list cannot be loaded', async () => {
      const { getFree } = setup();
      getFree.mockRejectedValueOnce(new ApiError('Chưa tải được thông tin nhân viên. Vui lòng thử lại sau.', 503)).mockResolvedValueOnce([]);
      await screen.findByText('Nguyễn An');

      fireEvent.click(screen.getByRole('button', { name: 'Phân công nhân viên' }));
      const dialog = screen.getByRole('dialog');
      expect(await within(dialog).findByText('Chưa tải được thông tin nhân viên. Vui lòng thử lại sau.')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Phân công' })).toBeDisabled();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
      expect(await within(dialog).findByText(/Không còn nhân viên nào chưa có bãi/)).toBeInTheDocument();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('edits the shift note from the row, and keeps the dialog open when saving fails', async () => {
      setup();
      const save = vi
        .spyOn(ParkingLotService, 'updateLotStaffNote')
        .mockRejectedValueOnce(new ApiError('Nhân viên này không trực ở bãi của bạn.', 404))
        .mockResolvedValueOnce(null);
      fireEvent.click(await screen.findByRole('button', { name: 'Sửa ghi chú ca của Nguyễn An' }));

      const dialog = screen.getByRole('dialog', { name: 'Sửa ghi chú ca' });
      const note = within(dialog).getByLabelText('Ghi chú ca');
      expect(note).toHaveValue('Ca sáng');
      expect(note).toHaveFocus();
      fireEvent.change(note, { target: { value: 'Ca chiều' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ghi chú' }));
      expect(await within(dialog).findByText('Nhân viên này không trực ở bãi của bạn.')).toBeInTheDocument();

      fireEvent.change(note, { target: { value: '   ' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu ghi chú' }));
      await waitFor(() => expect(save).toHaveBeenLastCalledWith('lot-a', 's1', null));
      expect(await screen.findByText('Đã cập nhật ghi chú của Nguyễn An.')).toBeInTheDocument();
    });

    it('asks before taking someone off duty, from the row or from the details dialog', async () => {
      setup();
      const unassign = vi
        .spyOn(ParkingLotService, 'unassignLotStaff')
        .mockRejectedValueOnce(new Error('Mất kết nối'))
        .mockResolvedValueOnce(undefined);

      fireEvent.click(await screen.findByRole('button', { name: 'Xem thông tin Trần Bình' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gỡ khỏi bãi' }));

      const dialog = screen.getByRole('dialog', { name: 'Gỡ khỏi bãi' });
      expect(dialog).toHaveTextContent('Gỡ Trần Bình khỏi Bãi A?');
      expect(unassign).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ khỏi bãi' }));
      expect(await within(dialog).findByText('Mất kết nối')).toBeInTheDocument();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ khỏi bãi' }));
      await waitFor(() => expect(unassign).toHaveBeenLastCalledWith('lot-a', 's2'));
      expect(await screen.findByText('Đã gỡ Trần Bình khỏi Bãi A.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      expect(screen.queryByText('Đã gỡ Trần Bình khỏi Bãi A.')).not.toBeInTheDocument();
    });

    it('opens the note editor from the details dialog', async () => {
      setup();
      fireEvent.click(await screen.findByRole('button', { name: 'Xem thông tin Nguyễn An' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sửa ghi chú' }));
      expect(screen.getByRole('dialog', { name: 'Sửa ghi chú ca' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('sends a signed-in non-manager back to their own home page', () => {
    useUserStore.getState().login({ name: 'Admin', role: 'admin' });
    const getLots = vi.spyOn(ParkingLotService, 'getMyLots');

    render(
      <MemoryRouter initialEntries={['/manager/staff']}>
        <ManagerStaffPage />
      </MemoryRouter>
    );

    expect(screen.queryByRole('heading', { name: 'Nhân viên' })).not.toBeInTheDocument();
    expect(getLots).not.toHaveBeenCalled();
  });
});
