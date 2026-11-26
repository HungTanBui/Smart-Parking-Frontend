import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { VehiclesPage } from '../VehiclesPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { useUserStore } from '@/stores/useUserStore';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/components/lot-detail/LotDetailHeader', () => ({
  default: ({ activeTab }: { activeTab: string }) => <div data-testid="lot-header">{activeTab}</div>,
}));
vi.mock('@/components/admin/AdminHeader', () => ({
  default: () => <div data-testid="admin-header">AdminHeader</div>,
}));
vi.mock('@/components/vehicle/StaffVehicleLookupView', () => ({
  default: () => <div data-testid="staff-view">StaffVehicleLookupView</div>,
}));
vi.mock('@/components/vehicle/ManagerVehicleApprovalView', () => ({
  default: () => <div data-testid="manager-view">ManagerVehicleApprovalView</div>,
}));

const makeVehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: 'veh-1',
  licensePlate: '51H-123.45',
  normalizedPlate: '51H12345',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  brand: 'VinFast',
  model: 'VF 8',
  nickname: 'Xe gia đình',
  color: 'Đen',
  type: 'ev',
  isPrimary: true,
  isShared: false,
  registrationDate: '01/10/2026',
  createdAt: '2026-10-01T00:00:00Z',
  rfidTag: 'SP-1',
  hasImage: false,
  odoKm: 0,
  totalParks: 1,
  totalSpent: 30000,
  insuranceTier: 'Chuẩn',
  ePassSynced: true,
  autoPayment: true,
  status: 'available',
  sharedUsers: [],
  parkingHistory: [],
  ownershipStatus: 'verified',
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <VehiclesPage />
    </MemoryRouter>
  );

describe('VehiclesPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user', accessToken: null });
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 50,
      totalPages: 1,
    });
    vi.spyOn(vehicleService, 'getVehicleShares').mockResolvedValue({ success: true, shares: [] });
    vi.spyOn(vehicleService, 'getVehicleImageBlobUrl').mockResolvedValue(null);
  });

  it('renders role-specific views for staff and manager', () => {
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [],
    });

    useUserStore.setState({ isLoggedIn: true, role: 'staff', accessToken: null });
    const { rerender } = renderPage();
    expect(screen.getByTestId('staff-view')).toBeInTheDocument();

    useUserStore.setState({ isLoggedIn: true, role: 'manager', accessToken: null });
    rerender(
      <MemoryRouter>
        <VehiclesPage />
      </MemoryRouter>
    );
    expect(screen.getByTestId('admin-header')).toBeInTheDocument();
    expect(screen.getByTestId('manager-view')).toBeInTheDocument();
  });

  it('renders empty state when user has no vehicles and opens AddVehicleModal', async () => {
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [],
    });

    renderPage();
    expect(await screen.findByText('Chưa có xe nào')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe đầu tiên ngay' }));
    expect(screen.getByText('Thêm xe mới')).toBeInTheDocument();
  });

  it('switches between personal and shared tabs, toggles auto-payment, and shows bookings/history', async () => {
    const owned = makeVehicle({
      id: 'veh-1',
      activeParking: {
        lotId: 'lot-1',
        lotName: 'Bãi xe A',
        slotCode: 'A-01',
        zone: 'A',
        floor: 'G',
        entryTime: '08:00',
        durationFormatted: '1 giờ',
        durationMinutes: 60,
        currentFee: 25000,
        gateLpr: 'Gate 1',
        securityNote: 'An toàn',
      },
      parkingHistory: [
        {
          id: 'TX-1',
          lotName: 'Bãi xe B',
          floorZone: 'G - B01',
          timeRange: '07:00 - 09:00',
          duration: '2 giờ',
          fee: 40000,
          paymentMethod: 'Ví SPV',
          paymentStatus: 'Đã thanh toán',
          hasVatInvoice: true,
          date: '01/10/2026',
        },
      ],
    });
    const shared = makeVehicle({
      id: 'veh-2',
      licensePlate: '30A-999.88',
      normalizedPlate: '30A99988',
      isShared: true,
      sharedBy: 'Nguyễn Văn B',
      autoPayment: false,
    });

    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [owned, shared],
    });
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [
        {
          id: 'bk-1',
          bookingCode: 'BK-001',
          lotId: 'lot-1',
          lotName: 'Bãi xe A',
          slotCode: 'A-02',
          vehicleId: 'veh-1',
          licensePlate: '51H-123.45',
          startDate: '2026-11-10',
          startTime: '09:00',
          endTime: '11:00',
          totalFee: 50000,
          status: 'confirmed',
          paymentStatus: 'paid',
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 50,
      totalPages: 1,
    });
    const editSpy = vi.spyOn(vehicleService, 'editVehicle').mockResolvedValue({
      status: 200,
      success: true,
      vehicle: { ...owned, autoPayment: false },
    });

    renderPage();

    expect(await screen.findByText('Xe cá nhân (1)')).toBeInTheDocument();
    expect(screen.getByText('Được chia sẻ (1)')).toBeInTheDocument();
    expect(screen.getByText('BK-001')).toBeInTheDocument();
    expect(screen.getByText('Bãi xe B')).toBeInTheDocument();

    // Toggle auto-pay OFF
    fireEvent.click(screen.getByTitle('Nhấp để bật/tắt tự động thanh toán qua ví'));
    await waitFor(() =>
      expect(editSpy).toHaveBeenCalledWith('veh-1', { autoPayment: false })
    );
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Đã tắt Tự động thanh toán'));

    // VAT button toast
    fireEvent.click(screen.getByTitle('Xem hóa đơn VAT'));
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('TX-1'));

    // Checkout active parking
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    const checkoutSpy = vi.spyOn(vehicleService, 'checkoutParking').mockReturnValue({
      ...owned,
      activeParking: undefined,
      status: 'available',
    });
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Ra bãi/ }));
    expect(checkoutSpy).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Barie cổng xuất'));

    // Switch to Shared tab
    fireEvent.click(screen.getByText('Được chia sẻ (1)'));
    expect(await screen.findByText('Được chia sẻ bởi Nguyễn Văn B')).toBeInTheDocument();
  });

  it('adds vehicle, handles ownership conflict, edits, shares, and deletes vehicle', async () => {
    const owned = makeVehicle({
      id: 'veh-1',
      sharedUsers: [
        {
          id: 'sh-1',
          name: 'Minh',
          email: 'minh@spacein.vn',
          status: 'pending',
          permissions: 'Chỉ quyền ra/vào bãi',
          avatarInitials: 'MI',
          invitedAt: 'Hôm nay',
        },
      ],
    });
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [owned],
    });
    vi.spyOn(vehicleService, 'getVehicleShares').mockResolvedValue({
      success: true,
      shares: owned.sharedUsers,
    });

    renderPage();
    expect(await screen.findByText('Xe cá nhân (1)')).toBeInTheDocument();

    // Resend & revoke share
    vi.spyOn(vehicleService, 'resendVehicleShare').mockResolvedValueOnce({ success: true });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã gửi lại lời mời tới Minh'));

    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    vi.spyOn(vehicleService, 'revokeVehicleShare').mockResolvedValueOnce({ success: true });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy quyền' }));
    await waitFor(() =>
      expect(screen.getByText('Chưa chia sẻ xe này cho ai.')).toBeInTheDocument()
    );

    // Edit vehicle
    vi.spyOn(vehicleService, 'editVehicle').mockResolvedValueOnce({
      status: 200,
      success: true,
      vehicle: { ...owned, nickname: 'Xe mới' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
    fireEvent.change(screen.getByLabelText(/Tên xe/), { target: { value: 'Xe mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Đã cập nhật thông tin phương tiện thành công.')
    );

    // Register vehicle conflict opens OwnershipConflictModal
    vi.spyOn(vehicleService, 'registerVehicle').mockResolvedValueOnce({
      success: false,
      conflict: true,
      error: 'Biển số đã tồn tại',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe' }));
    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '30A-111.22' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'VinFast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Thêm xe' }).pop()!);

    expect(await screen.findByText('Xung đột quyền sở hữu phương tiện')).toBeInTheDocument();
    // Icon glyphs are part of the accessible name, so match the label as a substring.
    fireEvent.click(
      screen.getByRole('button', { name: /Gửi lời mời xin quyền chia sẻ/ })
    );
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('30A-111.22'));
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));

    // Delete vehicle
    vi.spyOn(vehicleService, 'removeVehicle').mockResolvedValueOnce({ status: 200, success: true });
    fireEvent.click(screen.getByRole('button', { name: 'Xóa xe' }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận xóa xe/ }));
    await waitFor(() => expect(screen.getByText('Chưa có xe nào')).toBeInTheDocument());
  });

  it('blocks Add modal when user already owns 10 personal vehicles', async () => {
    const ten = Array.from({ length: 10 }, (_, i) =>
      makeVehicle({ id: `v-${i}`, licensePlate: `51H-100.0${i}`, normalizedPlate: `51H1000${i}` })
    );
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: ten,
    });

    renderPage();
    expect(await screen.findByText('10/10 xe')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe' }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('tối đa 10/10 xe'));
  });

  it('opens the map of the lot where the car is parked', async () => {
    const parked = makeVehicle({
      activeParking: {
        lotId: 'lot-42',
        lotName: 'Bãi xe A',
        slotCode: 'A-01',
        zone: 'A',
        floor: 'G',
        entryTime: '08:00',
        durationFormatted: '1 giờ',
        durationMinutes: 60,
        currentFee: 25000,
        gateLpr: 'Gate 1',
        securityNote: 'An toàn',
      },
    });
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [parked],
    });

    render(
      <MemoryRouter initialEntries={['/vehicles']}>
        <Routes>
          <Route path="/vehicles" element={<VehiclesPage />} />
          <Route path="/lots/:lotId/map" element={<div data-testid="lot-map">lot-42 map</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Tìm xe trong bãi/ }));
    expect(await screen.findByTestId('lot-map')).toHaveTextContent('lot-42 map');
  });
});
