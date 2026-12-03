import { typeWalletPin } from '@/test/typeWalletPin';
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
import type { BookingReservation } from '@/domain/entities/booking.entity';

const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
const targetDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
  tomorrow.getDate()
).padStart(2, '0')}`;
// 17:00-19:00: the local tariff gives 30.000 (first 90 min) + 10.000 (next hour) = 40.000.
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

const pendingBooking = (overrides: Partial<BookingReservation> = {}): BookingReservation => ({
  id: '22222222-2222-2222-2222-222222222222',
  bookingCode: 'BK-PEAK-01',
  lotId: 'bai-xe-nguyen-hue',
  slotCode: 'A-01',
  licensePlate: '51H-888.88',
  bookingType: 'hourly',
  startDate: targetDate,
  endDate: targetDate,
  startTime: '17:00',
  endTime: '19:00',
  totalFee: 48000,
  peakSurcharge: 8000,
  peakMinutes: 120,
  status: 'pending_payment',
  remainingSeconds: 900,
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

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[bookingUrl]}>
      <BookingPage />
    </MemoryRouter>
  );

const goToPaymentStep = async (serverTotal: string) => {
  renderPage();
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

/** Creates the pending booking through the wallet path; the mocked wallet payment fails so the booking stays pending. */
const createPendingBookingWithWallet = async () => {
  setBalance(1000000);
  useWalletStore.setState({
    pay: vi.fn().mockResolvedValue({ success: false, error: { message: 'Thanh toán thất bại (test).' } }),
  } as never);
  fireEvent.click(screen.getByTestId('payment-option-wallet'));
  fireEvent.click(screen.getByRole('button', { name: 'Thanh toán bằng Ví SPACEIN' }));
  typeWalletPin(screen.getByLabelText('Mã PIN Ví SPACEIN'), '012345');
  await waitFor(() => {
    expect(bookingService.createBooking).toHaveBeenCalledTimes(1);
  });
};

const detailsBox = () => document.getElementById('booking-payment-price-details')!;

describe('BookingPage peak pricing review fixes', () => {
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
    setBalance(0);
  });

  // L1
  it('uses the server base and overnight amounts so the breakdown adds up to the server total', async () => {
    // Server tariff differs from the local one: base 42.000 (local split says 40.000), overnight 50.000 (local says none).
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({ totalAmount: 101000, baseAmount: 42000, peakSurcharge: 9000, overnightAmount: 50000, peakLines: [] })
    );

    await goToPaymentStep('101.000 VND');

    const details = detailsBox();
    const tariff = within(details).getByTestId('booking-hourly-tariff-note');
    expect(tariff).toHaveTextContent(/Phí gửi xe:\s*42\.000 VND/);
    expect(tariff).not.toHaveTextContent(/90 phút đầu/);
    expect(within(details).getByTestId('booking-peak-surcharge')).toHaveTextContent('+9.000 VND');
    expect(within(details).getByText('+50.000 VND')).toBeInTheDocument();
    // 42.000 + 9.000 + 50.000 = 101.000
    expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('101.000 VND');
  });

  it('keeps the first-block split when it adds up to the server base', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    await goToPaymentStep('48.000 VND');

    const tariff = within(detailsBox()).getByTestId('booking-hourly-tariff-note');
    expect(tariff).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
    expect(tariff).not.toHaveTextContent(/Phí gửi xe/);
  });

  // L2, A2, A3
  it('labels the total as not final (no dimming) and holds Tiếp tục until the first quote returns', async () => {
    let resolveQuote: (value: ReservationQuote) => void = () => {};
    vi.spyOn(bookingService, 'getReservationQuote').mockImplementation(
      () =>
        new Promise<ReservationQuote>((resolve) => {
          resolveQuote = resolve;
        })
    );

    renderPage();

    const total = screen.getByTestId('booking-total-amount');
    const mobileTotal = screen.getByTestId('mobile-checkout-total-amount');
    await waitFor(() => expect(bookingService.getReservationQuote).toHaveBeenCalled());
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByTestId('booking-total-pending-note')).toHaveTextContent('Đang tính giá…');
    expect(total.className).not.toMatch(/opacity/);
    expect(screen.getByTestId('mobile-checkout-total-label')).toHaveTextContent('Đang tính giá…');
    expect(mobileTotal.className).not.toMatch(/opacity/);
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    expect(screen.getByTestId('mobile-checkout-next-btn')).toBeDisabled();
    // One live region only (A3): the visible totals are not live, the sr-only region speaks once.
    expect(total.closest('[aria-live]')).toBeNull();
    expect(mobileTotal.closest('[aria-live]')).toBeNull();
    const live = screen.getByTestId('booking-total-live');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveAttribute('aria-atomic', 'true');
    expect(live).toHaveClass('sr-only');
    expect(live).toHaveTextContent('Đang tính giá…');

    resolveQuote(quote());
    await waitFor(() => expect(total).toHaveTextContent('48.000 VND'));
    expect(screen.queryByTestId('booking-total-pending-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('mobile-checkout-total-label')).toHaveTextContent('Tổng thanh toán');
    expect(mobileTotal).toHaveTextContent('48.000 VND');
    expect(live).toHaveTextContent(/^Tổng thanh toán 48\.000 VND\. Đã gồm phụ thu giờ cao điểm \+8\.000 VND/);
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
  });

  // SEC-PEAK-04 (and the L2 fallback after an error)
  it('falls back to the local total with the peak-hour caveat when the quote fails', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('booking-quote-fallback-note')).toHaveTextContent(
        'Giá tạm tính, chưa gồm phụ thu giờ cao điểm. Giá cuối cùng sẽ được xác nhận khi đặt chỗ.'
      );
    });
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('40.000 VND');
    expect(screen.queryByTestId('booking-total-pending-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('mobile-checkout-total-amount')).toHaveTextContent('40.000 VND');
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
  });

  // SEC-PEAK-03
  it('states the included peak surcharge right under the step 2 total while keeping the breakdown visible', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    await goToPaymentStep('48.000 VND');

    expect(detailsBox()).not.toHaveClass('hidden');
    expect(screen.getByTestId('booking-payment-peak-included')).toHaveTextContent(
      /^Đã gồm phụ thu giờ cao điểm \+8\.000 VND$/
    );
  });

  it('shows no included-surcharge line on step 2 when the multiplier is 1', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({ totalAmount: 40000, peakSurcharge: 0, peakLines: [] })
    );

    await goToPaymentStep('40.000 VND');

    expect(screen.queryByTestId('booking-payment-peak-included')).not.toBeInTheDocument();
  });

  // SEC-PEAK-02 (with A1: a different booking total stops before paying)
  it('uses the pending booking multiplier and total, not the stale quote, and pays a cheaper total at once', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    // The tariff changed between the quote and the booking: the booking was locked at x1.0.
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(
      pendingBooking({ totalFee: 40000, peakSurcharge: 0, peakMinutes: 0 })
    );

    await goToPaymentStep('48.000 VND');
    expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
    await createPendingBookingWithWallet();

    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('40.000 VND');
    });
    // Cheaper than shown (Duy, 20/11): no second press, the wallet is asked for the server amount.
    expect(useWalletStore.getState().pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 40000 }));
    expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('booking-payment-peak-included')).not.toBeInTheDocument();
    expect(within(detailsBox()).queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
    expect(within(detailsBox()).getByTestId('booking-hourly-tariff-note')).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
  });

  it('shows the surcharge locked on the pending booking when it differs from the quote', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(
      pendingBooking({ totalFee: 52000, peakSurcharge: 12000, peakMinutes: 120 })
    );

    await goToPaymentStep('48.000 VND');
    await createPendingBookingWithWallet();

    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('52.000 VND');
    });
    // The booking locked 12.000 of surcharge: base 40.000 + 12.000 = 52.000, shown as one line.
    expect(screen.getByTestId('booking-payment-peak-included')).toHaveTextContent(
      /^Đã gồm phụ thu giờ cao điểm \+12\.000 VND$/
    );
    expect(within(detailsBox()).getByTestId('booking-peak-surcharge')).toHaveTextContent(
      /Phụ thu giờ cao điểm \(120 phút\):\s*\+12\.000 VND/
    );
    expect(screen.getByTestId('booking-price-updated-note')).toHaveTextContent(
      'Giá đã được cập nhật: 48.000 VND → 52.000 VND (gồm phụ thu giờ cao điểm). Vui lòng kiểm tra và bấm thanh toán lại.'
    );
  });

  it('shows no update notice when the booking total matches the quote', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());

    await goToPaymentStep('48.000 VND');
    await createPendingBookingWithWallet();

    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('48.000 VND');
    });
    expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('booking-payment-peak-included')).toHaveTextContent(
      /^Đã gồm phụ thu giờ cao điểm \+8\.000 VND$/
    );
  });

  // QA 22/11: a window over 24h has no price, so the local estimate must not be shown as the total.
  it('shows no total for an hourly window longer than the 7-day limit', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    const dayAfter = new Date(tomorrow.getTime() + 7 * 24 * 60 * 60 * 1000);
    const endDate = `${dayAfter.getFullYear()}-${String(dayAfter.getMonth() + 1).padStart(2, '0')}-${String(
      dayAfter.getDate()
    ).padStart(2, '0')}`;
    render(
      <MemoryRouter
        initialEntries={[
          `/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=17:00&endDate=${endDate}&endTime=19:00`,
        ]}
      >
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent(/^—$/);
    expect(screen.getByTestId('mobile-checkout-total-amount')).toHaveTextContent(/^—$/);
    expect(screen.getByTestId('booking-total-live')).toHaveTextContent('tối đa 7 ngày');
    expect(screen.queryByTestId('booking-hourly-tariff-note')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('booking-price-unavailable').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    expect(bookingService.getReservationQuote).not.toHaveBeenCalled();
  });
});
