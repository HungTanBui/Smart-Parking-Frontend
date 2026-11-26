import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import MonthlySubscriptionsPage from '../MonthlySubscriptionsPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { bookingService } from '@/services/api/booking.service';
import { subscriptionService, type SubscriptionDto } from '@/services/api/subscription.service';
import { walletService } from '@/services/api/wallet.service';
import { paymentService } from '@/services/api/payment.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { resolvePostLoginPath } from '@/components/auth/ProtectedRoute';
import { useUserStore } from '@/stores/useUserStore';
import { ApiError } from '@/services/api/apiClient';
import { POLICY_ERROR_CODES } from '@/domain/entities/parking-policy.entity';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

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
  parkingPolicyService: {
    getLotPolicy: vi.fn().mockResolvedValue(null),
    acceptLotPolicy: vi.fn(),
  },
}));
vi.mock('@/services/api/subscription.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/subscription.service')>(
    '@/services/api/subscription.service'
  );
  return {
    ...actual,
    subscriptionService: {
      getQuote: vi.fn(),
      getMySubscriptions: vi.fn(),
      createSubscription: vi.fn(),
      renewSubscription: vi.fn(),
      cancelSubscription: vi.fn(),
    },
  };
});
vi.mock('@/services/api/payment.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/payment.service')>(
    '@/services/api/payment.service'
  );
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      createVnpayPaymentUrl: vi.fn(),
      createPayosPaymentUrl: vi.fn(),
    },
  };
});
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

  describe('list, filter, cancel, renew, policy, and gateway checkout', () => {
    const makeSub = (over: Partial<SubscriptionDto> = {}): SubscriptionDto => ({
      id: 'sub-1',
      subscriptionCode: 'SUB-100',
      parkingLotId: 'lot-a',
      parkingLotName: 'Bãi xe nhiều tầng A',
      planType: 'Random',
      plateNumber: '51A-11111',
      vehicleType: 'car4',
      startDate: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      totalMonths: 1,
      monthlyFee: 1_500_000,
      totalAmount: 1_500_000,
      status: 'Active',
      holdExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      remainingHoldSeconds: 900,
      activatedAt: new Date().toISOString(),
      orders: [
        {
          id: 'ord-1',
          orderCode: 'ORD-1',
          monthlySubscriptionId: 'sub-1',
          orderType: 'Registration',
          months: 1,
          unitMonthlyFee: 1_500_000,
          amount: 1_500_000,
          newEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          status: 'Paid',
          holdExpiresAt: new Date().toISOString(),
          remainingHoldSeconds: 0,
        },
      ],
      ...over,
    });

    it('renders empty state, filters by status, expands order history, and cancels Pending subscription', async () => {
      const pendingSub = makeSub({
        id: 'sub-pend',
        subscriptionCode: 'SUB-PEND',
        status: 'Pending',
        activatedAt: null,
        pendingOrderId: 'ord-pend',
      });
      const cancelledSub = makeSub({
        id: 'sub-can',
        subscriptionCode: 'SUB-CAN',
        status: 'Cancelled',
        cancellationRefundPercent: 100,
      });

      vi.mocked(subscriptionService.getMySubscriptions)
        .mockResolvedValueOnce({
          success: true,
          message: '',
          data: { items: [], totalCount: 0, page: 1, pageSize: 30, totalPages: 0 },
        })
        .mockResolvedValue({
          success: true,
          message: '',
          data: { items: [pendingSub, cancelledSub], totalCount: 2, page: 1, pageSize: 30, totalPages: 1 },
        });
      vi.mocked(subscriptionService.cancelSubscription).mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { ...pendingSub, status: 'Cancelled', refundAmount: 0 },
      });

      render(
        <MemoryRouter initialEntries={['/subscriptions']}>
          <MonthlySubscriptionsPage />
        </MemoryRouter>
      );

      expect(await screen.findByText('Chưa có vé tháng nào phù hợp bộ lọc hiện tại.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Đang hiệu lực' }));
      await waitFor(() =>
        expect(subscriptionService.getMySubscriptions).toHaveBeenCalledWith(1, 30, 'Active')
      );

      expect(await screen.findByText('SUB-PEND')).toBeInTheDocument();
      expect(screen.getByText('Đã hủy vé (đã hoàn tiền)')).toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Lịch sử đăng ký \/ gia hạn/ })[0]);
      expect(screen.getByText('(ORD-1)')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Hủy vé tháng SUB-PEND' }));
      await waitFor(() => expect(subscriptionService.cancelSubscription).toHaveBeenCalledWith('sub-pend'));
      expect(toast.success).toHaveBeenCalledWith('Đã hủy vé tháng.');
    });

    it('cancels paid Active subscription with 100% refund dialog and handles error', async () => {
      const activeSub = makeSub({ id: 'sub-act', subscriptionCode: 'SUB-ACT' });
      vi.mocked(subscriptionService.getMySubscriptions).mockResolvedValue({
        success: true,
        message: '',
        data: { items: [activeSub], totalCount: 1, page: 1, pageSize: 30, totalPages: 1 },
      });
      vi.mocked(subscriptionService.cancelSubscription)
        .mockRejectedValueOnce(new ApiError('Không thể hủy lúc này', 400))
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { ...activeSub, status: 'Cancelled', cancellationRefundPercent: 100, refundAmount: 1_500_000, refundChannel: 'Wallet' },
        });

      render(
        <MemoryRouter initialEntries={['/subscriptions']}>
          <MonthlySubscriptionsPage />
        </MemoryRouter>
      );

      fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé SUB-ACT' }));
      expect(await screen.findByText(/Hoàn 100% nếu huỷ sớm trước 1h/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
      expect(await screen.findByText('Không thể hủy lúc này')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
      expect(await screen.findByRole('status')).toHaveTextContent(/1\.500\.000 đ đã được hoàn vào ví SPACEIN/);
    });

    it('opens renewal modal, creates renewal order, and pays via VNPay/PayOS gateway', async () => {
      const activeSub = makeSub({ id: 'sub-ren', subscriptionCode: 'SUB-REN' });
      vi.mocked(subscriptionService.getMySubscriptions).mockResolvedValue({
        success: true,
        message: '',
        data: { items: [activeSub], totalCount: 1, page: 1, pageSize: 30, totalPages: 1 },
      });
      vi.mocked(subscriptionService.renewSubscription).mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 'ord-ren-1',
          orderCode: 'ORD-REN-1',
          monthlySubscriptionId: 'sub-ren',
          orderType: 'Renewal',
          months: 3,
          unitMonthlyFee: 1_500_000,
          amount: 4_500_000,
          newEndDate: '2027-04-01T00:00:00Z',
          status: 'Pending',
          holdExpiresAt: '2027-01-01T00:15:00Z',
          remainingHoldSeconds: 900,
        },
      });
      vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { paymentUrl: 'https://pay.payos.vn/ren', orderCode: 123456 } as any,
      });

      const originalLocation = window.location;
      const locProxy = { ...originalLocation, origin: 'http://localhost:5173', href: '' };
      Object.defineProperty(window, 'location', { value: locProxy, configurable: true });

      try {
        render(
          <MemoryRouter initialEntries={['/subscriptions']}>
            <MonthlySubscriptionsPage />
          </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Gia hạn vé tháng/ }));
        expect(screen.getByText('Gia hạn vé tháng SUB-REN')).toBeInTheDocument();

        const modalSelect = screen.getByDisplayValue('+1 tháng');
        fireEvent.change(modalSelect, { target: { value: '3' } });
        fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));

        expect(await screen.findByRole('heading', { name: 'Thanh toán vé tháng' })).toBeInTheDocument();
        expect(subscriptionService.renewSubscription).toHaveBeenCalledWith('sub-ren', 3);

        fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Hiển thị mã QR' }));
        await waitFor(() =>
          expect(paymentService.createPayosPaymentUrl).toHaveBeenCalledWith(
            expect.objectContaining({ orderReferenceId: 'ord-ren-1', amount: 4_500_000 })
          )
        );
        expect(locProxy.href).toBe('https://pay.payos.vn/ren');
      } finally {
        Object.defineProperty(window, 'location', { value: originalLocation, configurable: true });
      }
    });

    it('enforces parking policy modal consent, handles POLICY_VERSION_OUTDATED, and shows quote error', async () => {
      vi.mocked(parkingPolicyService.getLotPolicy).mockResolvedValueOnce({
        policyVersionId: 'pv-1',
        title: 'Nội quy bãi A',
        accepted: false,
        clauses: [{ id: 'c1', heading: 'Điều 1', body: 'Không đậu sai ô' }],
      } as any);
      vi.mocked(parkingPolicyService.acceptLotPolicy).mockRejectedValueOnce(
        new ApiError('Old version', 400, undefined, POLICY_ERROR_CODES.versionOutdated)
      );

      render(
        <MemoryRouter initialEntries={['/subscriptions?tab=register']}>
          <MonthlySubscriptionsPage />
        </MemoryRouter>
      );

      expect(await screen.findByText('Tôi đã đọc và đồng ý với chính sách bãi đỗ.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Xem chính sách' }));
      expect(await screen.findByText('Nội quy bãi A')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Đã đọc & Đồng ý' }));

      vi.mocked(parkingPolicyService.getLotPolicy).mockResolvedValueOnce({
        policyVersionId: 'pv-2',
        title: 'Nội quy bãi A v2',
        accepted: false,
        clauses: [],
      } as any);

      // The quote is requested after a short debounce; the pay button only works once it has arrived.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Tiếp tục thanh toán' })).toBeEnabled());
      fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục thanh toán' }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'Chính sách bãi đỗ vừa được cập nhật. Vui lòng đọc và xác nhận lại.'
        )
      );

      // Quote error
      vi.mocked(subscriptionService.getQuote).mockRejectedValueOnce(new ApiError('Bãi chưa cấu hình vé tháng', 400));
      fireEvent.change(screen.getByLabelText('Thời hạn vé tháng'), { target: { value: '6' } });
      expect(await screen.findByRole('alert')).toHaveTextContent('Bãi chưa cấu hình vé tháng');
    });
  });
});
