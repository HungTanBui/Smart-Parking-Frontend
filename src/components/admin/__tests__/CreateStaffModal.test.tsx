import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { CreateStaffModal } from '../CreateStaffModal';
import { UserManagementService } from '@/services/api/user-management.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const lots = [
  { id: 'lot-1', name: 'Bãi xe Trung Tâm', code: 'LOT-1' },
  { id: 'lot-2', name: 'Bãi xe Sân Bay', code: 'LOT-2' },
];

describe('CreateStaffModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <CreateStaffModal isOpen={false} onClose={vi.fn()} lots={lots} onSuccess={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('validates fullName, email format, and password length >= 6 before calling API', () => {
    const createSpy = vi.spyOn(UserManagementService, 'createUser');
    const { container } = render(
      <CreateStaffModal isOpen onClose={vi.fn()} lots={lots} onSuccess={vi.fn()} />
    );
    const form = container.querySelector('form')!;
    const nameInput = screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A');
    const emailInput = screen.getByPlaceholderText('nhanvien@spacein.vn');
    const pwdInput = screen.getByPlaceholderText('Tối thiểu 6 ký tự') as HTMLInputElement;

    fireEvent.submit(form);
    expect(screen.getByText('Vui lòng nhập họ và tên nhân viên.')).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn An' } });
    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    fireEvent.submit(form);
    expect(screen.getByText('Vui lòng nhập địa chỉ email hợp lệ.')).toBeInTheDocument();

    fireEvent.change(emailInput, { target: { value: 'an@spacein.vn' } });
    fireEvent.change(pwdInput, { target: { value: '12345' } });
    fireEvent.submit(form);
    expect(screen.getByText('Mật khẩu khởi tạo phải có tối thiểu 6 ký tự.')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Password visibility toggle
    expect(pwdInput.type).toBe('password');
    const toggleBtn = pwdInput.parentElement!.querySelector('button')!;
    fireEvent.click(toggleBtn);
    expect(pwdInput.type).toBe('text');
  });

  it('creates staff user without lot assignment and calls onSuccess/onClose', async () => {
    const createSpy = vi.spyOn(UserManagementService, 'createUser').mockResolvedValueOnce({
      id: 'st-1',
      email: 'an@spacein.vn',
      fullName: 'Nguyễn Văn An',
      role: 'staff',
      isActive: true,
      createdAt: '2026-11-01T00:00:00Z',
    });
    const assignSpy = vi.spyOn(staffAssignmentService, 'assignStaff');
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(<CreateStaffModal isOpen onClose={onClose} lots={lots} onSuccess={onSuccess} />);

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: '  Nguyễn Văn An  ' },
    });
    fireEvent.change(screen.getByPlaceholderText('nhanvien@spacein.vn'), {
      target: { value: ' an@spacein.vn ' },
    });
    fireEvent.change(screen.getByPlaceholderText('0912 345 678'), {
      target: { value: '0912345678' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tối thiểu 6 ký tự'), {
      target: { value: 'Staff@123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo nhân viên' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith({
      fullName: 'Nguyễn Văn An',
      email: 'an@spacein.vn',
      password: 'Staff@123',
      phoneNumber: '0912345678',
      role: 'staff',
      isActive: true,
    });
    expect(assignSpy).not.toHaveBeenCalled();
  });

  it('creates staff user and assigns selected lot, continuing even if assignStaff fails', async () => {
    vi.spyOn(UserManagementService, 'createUser').mockResolvedValueOnce({
      id: 'st-2',
      email: 'binh@spacein.vn',
      fullName: 'Trần Bình',
      role: 'staff',
      isActive: true,
      createdAt: '2026-11-01T00:00:00Z',
    });
    const assignSpy = vi
      .spyOn(staffAssignmentService, 'assignStaff')
      .mockRejectedValueOnce(new Error('Lot full'));
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(<CreateStaffModal isOpen onClose={onClose} lots={lots} onSuccess={onSuccess} />);

    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Trần Bình' },
    });
    fireEvent.change(screen.getByPlaceholderText('nhanvien@spacein.vn'), {
      target: { value: 'binh@spacein.vn' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tối thiểu 6 ký tự'), {
      target: { value: 'Staff@123' },
    });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'lot-2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo nhân viên' }));

    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith({
      staffUserId: 'st-2',
      parkingLotId: 'lot-2',
      note: 'Phân công trực khi tạo tài khoản nhân viên',
    }));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows error banner, toast, and loading state when createUser fails', async () => {
    let rejectCreate!: (err: Error) => void;
    vi.spyOn(UserManagementService, 'createUser').mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectCreate = reject;
        })
    );
    const onClose = vi.fn();

    render(<CreateStaffModal isOpen onClose={onClose} lots={lots} onSuccess={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A'), {
      target: { value: 'Lê C' },
    });
    fireEvent.change(screen.getByPlaceholderText('nhanvien@spacein.vn'), {
      target: { value: 'c@spacein.vn' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tối thiểu 6 ký tự'), {
      target: { value: '123456' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo nhân viên' }));
    expect(screen.getByText('Đang tạo...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();

    rejectCreate(new Error('Email đã tồn tại trong hệ thống'));
    expect(await screen.findByText('Email đã tồn tại trong hệ thống')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Email đã tồn tại trong hệ thống');
    expect(onClose).not.toHaveBeenCalled();

    // Fallback error message when thrown error has empty message
    vi.spyOn(UserManagementService, 'createUser').mockRejectedValueOnce({});
    fireEvent.click(screen.getByRole('button', { name: 'Tạo nhân viên' }));
    expect(await screen.findByText('Không thể tạo tài khoản nhân viên.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
