import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ShareVehicleModal from '../ShareVehicleModal';
import { Vehicle } from '@/domain/entities/vehicle.entity';
import { vehicleService } from '@/services/api/vehicle.service';

vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    checkShareRecipient: vi.fn(),
    shareVehicle: vi.fn(),
  },
}));

describe('ShareVehicleModal (BR-VEH-03)', () => {
  const mockVehicle: Vehicle = {
    id: 'veh-123',
    vehicleCode: 'veh-test-01',
    licensePlate: '51H-999.99',
    normalizedPlate: '51H99999',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'VinFast',
    model: 'VF 8',
    isPrimary: true,
    isShared: false,
    accessRole: 'Owner',
    registrationDate: '10/11/2026',
    rfidTag: 'SP-VN-12345',
    odoKm: 5000,
    totalParks: 10,
    totalSpent: 200000,
    insuranceTier: 'Gold',
    ePassSynced: true,
    autoPayment: true,
    status: 'available',
    ownershipStatus: 'verified',
    sharedUsers: [],
    parkingHistory: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    render(
      <ShareVehicleModal
        isOpen={false}
        onClose={vi.fn()}
        vehicle={mockVehicle}
        onInvite={vi.fn()}
      />
    );

    expect(screen.queryByText(/Chia sẻ quyền sử dụng xe/)).not.toBeInTheDocument();
  });

  it('renders email-only sharing form with check user button and entry-only permission notice', () => {
    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={vi.fn()}
        vehicle={mockVehicle}
        onInvite={vi.fn()}
      />
    );

    // Displays modal title & vehicle details
    expect(screen.getByText('Chia sẻ quyền sử dụng xe')).toBeInTheDocument();
    expect(screen.getByText('VinFast VF 8')).toBeInTheDocument();
    expect(screen.getByText('51H-999.99')).toBeInTheDocument();

    // Has email input and "Kiểm tra" button
    expect(screen.getByText(/Email người nhận \*/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('VD: nguoidung@email.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kiểm tra/i })).toBeInTheDocument();

    // Does NOT have phone input
    expect(screen.queryByText(/Số điện thoại/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/0912345678/)).not.toBeInTheDocument();

    // Shows fixed entry-only permission banner
    expect(screen.getByText(/Quyền ra\/vào bãi & Mở barie tự động/)).toBeInTheDocument();

    // Does NOT offer permission radio options
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Toàn quyền mở barie & Sử dụng ví/)).not.toBeInTheDocument();
  });

  it('validates email format before checking or submitting', async () => {
    const handleInvite = vi.fn();
    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={vi.fn()}
        vehicle={mockVehicle}
        onInvite={handleInvite}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const submitBtn = screen.getByRole('button', { name: /Gửi lời mời chia sẻ/ });
    const form = submitBtn.closest('form')!;

    // Try with invalid email
    fireEvent.change(emailInput, { target: { value: 'not-an-email' } });
    fireEvent.submit(form);

    expect(await screen.findByText(/Địa chỉ email không hợp lệ/)).toBeInTheDocument();
    expect(handleInvite).not.toHaveBeenCalled();
  });

  it('checks user in DB via check button and displays verified user card', async () => {
    vi.mocked(vehicleService.checkShareRecipient).mockResolvedValue({
      success: true,
      data: {
        userId: 'usr-456',
        email: 'emtrai@spacein.vn',
        fullName: 'Nguyễn Văn Em',
        role: 'User',
      },
    });

    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={vi.fn()}
        vehicle={mockVehicle}
        onInvite={vi.fn()}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const checkBtn = screen.getByRole('button', { name: /Kiểm tra/i });

    fireEvent.change(emailInput, { target: { value: 'emtrai@spacein.vn' } });
    fireEvent.click(checkBtn);

    expect(await screen.findByText('Nguyễn Văn Em')).toBeInTheDocument();
    expect(screen.getByText(/Đã tìm thấy trong CSDL/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Nguyễn Văn Em')).toBeInTheDocument();
  });

  it('displays user not found error when recipient does not exist in DB', async () => {
    vi.mocked(vehicleService.checkShareRecipient).mockResolvedValue({
      success: false,
      error: 'Không tìm thấy người dùng với email này trong hệ thống.',
    });
    const handleClose = vi.fn();

    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={handleClose}
        vehicle={mockVehicle}
        onInvite={vi.fn()}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const checkBtn = screen.getByRole('button', { name: /Kiểm tra/i });

    fireEvent.change(emailInput, { target: { value: 'notfound@spacein.vn' } });
    fireEvent.click(checkBtn);

    expect(await screen.findByText('Không tìm thấy người dùng với email này trong hệ thống.')).toBeInTheDocument();
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('displays role error when recipient is an Admin or Staff account', async () => {
    vi.mocked(vehicleService.checkShareRecipient).mockResolvedValue({
      success: false,
      error: 'Chỉ có thể chia sẻ quyền sử dụng xe cho tài khoản người dùng (User).',
    });

    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={vi.fn()}
        vehicle={mockVehicle}
        onInvite={vi.fn()}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const checkBtn = screen.getByRole('button', { name: /Kiểm tra/i });

    fireEvent.change(emailInput, { target: { value: 'admin@spacein.vn' } });
    fireEvent.click(checkBtn);

    expect(await screen.findByText('Chỉ có thể chia sẻ quyền sử dụng xe cho tài khoản người dùng (User).')).toBeInTheDocument();
  });

  it('checks user and submits invitation successfully, closing modal', async () => {
    vi.mocked(vehicleService.checkShareRecipient).mockResolvedValue({
      success: true,
      data: {
        userId: 'usr-789',
        email: 'driver@spacein.vn',
        fullName: 'Bác Tài',
        role: 'User',
      },
    });

    const handleInvite = vi.fn().mockResolvedValue({ success: true });
    const handleClose = vi.fn();

    render(
      <ShareVehicleModal
        isOpen={true}
        onClose={handleClose}
        vehicle={mockVehicle}
        onInvite={handleInvite}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const submitBtn = screen.getByRole('button', { name: /Gửi lời mời chia sẻ/ });

    fireEvent.change(emailInput, { target: { value: 'driver@spacein.vn' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(handleInvite).toHaveBeenCalledWith({
        email: 'driver@spacein.vn',
        name: 'Bác Tài',
      });
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('handles null vehicle, Enter key check, custom onCheckRecipient errors, custom nickname, and onInvite failures', async () => {
    const { container, unmount } = render(
      <ShareVehicleModal isOpen onClose={vi.fn()} vehicle={null} onInvite={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
    unmount();

    const onClose = vi.fn();
    const onCheckRecipient = vi
      .fn()
      .mockResolvedValueOnce({ success: false })
      .mockRejectedValueOnce(new Error('Mất kết nối CSDL'))
      .mockRejectedValueOnce({})
      .mockResolvedValue({
        success: true,
        data: {
          userId: 'usr-900',
          email: 'wife@spacein.vn',
          fullName: 'Trần Thị Vợ',
          role: 'User',
        },
      });

    let resolveInvite!: (val: { success: boolean; error?: string }) => void;
    const onInvite = vi
      .fn()
      .mockResolvedValueOnce({ success: false, error: 'Tài khoản này đã được chia sẻ' })
      .mockResolvedValueOnce({ success: false })
      .mockRejectedValueOnce(new Error('Lỗi máy chủ'))
      .mockRejectedValueOnce({})
      .mockImplementationOnce(
        () =>
          new Promise((res) => {
            resolveInvite = res;
          })
      );

    render(
      <ShareVehicleModal
        isOpen
        onClose={onClose}
        vehicle={mockVehicle}
        onInvite={onInvite}
        onCheckRecipient={onCheckRecipient}
      />
    );

    const emailInput = screen.getByPlaceholderText('VD: nguoidung@email.com');
    const nameInput = screen.getByPlaceholderText(/Em trai, Vợ/i);
    const submitBtn = screen.getByRole('button', { name: /Gửi lời mời chia sẻ/ });
    const form = submitBtn.closest('form')!;

    // Submit empty email
    fireEvent.submit(form);
    expect(screen.getByText('Vui lòng nhập địa chỉ email người nhận.')).toBeInTheDocument();

    // Press Enter on empty email -> handleCheckUser empty check
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(
      screen.getByText('Vui lòng nhập địa chỉ email người nhận để kiểm tra.')
    ).toBeInTheDocument();

    // Typing clears existing error; non-Enter key does nothing
    fireEvent.change(emailInput, { target: { value: 'wife@spacein.vn' } });
    expect(
      screen.queryByText('Vui lòng nhập địa chỉ email người nhận để kiểm tra.')
    ).not.toBeInTheDocument();
    fireEvent.keyDown(emailInput, { key: 'a' });

    // Pre-fill custom nickname so handleCheckUser keeps it instead of overwriting
    fireEvent.change(nameInput, { target: { value: 'Vợ yêu' } });

    // 1) onCheckRecipient returns { success: false } without error -> fallback message
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(
      await screen.findByText('Không tìm thấy người dùng với email này trong hệ thống.')
    ).toBeInTheDocument();

    // 2) onCheckRecipient throws Error
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(await screen.findByText('Mất kết nối CSDL')).toBeInTheDocument();

    // 3) onCheckRecipient throws non-Error object -> fallback message
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(
      await screen.findByText('Không thể kiểm tra người dùng. Vui lòng thử lại.')
    ).toBeInTheDocument();

    // 4) onCheckRecipient succeeds -> verifiedUser set, custom nickname preserved
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(await screen.findByText('Trần Thị Vợ')).toBeInTheDocument();
    expect((nameInput as HTMLInputElement).value).toBe('Vợ yêu');

    // Pressing Enter again when verifiedUser is already present skips handleCheckUser
    fireEvent.keyDown(emailInput, { key: 'Enter' });
    expect(onCheckRecipient).toHaveBeenCalledTimes(4);

    // Submit 1: onInvite returns { success: false, error } (reuses verifiedUser without re-checking)
    fireEvent.submit(form);
    expect(await screen.findByText('Tài khoản này đã được chia sẻ')).toBeInTheDocument();
    expect(onCheckRecipient).toHaveBeenCalledTimes(4);

    // Submit 2: onInvite returns { success: false } -> fallback error
    fireEvent.submit(form);
    expect(await screen.findByText('Không thể chia sẻ xe. Vui lòng thử lại.')).toBeInTheDocument();

    // Submit 3: onInvite rejects with Error
    fireEvent.submit(form);
    expect(await screen.findByText('Lỗi máy chủ')).toBeInTheDocument();

    // Submit 4: onInvite rejects with {} -> fallback error
    fireEvent.submit(form);
    expect(await screen.findByText('Có lỗi xảy ra khi gửi lời mời chia sẻ.')).toBeInTheDocument();

    // Submit 5: pending submission blocks close, then succeeds
    fireEvent.submit(form);
    expect(screen.getByText('Đang gửi lời mời...')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đóng modal'));
    expect(onClose).not.toHaveBeenCalled();

    resolveInvite({ success: true });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    // Clicking Hủy when idle calls onClose
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
