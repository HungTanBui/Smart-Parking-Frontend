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
});
