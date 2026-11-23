import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MonthlySubscriptionsPage from '../MonthlySubscriptionsPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { bookingService } from '@/services/api/booking.service';
import { subscriptionService } from '@/services/api/subscription.service';
import { walletService } from '@/services/api/wallet.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { resolvePostLoginPath } from '@/components/auth/ProtectedRoute';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/components/lot-detail/LotDetailHeader', () => ({ default: () => null }));
vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: { getParkingLots: vi.fn() },
}));
vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    getMyVehicles: async () => ({
      vehicles: [
        { id: 'car-1', licensePlate: '51A-11111', brand: 'Toyota', model: 'Corolla' },
        { id: 'car-2', licensePlate: '51A-12345', brand: 'Honda', model: 'Civic' },
      ],
    }),
  },
}));
vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/parking-spot.service')>(
    '@/services/api/parking-spot.service'
  );
  return {
    ...actual,
    ParkingSpotService: {
      ...actual.ParkingSpotService,
      getFacilityInfo: vi.fn(),
      getSlots: vi.fn(),
    },
  };
});
vi.mock('@/services/api/booking.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/booking.service')>(
    '@/services/api/booking.service'
  );
  return {
    ...actual,
    bookingService: {
      ...actual.bookingService,
      getAvailability: vi.fn(),
    },
  };
});
vi.mock('@/services/api/parking-policy.service', () => ({
  parkingPolicyService: { getLotPolicy: async () => null },
}));
vi.mock('@/services/api/subscription.service', () => ({
  subscriptionService: { getQuote: vi.fn(), getMySubscriptions: vi.fn(), createSubscription: vi.fn() },
}));
vi.mock('@/services/api/wallet.service', () => ({
  walletService: { apiPayBooking: vi.fn() },
}));
vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
  },
}));
vi.mock('@/stores/useWalletStore', () => {
  const fetchWallet = vi.fn();
  const wallet = { balance: 5_000_000, status: 'active', limits: { perTransaction: 1_000_000 } };
  return { useWalletStore: () => ({ wallet, fetchWallet }) };
});

describe('Monthly subscriptions checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userId: 'user-1',
      fullName: 'Hưng Trần',
      userName: 'hungtran',
      email: 'hung@spacein.vn',
      phoneNumber: '+84988123456',
    });
    vi.mocked(SignalRService.onSlotStatusChanged).mockReturnValue(() => {});
    vi.mocked(ParkingLotService.getParkingLots).mockResolvedValue({
      items: [
        { id: 'lot-a', code: 'bai-xe-nguyen-hue', name: 'Bãi xe nhiều tầng A', address: 'Địa chỉ A' },
        { id: 'lot-b', code: 'bai-b', name: 'Bãi B', address: 'Địa chỉ B' },
      ],
    } as Awaited<ReturnType<typeof ParkingLotService.getParkingLots>>);
    vi.mocked(bookingService.getAvailability).mockResolvedValue([
      { id: 'slot-g1', slotCode: 'G01', floorNumber: 1, zoneName: 'Zone G', slotType: 'Standard' },
      { id: 'slot-m1', slotCode: 'M01', floorNumber: 2, zoneName: 'Zone M', slotType: 'Standard' },
    ] as Awaited<ReturnType<typeof bookingService.getAvailability>>);
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue({
      id: 'lot-a',
      code: 'bai-xe-nguyen-hue',
      name: 'Bãi xe nhiều tầng A',
      address: 'Địa chỉ A',
      totalFloors: 4,
      totalCapacity: 401,
      availableSlots: 200,
      occupiedSlots: 100,
      reservedSlots: 101,
      maintenanceSlots: 0,
      width: 88,
      depth: 49.2,
      floorHeight: 3.6,
      floors: [
        { floorNumber: 0, name: 'Tầng G', totalSlots: 100, availableSlots: 50 },
        { floorNumber: 1, name: 'Tầng 1', totalSlots: 100, availableSlots: 50 },
        { floorNumber: 2, name: 'Tầng 2', totalSlots: 100, availableSlots: 50 },
        { floorNumber: 3, name: 'Tầng 3', totalSlots: 101, availableSlots: 50 },
      ],
    } as Awaited<ReturnType<typeof ParkingSpotService.getFacilityInfo>>);
    vi.mocked(ParkingSpotService.getSlots).mockImplementation(async (floor) => {
      const floor1 = [
        { id: 'slot-g1', slotCode: '1-G01', status: 0, positionX: 0, positionZ: 0 },
      ];
      const floor2 = [
        { id: 'slot-m1', slotCode: '2-M01', status: 0, positionX: 0, positionZ: 0 },
        { id: 'slot-m2', slotCode: '2-M02', status: 0, positionX: 3, positionZ: 0 },
      ];
      if (floor === 1) return floor1 as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
      if (floor === 2) return floor2 as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
      return [...floor1, ...floor2] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
    });
    vi.mocked(subscriptionService.getMySubscriptions).mockResolvedValue({
      success: true,
      message: '',
      data: { items: [], totalCount: 0, page: 1, pageSize: 30, totalPages: 0 },
    });
    vi.mocked(subscriptionService.getQuote).mockResolvedValue({
      success: true,
      data: { monthlyFee: 1_600_000, totalAmount: 1_600_000, endDate: '2027-01-01T00:00:00Z' },
    } as Awaited<ReturnType<typeof subscriptionService.getQuote>>);
    vi.mocked(subscriptionService.createSubscription).mockResolvedValue({
      success: true,
      data: { pendingOrderId: 'order-1', totalAmount: 1_600_000, subscriptionCode: 'SUB-1' },
    } as Awaited<ReturnType<typeof subscriptionService.createSubscription>>);
  });

  it('preserves the selected lot and slot after sign-in', () => {
    const query = '?tab=register&lotId=bai-b&slotId=slot-d';
    expect(resolvePostLoginPath('user', '/subscriptions', query)).toBe('/subscriptions' + query);
    expect(resolvePostLoginPath('manager', '/subscriptions', query)).toBe('/manager');
  });

  it('opens the advertised lot 2D map and slot, then pays the pending order from the inline checkout', async () => {
    vi.mocked(walletService.apiPayBooking).mockResolvedValue({ success: true, message: 'Đã thanh toán' });
    render(
      <MemoryRouter initialEntries={['/subscriptions?tab=register&lotId=bai-xe-nguyen-hue&slotId=slot-m1']}>
        <MonthlySubscriptionsPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Đặt vé tháng' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Chọn bãi đỗ xe')).toHaveValue('lot-a'));

    const profileCard = screen.getByTestId('verified-profile-contact-card');
    expect(within(profileCard).getByText('Hồ sơ người đăng ký từ tài khoản')).toBeInTheDocument();
    expect(within(profileCard).getByText('Hưng Trần')).toBeInTheDocument();
    expect(within(profileCard).getByText('0988123456')).toBeInTheDocument();
    expect(within(profileCard).getByText('hung@spacein.vn')).toBeInTheDocument();
    expect(within(profileCard).getByRole('link', { name: /Cập nhật hồ sơ/i })).toHaveAttribute('href', '/profile');

    const calendarBtn = screen.getByRole('button', { name: 'Chọn ngày bắt đầu' });
    expect(calendarBtn).toHaveClass('text-black');
    expect(calendarBtn.querySelector('svg')).toHaveClass('text-black');

    const selectedSlot = await screen.findByRole(
      'button',
      { name: 'Ô M01, còn trống' },
      { timeout: 4000 }
    );
    expect(selectedSlot).toHaveAttribute('aria-pressed', 'true');

    const unavailableSlot = await screen.findByRole('button', { name: 'Ô M02, đã đặt trước' });
    fireEvent.click(unavailableSlot);
    expect(
      await screen.findByText(/Ô M02 hiện không khả dụng cho kỳ vé tháng đã chọn/i)
    ).toBeInTheDocument();
    expect(selectedSlot).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('tab', { name: 'Tầng 1' }));
    const floor1Slot = await screen.findByRole('button', { name: 'Ô G01, còn trống' });
    fireEvent.click(floor1Slot);
    expect(await screen.findByText(/Ô G01 · Tầng 1/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /51A-12345/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

    const paymentHeading = await screen.findByRole('heading', { name: 'Bạn muốn thanh toán thế nào?' });
    await waitFor(() => expect(paymentHeading).toHaveFocus());
    expect(subscriptionService.createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        parkingLotId: 'lot-a',
        slotId: 'slot-g1',
        planType: 'Fixed',
        plateNumber: '51A-12345',
      })
    );
    expect(screen.getByRole('radio', { name: 'VietQR (PayOS)' })).toBeChecked();

    fireEvent.click(screen.getByRole('radio', { name: 'SPACEIN PAY (Ví điện tử)' }));
    const payButton = screen.getByRole('button', { name: 'Thanh toán bằng Ví SPACEIN' });
    expect(payButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Mã PIN ví/i), { target: { value: '123456' } });
    fireEvent.click(payButton);
    await waitFor(() =>
      expect(walletService.apiPayBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          bookingId: 'order-1',
          pin: '123456',
        })
      )
    );
    expect(await screen.findByRole('heading', { name: 'Vé tháng của tôi' })).toBeInTheDocument();
  });
});
