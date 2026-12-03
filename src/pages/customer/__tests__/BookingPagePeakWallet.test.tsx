import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => vi.fn() };
});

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
      hourlyPrice: 10000,
      overnightFee: 50000,
      graceMinutes: 15,
      roundingMinutes: 15,
      firstBlockMinutes: 90,
      firstBlockPrice: 30000,
      extendedBlockMinutes: 720,
      extendedBlockPrice: 75000,
      monthlyFee: 1600000,
      overnightStart: '22:00',
      overnightEnd: '06:00',
    }),
  },
}));

import BookingPage from '../BookingPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService, type ReservationQuote } from '@/services/api/booking.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';

const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
const targetDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
  tomorrow.getDate()
).padStart(2, '0')}`;
// 17:00-19:00: the local tariff says 40.000, the server (peak x1.2) says 48.000.
const bookingUrl = `/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=17:00&endDate=${targetDate}&endTime=19:00`;

const quote = (overrides: Partial<ReservationQuote> = {}): ReservationQuote => ({
  parkingLotId: '11111111-1111-1111-1111-111111111111',
  startTime: `${targetDate}T10:00:00Z`,
  endTime: `${targetDate}T12:00:00Z`,
  bookingType: 'hourly',
  totalAmount: 48000,
  totalHours: 2,
  hourlyRate: 10000,
  baseAmount: 40000,
  peakSurcharge: 8000,
  overnightAmount: 0,
  peakMinutes: 120,
  // Server lines of the time-segmented rule; the page never recomputes them.
  peakLines: [
    {
      kind: 'Peak',
      label: 'Giờ cao điểm 17:00–19:00',
      start: '2026-11-23T10:00:00Z',
      end: '2026-11-23T12:00:00Z',
      scheduleStart: '17:00',
      scheduleEnd: '19:00',
      minutes: 120,
      multiplier: 1.2,
      amount: 8000,
    },
  ],
  blocks: [],
  ...overrides,
});

const setBalance = (balance: number) =>
  useWalletStore.setState({
    wallet: {
      id: 'wal-01',
      userId: 'usr-01',
      balance,
      withdrawableBalance: balance,
      points: 0,
      tier: 'Gold',
      cardNumber: '8899 •••• •••• 2026',
      status: 'active',
      hasPin: true,
      hideBalance: false,
      lowBalanceThreshold: 0,
      limits: { perTransaction: 5000000, perDay: 50000000 },
      createdAt: new Date().toISOString(),
    } as never,
    fetchWallet: vi.fn().mockResolvedValue(undefined),
  });

const goToPaymentStep = async (serverTotal: string) => {
  render(
    <MemoryRouter initialEntries={[bookingUrl]}>
      <BookingPage />
    </MemoryRouter>
  );
  // Wait for the server quote to replace the local estimate before moving on
  await waitFor(() => {
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent(serverTotal);
  });
  await waitFor(() => {
    expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
  });
  fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
  await waitFor(() => {
    expect(screen.getByTestId('booking-payment-total-amount')).toBeInTheDocument();
  });
};

describe('BookingPage wallet check and step 2 use the server total', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    usePendingBookingStore.getState().clearPendingBooking();
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [
        {
          id: 'veh-test-01',
          licensePlate: '51H-888.88',
          normalizedPlate: '51H88888',
          vehicleType: 'Car',
          brand: 'Mercedes-Benz',
          model: 'C200',
          type: 'gas/oil',
          isPrimary: true,
          isShared: false,
          accessRole: 'Owner',
        },
      ],
    } as never);
    vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([]);
    vi.spyOn(parkingPolicyService, 'getLotPolicy').mockRejectedValue(new Error('policy API offline'));
    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userId: null,
      email: '',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0988123456',
    });
  });

  it('flags the wallet as short when the balance covers the local estimate but not the server total', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    setBalance(45000);

    await goToPaymentStep('48.000 VND');
    expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('48.000 VND');
    fireEvent.click(screen.getByTestId('payment-option-wallet'));

    expect(await screen.findByText(/Số dư ví chưa đủ/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nạp thêm 3\.000 ₫/ })).toBeInTheDocument();
    expect(screen.queryByText(/Đủ số dư/)).not.toBeInTheDocument();
  });

  it('accepts a balance equal to the server total', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    setBalance(48000);

    await goToPaymentStep('48.000 VND');
    fireEvent.click(screen.getByTestId('payment-option-wallet'));

    expect(await screen.findByText(/Đủ số dư/)).toBeInTheDocument();
    expect(screen.queryByText(/Số dư ví chưa đủ/)).not.toBeInTheDocument();
  });

  it('uses the plain total on step 2 and shows no surcharge line when the multiplier is 1', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({ totalAmount: 40000, peakSurcharge: 0, peakLines: [] })
    );
    setBalance(45000);

    await goToPaymentStep('40.000 VND');

    expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('40.000 VND');
    const details = document.getElementById('booking-payment-price-details')!;
    expect(within(details).queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    expect(await screen.findByText(/Đủ số dư/)).toBeInTheDocument();
  });

  it('shows the server total in step 1 even when it differs from the local estimate in both directions', async () => {
    // A server total lower than the local tariff (for example a promotion) must win too
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({ totalAmount: 35000, peakSurcharge: 0, peakLines: [], baseAmount: 35000 })
    );
    setBalance(36000);

    render(
      <MemoryRouter initialEntries={[bookingUrl]}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('35.000 VND');
    });
    expect(screen.queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
  });
});
