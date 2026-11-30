import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { BookingPage } from '../BookingPage';
import { useWalletStore } from '@/stores/useWalletStore';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/components/lot-detail/LotDetailHeader', () => ({
  default: () => <div data-testid="mock-header">LotDetailHeader</div>,
}));

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
    onFloorCapacityChanged: vi.fn(() => () => {}),
  },
}));

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: {
    getFacilityInfo: vi.fn().mockResolvedValue(null),
    getSlots: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: {
    getCurrentPricing: vi.fn().mockResolvedValue({
      hourlyPrice: 20000,
      overnightFee: 50000,
      graceMinutes: 15,
      monthlyFee: 1600000,
      overnightStart: '22:00',
      overnightEnd: '06:00',
    }),
  },
}));

const mockVehicles = [
  {
    id: 'veh-wallet-01',
    vehicleCode: 'veh-01',
    licensePlate: '51H-888.88',
    normalizedPlate: '51H88888',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'Mercedes-Benz',
    model: 'C200',
    nickname: 'Mercedes-Benz C200',
    color: 'Trắng',
    type: 'gas/oil',
    typeLabel: 'Xăng / Dầu',
    isPrimary: true,
    isShared: false,
    accessRole: 'Owner',
    autoPayment: true,
  },
];

describe('BookingPage Wallet Payment Option (Traveloka 2-Step Flow)', () => {
  let mockBookings: any[] = [];

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    mockBookings = [];

    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [...mockVehicles] as any,
    });

    vi.spyOn(bookingService, 'createBooking').mockImplementation(async (dto: any) => {
      const booking = {
        id: '11111111-2222-3333-4444-555555555555',
        bookingCode: 'BK-WALLET1',
        lotId: dto.lotId || 'bai-xe-nguyen-hue',
        lotName: dto.lotName || 'Bãi xe nhiều tầng A',
        lotAddress: dto.lotAddress || '332 Tô Hiến Thành',
        floorNumber: dto.floorNumber ?? 0,
        floorName: dto.floorName || 'Tầng G',
        slotCode: dto.slotCode || 'A-01',
        slotType: dto.slotType || 'standard',
        vehicleId: dto.vehicleId || 'veh-wallet-01',
        licensePlate: dto.licensePlate || '51H-888.88',
        vehicleModel: dto.vehicleModel || 'Mercedes-Benz C200',
        bookingType: dto.bookingType || 'hourly',
        startDate: dto.date || '2026-11-06',
        endDate: dto.endDate || '2026-11-06',
        startTime: dto.startTime || '09:00',
        endTime: dto.endTime || '12:00',
        totalFee: 70000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentMethod: 'SPACEIN PAY',
        paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        remainingSeconds: 900,
        createdAt: new Date().toISOString(),
      };
      mockBookings.unshift(booking);
      return booking as any;
    });

    vi.spyOn(bookingService, 'getMyBookings').mockImplementation(async () => ({
      items: [...mockBookings],
      totalCount: mockBookings.length,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    }));

    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userId: null,
      email: '',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0988123456',
    });
    vi.spyOn(parkingPolicyService, 'getLotPolicy').mockRejectedValue(new Error('policy API offline'));

    useWalletStore.setState({
      wallet: {
        id: 'wal-01',
        userId: 'usr-01',
        balance: 250000,
        withdrawableBalance: 250000,
        points: 1200,
        tier: 'Gold',
        cardNumber: '8899 •••• •••• 2026',
        status: 'active',
        hasPin: true,
        hideBalance: false,
        lowBalanceThreshold: 50000,
        limits: { perTransaction: 500000, perDay: 5000000 },
        createdAt: new Date().toISOString(),
      },
      fetchWallet: vi.fn().mockResolvedValue(undefined),
    });
  });

  const advanceToPaymentStep = async (initialUrl = '/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01') => {
    render(
      <MemoryRouter initialEntries={[initialUrl]}>
        <BookingPage />
      </MemoryRouter>
    );

    // Wait for vehicles to load
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Continue to Step 2 (Thanh toán)
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    // Now in Step 2: Thanh toán
    await waitFor(() => {
      expect(screen.getByText(/Bạn muốn thanh toán thế nào\?/i)).toBeInTheDocument();
      expect(screen.getByText(/Tóm tắt đơn đặt chỗ/i)).toBeInTheDocument();
    });
  };

  it('loads the SPACEIN logo on the booking details step', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(await screen.findByAltText('Logo')).toHaveAttribute('src', '/landing/spacein-icon.png');
  });

  it('displays SPACEIN PAY option with balance on Step 2 and requires a PIN before wallet checkout', async () => {
    const paySpy = vi.fn().mockResolvedValue({ success: true });
    useWalletStore.setState({ pay: paySpy });

    await advanceToPaymentStep();

    expect(screen.getByText(/SPACEIN PAY/i)).toBeInTheDocument();
    expect(screen.getByText(/Xác nhận bằng PIN/)).toBeInTheDocument();
    expect(screen.getByText(/Số dư ví:/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('payment-option-wallet'));

    const payBtn = screen.getByRole('button', {
      name: /Thanh toán bằng Ví SPACEIN/i,
    });
    expect(screen.queryByLabelText('Mã PIN Ví SPACEIN')).not.toBeInTheDocument();
    fireEvent.click(payBtn);
    fireEvent.change(screen.getByLabelText('Mã PIN Ví SPACEIN'), { target: { value: '012' } });
    expect(screen.queryByRole('button', { name: 'Xác nhận thanh toán' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('dialog').querySelector('button[type="button"]')!);
    expect(bookingService.createBooking).not.toHaveBeenCalled();

    fireEvent.click(payBtn);
    expect(paySpy).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Mã PIN Ví SPACEIN'), { target: { value: '012345' } });

    await waitFor(() => {
      expect(paySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          orderReferenceId: '11111111-2222-3333-4444-555555555555',
          amount: 70000,
          pin: '012345',
        })
      );
    });
  });

  it('switches between SPACEIN PAY and VNPay on Step 2', async () => {
    await advanceToPaymentStep('/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&payment=wallet');

    expect(screen.getByRole('button', { name: /bằng Ví SPACEIN/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('payment-option-vnpay'));
    expect(screen.getByRole('button', { name: /Tạo đặt chỗ & Thanh toán qua VNPay/i })).toBeInTheDocument();
  });

  it('shows topup prompt when wallet balance is insufficient on Step 2', async () => {
    useWalletStore.setState({
      wallet: {
        ...useWalletStore.getState().wallet!,
        balance: 10000,
      },
    });

    await advanceToPaymentStep();
    fireEvent.click(screen.getByTestId('payment-option-wallet'));

    expect(await screen.findByText(/Thiếu/)).toBeInTheDocument();
    const topupButtons = screen.getAllByRole('button', { name: /Nạp thêm/ });
    expect(topupButtons.length).toBeGreaterThan(0);
  });

  it('prefills the exact missing balance instead of forcing a 50,000 VND top-up', async () => {
    vi.spyOn(bookingService, 'calculateFees').mockReturnValue({
      estimatedParkingFee: 30000,
      overnightFee: 0,
      totalFee: 30000,
      hourlyRate: 30000,
      isOvernightApplied: false,
      isGraceApplied: false,
    });
    useWalletStore.setState({
      wallet: {
        ...useWalletStore.getState().wallet!,
        balance: 0,
      },
    });

    await advanceToPaymentStep('/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&payment=wallet');
    fireEvent.click(screen.getByRole('button', { name: /Nạp thêm 30\.000 ₫/i }));

    expect(
      await screen.findByRole('button', { name: /Tiếp tục thanh toán \(30\.000 ₫\)/i })
    ).toBeInTheDocument();
  });

  it('treats pending wallet confirmation (Confirming) as awaiting reconciliation rather than error', async () => {
    const { toast } = await import('sonner');
    const infoSpy = vi.spyOn(toast, 'info').mockImplementation(() => '');
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    const paySpy = vi.fn().mockResolvedValue({
      success: true,
      transaction: {
        id: 'pay-pending-1',
        code: 'BK-WALLET1',
        type: 'reservation_fee',
        status: 'pending',
        title: 'Đặt trước chỗ đỗ xe',
        description: 'Giữ chỗ A-01',
        amount: -80000,
        balanceAfter: 170000,
        timestamp: new Date().toISOString(),
      },
    });
    useWalletStore.setState({ pay: paySpy });

    await advanceToPaymentStep();
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán bằng Ví SPACEIN/i }));
    fireEvent.change(screen.getByLabelText('Mã PIN Ví SPACEIN'), { target: { value: '012345' } });

    await waitFor(() => {
      expect(infoSpy).toHaveBeenCalledWith(expect.stringMatching(/đang xác nhận đặt chỗ/i));
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
