import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { StaffTransferModal } from '../StaffTransferModal';
import { staffAssignmentService, StaffAssignmentItem } from '@/services/api/staff-assignment.service';
import { userService, StaffUserItem } from '@/services/api/user.service';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const lots = [
  { id: 'lot-1', name: 'Bãi Trung Tâm' },
  { id: 'lot-2', name: 'Bãi Sân Bay' },
];

const staffList: StaffUserItem[] = [
  {
    userId: 'st-1',
    email: 'an@spacein.vn',
    fullName: 'Nguyễn Văn An',
    phoneNumber: '0901112222',
    status: true,
    roleName: 'Staff',
    createdAt: '2026-10-01T12:00:00Z',
  },
  {
    userId: 'st-2',
    email: 'binh@spacein.vn',
    fullName: 'Trần Bình',
    phoneNumber: '',
    status: true,
    roleName: 'Staff',
    createdAt: 'invalid-date',
  },
];

const assignments: StaffAssignmentItem[] = [
  {
    id: 'as-1',
    staffUserId: 'st-1',
    parkingLotId: 'lot-1',
    lotName: 'Bãi Trung Tâm',
    lotCode: 'LOT-1',
    assignedFrom: '2026-10-01T12:00:00Z',
    isActive: true,
  },
];

describe('StaffTransferModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T12:00:00Z'));
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <StaffTransferModal isOpen={false} onClose={vi.fn()} lots={lots} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('fetches staff & assignments when props are not provided and initializes fields', async () => {
    const getAssignSpy = vi
      .spyOn(staffAssignmentService, 'getAssignments')
      .mockResolvedValueOnce({ success: true, message: 'OK', data: assignments });
    const getStaffSpy = vi
      .spyOn(userService, 'getStaffUsers')
      .mockResolvedValueOnce({ success: true, message: 'OK', data: { items: staffList } as any });

    render(
      <StaffTransferModal
        isOpen
        onClose={vi.fn()}
        lots={lots}
        initialStaffUserId="st-1"
      />
    );

    await waitFor(() => {
      expect(getAssignSpy).toHaveBeenCalledWith({ activeOnly: true });
      expect(getStaffSpy).toHaveBeenCalledWith({ pageSize: 50 });
    });

    expect(await screen.findByDisplayValue('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByLabelText('Email đăng nhập')).toHaveValue('an@spacein.vn');
    expect(screen.getByLabelText('Email đăng nhập')).toHaveAttribute('readonly');
    expect(screen.getByText('Bãi hiện tại: Bãi Trung Tâm')).toBeInTheDocument();
    expect(screen.getByText('01/10/2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  });

  it('updates profile and transfers assigned lot, then calls onSuccess and onClose', async () => {
    const updateSpy = vi
      .spyOn(userService, 'updateStaffUser')
      .mockResolvedValueOnce({ success: true, message: 'OK' });
    const transferSpy = vi
      .spyOn(staffAssignmentService, 'transferStaff')
      .mockResolvedValueOnce({ success: true, message: 'OK', data: assignments[0] });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    const { container } = render(
      <StaffTransferModal
        isOpen
        onClose={onClose}
        lots={lots}
        initialStaffUserId="st-1"
        staffList={staffList}
        assignments={assignments}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Nguyễn Văn An Mới' },
    });
    const lotSelect = container.querySelectorAll('select')[0];
    fireEvent.change(lotSelect, { target: { value: 'lot-2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(updateSpy).toHaveBeenCalledWith('st-1', {
      fullName: 'Nguyễn Văn An Mới',
      phoneNumber: '0901112222',
    });
    expect(transferSpy).toHaveBeenCalledWith({
      staffUserId: 'st-1',
      targetLotId: 'lot-2',
    });
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật thông tin nhân sự!');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('assigns unassigned staff, validates blank fullName, and handles transfer error', async () => {
    const assignSpy = vi
      .spyOn(staffAssignmentService, 'assignStaff')
      .mockResolvedValueOnce({ success: false, message: 'Bãi đã đủ nhân viên' });

    const { container } = render(
      <StaffTransferModal
        isOpen
        onClose={vi.fn()}
        lots={lots}
        staffList={staffList}
        assignments={assignments}
      />
    );

    const selects = container.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'st-2' } });
    expect(screen.getByText('3 ngày')).toBeInTheDocument();

    // Blank name validation
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: '   ' },
    });
    fireEvent.submit(container.querySelector('form')!);
    expect(toast.error).toHaveBeenCalledWith('Họ và tên nhân viên không được để trống.');

    // Restore name & try assign lot -> fails
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Trần Bình' },
    });
    fireEvent.change(selects[1], { target: { value: 'lot-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(assignSpy).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith('Bãi đã đủ nhân viên');
  });

  it('revokes current lot assignment via quick button and handles failure', async () => {
    const revokeSpy = vi
      .spyOn(staffAssignmentService, 'revokeAssignment')
      .mockResolvedValueOnce({ success: false, message: 'Không thể gỡ' })
      .mockResolvedValueOnce({ success: true, message: 'OK', data: true });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <StaffTransferModal
        isOpen
        onClose={onClose}
        lots={lots}
        initialStaffUserId="st-1"
        staffList={staffList}
        assignments={assignments}
        onSuccess={onSuccess}
      />
    );

    const revokeBtn = screen.getByRole('button', { name: 'Gỡ khỏi bãi hiện tại' });
    fireEvent.click(revokeBtn);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không thể gỡ'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(revokeBtn);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(revokeSpy).toHaveBeenCalledWith('as-1', 'Gỡ khỏi bãi hiện tại');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('handles alternate API shapes in loadData, form guard validations, phone clearing, unassigning via select, and API exceptions', async () => {
    // 1. Alternate loadData shapes: assignments as { items }, staff as direct array, then raw array / non-array
    vi.spyOn(staffAssignmentService, 'getAssignments')
      .mockResolvedValueOnce({ success: true, message: 'OK', data: { items: assignments } as never })
      .mockResolvedValueOnce(assignments as never)
      .mockResolvedValueOnce({ success: true, message: 'OK', data: {} as never });
    vi.spyOn(userService, 'getStaffUsers')
      .mockResolvedValueOnce({ success: true, message: 'OK', data: staffList as never })
      .mockResolvedValueOnce(staffList as never)
      .mockResolvedValueOnce({ success: true, message: 'OK', data: {} as never });

    const { unmount } = render(<StaffTransferModal isOpen onClose={vi.fn()} lots={lots} />);
    await waitFor(() => expect(staffAssignmentService.getAssignments).toHaveBeenCalledTimes(1));

    // Submit with no staff selected -> toast error
    fireEvent.submit(document.querySelector('form')!);
    expect(toast.error).toHaveBeenCalledWith('Vui lòng chọn nhân viên cần thao tác.');
    unmount();

    const secondLoad = render(<StaffTransferModal isOpen onClose={vi.fn()} lots={lots} />);
    await waitFor(() => expect(staffAssignmentService.getAssignments).toHaveBeenCalledTimes(2));
    secondLoad.unmount();

    const thirdLoad = render(<StaffTransferModal isOpen onClose={vi.fn()} lots={lots} />);
    await waitFor(() => expect(staffAssignmentService.getAssignments).toHaveBeenCalledTimes(3));
    thirdLoad.unmount();

    // 2. Staff with >=10 day/month createdAt, submit when !canSave, profile update error with & without lot change, and unassign via dropdown
    const octNovStaff: StaffUserItem[] = [
      {
        userId: 'st-1',
        email: 'an@spacein.vn',
        fullName: 'Nguyễn Văn An',
        phoneNumber: '0901112222',
        status: true,
        roleName: 'Staff',
        createdAt: '2026-10-12T12:00:00Z',
      },
    ];

    const updateSpy = vi
      .spyOn(userService, 'updateStaffUser')
      .mockRejectedValueOnce({}) // profile error without lot change -> stops early with fallback msg
      .mockResolvedValueOnce({ success: false, message: 'Fail' }); // profile returns success: false while lot changes
    const revokeSpy = vi
      .spyOn(staffAssignmentService, 'revokeAssignment')
      .mockResolvedValueOnce({ success: false, message: '' }) // unassign via select fails with fallback msg
      .mockRejectedValueOnce({}); // quick revoke throws exception

    const { container, unmount: unmountMain } = render(
      <StaffTransferModal
        isOpen
        onClose={vi.fn()}
        lots={lots}
        initialStaffUserId="st-1"
        staffList={octNovStaff}
        assignments={assignments}
      />
    );

    expect(screen.getByText('12/10/2026')).toBeInTheDocument();
    expect(screen.getByText('3 ngày')).toBeInTheDocument();

    // Direct submit when nothing changed (!canSave) -> returns early
    fireEvent.submit(container.querySelector('form')!);
    expect(updateSpy).not.toHaveBeenCalled();

    // Clear phone number -> profile changed, updateStaffUser rejects -> stops early
    fireEvent.change(screen.getByPlaceholderText('0912 345 678'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Có lỗi xảy ra khi cập nhật thông tin nhân viên.')
    );

    // Now also unassign lot via dropdown (targetLotId = '') -> updateStaffUser returns success:false, revokeAssignment returns success:false
    const lotSelect = container.querySelectorAll('select')[0];
    fireEvent.change(lotSelect, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Không thể gỡ bãi đỗ xe.')
    );

    // Quick revoke button throws exception -> fallback error toast
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi bãi hiện tại' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Có lỗi xảy ra khi gỡ phân công.')
    );
    expect(revokeSpy).toHaveBeenCalledTimes(2);

    // Transfer fails with success:false & transfer throws exception -> outer catch
    vi.spyOn(staffAssignmentService, 'transferStaff')
      .mockResolvedValueOnce({ success: false, message: '' })
      .mockRejectedValueOnce({});
    fireEvent.change(screen.getByPlaceholderText('0912 345 678'), { target: { value: '0901112222' } });
    fireEvent.change(lotSelect, { target: { value: 'lot-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Không thể điều chuyển nhân viên.')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Có lỗi xảy ra khi lưu dữ liệu.')
    );
    unmountMain();
  });

  it('handles rejected loadData promises, profile-only save, profile failure continuing to lot assign/unassign success, and empty fallback messages', async () => {
    // 1. Rejected promises in loadData
    vi.spyOn(staffAssignmentService, 'getAssignments').mockRejectedValueOnce(new Error('net'));
    vi.spyOn(userService, 'getStaffUsers').mockRejectedValueOnce(new Error('net'));
    const rejectedView = render(<StaffTransferModal isOpen onClose={vi.fn()} lots={lots} />);
    await waitFor(() => expect(staffAssignmentService.getAssignments).toHaveBeenCalled());
    rejectedView.unmount();

    // 2. Staff with empty fullName/email fallbacks + profile-only save + assignStaff success & empty message fallback
    const minimalStaff: StaffUserItem[] = [
      {
        userId: 'st-min',
        email: '',
        fullName: '',
        phoneNumber: '',
        status: true,
        roleName: 'Staff',
        createdAt: '',
      },
    ];
    const updateSpy = vi
      .spyOn(userService, 'updateStaffUser')
      .mockResolvedValueOnce({ success: true, message: 'OK' })
      .mockRejectedValueOnce(new Error('Lỗi hồ sơ'))
      .mockResolvedValueOnce({ success: true, message: 'OK' });
    const assignSpy = vi
      .spyOn(staffAssignmentService, 'assignStaff')
      .mockResolvedValueOnce({ success: false, message: '' })
      .mockResolvedValueOnce({ success: true, message: 'OK', data: assignments[0] });

    const onClose = vi.fn();
    const { container, unmount } = render(
      <StaffTransferModal
        isOpen
        onClose={onClose}
        lots={lots}
        initialStaffUserId="st-min"
        staffList={minimalStaff}
        assignments={assignments}
      />
    );

    // Profile-only save (isLotChanged = false)
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Tên Mới' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Profile update throws WHILE lot is ALSO changed -> continues to assignStaff (1st: fails with fallback msg, 2nd: succeeds!)
    const lotSelect = container.querySelectorAll('select')[0];
    fireEvent.change(lotSelect, { target: { value: 'lot-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Không thể chỉ định bãi trực.')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(assignSpy).toHaveBeenCalledTimes(2));
    unmount();

    // 3. Unassign via dropdown succeeds & quick revoke empty message fallback
    vi.spyOn(staffAssignmentService, 'revokeAssignment')
      .mockResolvedValueOnce({ success: false, message: '' })
      .mockResolvedValueOnce({ success: true, message: 'OK', data: true });

    const assignedView = render(
      <StaffTransferModal
        isOpen
        onClose={vi.fn()}
        lots={lots}
        initialStaffUserId="st-1"
        staffList={staffList}
        assignments={assignments}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi bãi hiện tại' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Không thể gỡ phân công.')
    );

    fireEvent.change(assignedView.container.querySelectorAll('select')[0], { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Đã cập nhật thông tin nhân sự!')
    );
    assignedView.unmount();
  });
});
