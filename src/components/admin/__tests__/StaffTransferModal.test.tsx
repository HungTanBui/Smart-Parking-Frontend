import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    vi.restoreAllMocks();
    vi.clearAllMocks();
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
});
