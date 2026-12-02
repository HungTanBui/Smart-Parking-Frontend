import { typeWalletPin } from '@/test/typeWalletPin';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { VehiclesPage } from '../VehiclesPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { walletService } from '@/services/api/wallet.service';
import type { WalletInfo } from '@/domain/entities/wallet.entity';
import { bookingService } from '@/services/api/booking.service';
import { checkinService } from '@/services/api/checkin.service';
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
    vi.spyOn(checkinService, 'getMyActiveSessions').mockRejectedValue(new Error('Unavailable in fixture'));
    vi.spyOn(checkinService, 'getMyVehicleParkingHistory').mockResolvedValue({ items: [], hasMore: false });
  });

  it('shows the owned vehicle’s current lot, slot and entry time', async () => {
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({ status: 200, success: true, vehicles: [makeVehicle({ type: 'gas/oil' })] });
    vi.mocked(checkinService.getMyActiveSessions).mockResolvedValue([{
      licensePlate: '51H12345',
      lotId: 'lot-entry',
      lotName: 'Bãi xe trung tâm',
      slotCode: 'B-12',
      entryDate: '01-12-2026',
      entryTime: '09:15:00',
      durationMinutes: 45,
      durationFormatted: '45 phút',
    }]);
    renderPage();

    const table = await screen.findByRole('table', { name: 'Phiên đỗ xe 51H-123.45' });
    const active = within(table).getByRole('row', { name: /Bãi xe trung tâm/ });
    expect(active).toHaveClass('border-[var(--status-avail)]');
    expect(within(active).getByText('Đang đỗ')).toHaveClass('xl:border-[var(--status-avail)]');
    expect(table.closest('section')).toHaveClass('border-[var(--border-main)]');
    expect(table.closest('section')).not.toHaveClass('border-[var(--status-avail)]');
    expect(screen.getAllByRole('img', { name: 'Xăng' })).toHaveLength(2);
    expect(screen.queryByText('Xăng')).not.toBeInTheDocument();
    expect(screen.getByText('B-12')).toBeInTheDocument();
    expect(screen.getByText('09:15 · 01-12-2026')).toBeInTheDocument();
    expect(screen.getByText('45 phút')).toBeInTheDocument();
  });

  it('changes the vehicle details and session list from the mobile picker', async () => {
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200, success: true, vehicles: [
        makeVehicle(),
        makeVehicle({ id: 'veh-2', licensePlate: '30A-333.44', nickname: 'Xe đi làm' }),
      ],
    });
    renderPage();
    const picker = await screen.findByRole('combobox', { name: 'Chọn xe' });
    fireEvent.change(picker, { target: { value: 'veh-2' } });

    expect(screen.getByRole('heading', { name: 'Xe đi làm' })).toBeInTheDocument();
    await waitFor(() => expect(checkinService.getMyVehicleParkingHistory)
      .toHaveBeenCalledWith('30A-333.44', 1, expect.any(AbortSignal)));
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
    });
    vi.mocked(checkinService.getMyVehicleParkingHistory).mockResolvedValueOnce({
      items: [{
        id: 'stay-1', lotId: 'lot-outdoor', lotName: 'Bãi xe B', slotCode: 'G-B01',
        entryTimeUtc: '2026-10-01T00:12:33Z', exitTimeUtc: '2026-10-01T02:12:33Z',
        duration: '2 giờ', feeVnd: 40_000,
      }],
      hasMore: true,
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
    expect(await screen.findByText('Bãi xe B')).toBeInTheDocument();
    expect(screen.getByText('Đã ra bãi')).toBeInTheDocument();
    const completed = screen.getByRole('row', { name: /Bãi xe B/ });
    expect(completed).toHaveTextContent('07:12');
    expect(completed).not.toHaveTextContent('07:12:33');
    expect(within(completed).queryByText('Chi tiết')).not.toBeInTheDocument();
    fireEvent.click(completed);
    const completedDialog = screen.getByRole('dialog', { name: 'Chi tiết phiên đỗ' });
    expect(completedDialog).toHaveTextContent('G-B01');
    expect(completedDialog).toHaveTextContent('09:12');
    expect(completedDialog).not.toHaveTextContent('09:12:33');
    expect(within(completedDialog).getByRole('link', { name: 'Tìm bãi đỗ' })).toHaveAttribute('href', '/find?lotId=lot-outdoor');
    fireEvent.click(within(completedDialog).getByRole('button', { name: 'Đóng' }));

    // Toggle auto-pay OFF
    fireEvent.click(screen.getByTitle('Nhấp để bật/tắt tự động thanh toán qua ví'));
    await waitFor(() =>
      expect(editSpy).toHaveBeenCalledWith('veh-1', { autoPayment: false })
    );
    expect(screen.getByRole('switch', { name: 'Tự động thanh toán' })).toHaveAttribute('aria-checked', 'false');

    const pages = screen.getByRole('navigation', { name: 'Trang lịch sử phiên đỗ' });
    expect(within(pages).getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    expect(screen.getByRole('row', { name: /Bãi xe A/ })).toHaveTextContent('Đang đỗ');

    fireEvent.click(within(pages).getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(checkinService.getMyVehicleParkingHistory)
      .toHaveBeenCalledWith('51H-123.45', 2, expect.any(AbortSignal)));
    expect(within(pages).getByText('Trang 2')).toHaveAttribute('aria-current', 'page');
    expect(within(pages).getByRole('button', { name: 'Trang sau' })).toBeDisabled();
    expect(screen.queryByRole('row', { name: /Bãi xe A/ })).not.toBeInTheDocument();

    fireEvent.click(within(pages).getByRole('button', { name: 'Trang trước' }));
    expect(await screen.findByRole('row', { name: /Bãi xe A/ })).toHaveTextContent('Đang đỗ');

    // Switch to Shared tab
    fireEvent.click(screen.getByText('Được chia sẻ (1)'));
    expect(await screen.findByText('Được chia sẻ bởi Nguyễn Văn B')).toBeInTheDocument();
  });

  it.each([49_999, 50_000])('enforces the Auto-pay threshold at a balance of %i', async balance => {
    const owned = makeVehicle({ autoPayment: false });
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({ status: 200, success: true, vehicles: [owned] });
    vi.spyOn(walletService, 'getWallet').mockResolvedValue({ ok: true, data: { balance, status: 'active', hasPin: true } as WalletInfo });
    const edit = vi.spyOn(vehicleService, 'editVehicle').mockResolvedValue({ status: 200, success: true, vehicle: { ...owned, autoPayment: true } });
    renderPage();

    const toggle = await screen.findByRole('switch', { name: 'Tự động thanh toán' });
    fireEvent.click(toggle);
    if (balance < 50_000) {
      expect(await screen.findByText('Cần ít nhất 50.000 ₫ trong ví SPACEIN để bật Auto-pay.')).toBeInTheDocument();
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(edit).not.toHaveBeenCalled();
      return;
    }

    const pin = await screen.findByLabelText('Mã PIN Ví SPACEIN');
    expect(pin).toHaveValue('');
    fireEvent.change(pin, { target: { value: '654321' } });
    expect(pin).toHaveValue('');
    typeWalletPin(pin, '12345');
    fireEvent.input(pin, {
      target: { value: '654321' },
      inputType: 'insertReplacementText',
      data: '654321',
    });
    expect(pin).toHaveValue('12345');
    expect(edit).not.toHaveBeenCalled();
    typeWalletPin(pin, '6');
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(edit).toHaveBeenCalledWith(owned.id, { autoPayment: true, autoPaymentPin: '123456' });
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
    expect(screen.getAllByText('30A-111.22').length).toBeGreaterThanOrEqual(1);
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

  it('opens the lot finder only from the selected parking session details', async () => {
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
          <Route path="/find" element={<div data-testid="lot-finder">find</div>} />
        </Routes>
      </MemoryRouter>
    );

    const active = await screen.findByRole('row', { name: /Bãi xe A/ });
    expect(screen.queryByRole('button', { name: /Thanh toán.*ra bãi/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Tìm bãi đỗ' })).not.toBeInTheDocument();
    fireEvent.click(within(active).getByText('A-01'));
    const dialog = screen.getByRole('dialog', { name: 'Chi tiết phiên đỗ' });
    expect(dialog).toHaveTextContent('Bãi xe A');
    expect(dialog).toHaveTextContent('A-01');
    expect(dialog).toHaveTextContent('08:00');
    const finder = within(dialog).getByRole('link', { name: 'Tìm bãi đỗ' });
    expect(finder).toHaveAttribute('href', '/find?lotId=lot-42');
    fireEvent.click(finder);
    expect(await screen.findByTestId('lot-finder')).toBeInTheDocument();
  });
});
