import { typeWalletPin } from '@/test/typeWalletPin';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';

const pricingMock = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
}));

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
    getCurrentPricing: vi.fn(async () => pricingMock.current),
  },
}));

import BookingPage from '../BookingPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService, type ReservationQuote } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';
import type { BookingReservation } from '@/domain/entities/booking.entity';

const basePricing = {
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
  peakMultiplier: 1.2,
  maxDynamicMultiplier: 1.5,
  peakWindows: [{ start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5] }],
};

// Next Monday 17:30 – 19:30 Vietnam time, written in the device time zone like the page reads it.
const pad = (n: number) => String(n).padStart(2, '0');
const nextVietnamMonday = () => {
  const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  while (new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 10, 30)).getUTCDay() !== 1) {
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 10, 30));
};
const startInstant = nextVietnamMonday();
const endInstant = new Date(startInstant.getTime() + 2 * 60 * 60 * 1000);
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// Local tariff for 2 hours: 30.000 (first 90 min) + 10.000 (next 30 min rounded to the hour) = 40.000.
const bookingUrl =
  `/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0&startDate=${localDate(startInstant)}` +
  `&startTime=${localTime(startInstant)}&endDate=${localDate(endInstant)}&endTime=${localTime(endInstant)}`;

const quote = (overrides: Partial<ReservationQuote> = {}): ReservationQuote => ({
  parkingLotId: '11111111-1111-1111-1111-111111111111',
  startTime: startInstant.toISOString(),
  endTime: endInstant.toISOString(),
  bookingType: 'hourly',
  totalAmount: 48000,
  totalHours: 2,
  hourlyRate: 10000,
  baseAmount: 40000,
  peakSurcharge: 8000,
  overnightAmount: 0,
  peakMinutes: 90,
  // Server lines of the time-segmented rule; the page never recomputes them.
  peakLines: [
    {
      kind: 'Peak',
      label: 'Giờ cao điểm 17:00–19:00',
      start: '2026-11-23T10:00:00Z',
      end: '2026-11-23T12:00:00Z',
      scheduleStart: '17:00',
      scheduleEnd: '19:00',
      minutes: 90,
      multiplier: 1.2,
      amount: 8000,
    },
  ],
  blocks: [],
  ...overrides,
});

const pendingBooking = (overrides: Partial<BookingReservation> = {}): BookingReservation => ({
  id: '33333333-3333-3333-3333-333333333333',
  bookingCode: 'BK-PEAK-02',
  lotId: 'bai-xe-nguyen-hue',
  slotCode: 'A-01',
  licensePlate: '51H-888.88',
  bookingType: 'hourly',
  startDate: localDate(startInstant),
  endDate: localDate(endInstant),
  startTime: localTime(startInstant),
  endTime: localTime(endInstant),
  totalFee: 48000,
  peakSurcharge: 8000,
  peakMinutes: 90,
  status: 'pending_payment',
  remainingSeconds: 900,
  ...overrides,
});

const setWallet = (balance: number, pay = vi.fn().mockResolvedValue({ success: true })) => {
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
    pay,
  } as never);
  return pay;
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[bookingUrl]}>
      <BookingPage />
    </MemoryRouter>
  );

const waitForVehicle = () =>
  waitFor(() => {
    expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
  });

const goToPaymentStep = async (shownTotal: string) => {
  renderPage();
  await waitFor(() => {
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent(shownTotal);
  });
  await waitForVehicle();
  await waitFor(() => expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
  await waitFor(() => {
    expect(screen.getByTestId('booking-payment-total-amount')).toBeInTheDocument();
  });
};

const UPDATED_NOTE =
  'Giá đã được cập nhật: 40.000 VND → 48.000 VND (gồm phụ thu giờ cao điểm). Vui lòng kiểm tra và bấm thanh toán lại.';

describe('BookingPage peak pricing: confirm a changed price, stale breakdown, plain-words reason', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    usePendingBookingStore.getState().clearPendingBooking();
    pricingMock.current = { ...basePricing };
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
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userId: null,
      email: '',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0988123456',
    });
    setWallet(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // A1 (Duy 20/11: stop only when the server total is higher than the total shown)
  it('stops before PayOS only when the server total is higher than the total shown, then pays on the second press', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    const createSpy = vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());
    const payosSpy = vi
      .spyOn(paymentService, 'createPayosPaymentUrl')
      .mockResolvedValue({ success: false, message: 'PayOS tắt (test).' } as never);

    await goToPaymentStep('40.000 VND');
    const region = screen.getByTestId('booking-price-change-region');
    // The note takes focus itself; a live region on top would make screen readers read it twice.
    expect(region).not.toHaveAttribute('role');
    expect(region).not.toHaveAttribute('aria-live');
    expect(region).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Hiển thị mã QR' }));

    await waitFor(() => expect(within(region).getByTestId('booking-price-updated-note')).toHaveTextContent(UPDATED_NOTE));
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(payosSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('48.000 VND');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('booking-price-updated-note')));

    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Hiển thị mã QR' }));

    await waitFor(() => expect(payosSpy).toHaveBeenCalledTimes(1));
    expect(payosSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 48000 }));
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('pays on the first press when the booking total equals the total shown', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());
    const payosSpy = vi
      .spyOn(paymentService, 'createPayosPaymentUrl')
      .mockResolvedValue({ success: false, message: 'PayOS tắt (test).' } as never);

    await goToPaymentStep('48.000 VND');
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Hiển thị mã QR' }));

    await waitFor(() => expect(payosSpy).toHaveBeenCalledTimes(1));
    expect(payosSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 48000 }));
    expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
  });

  it('pays a cheaper server total on the first press with the server amount', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());
    // The tariff changed after the quote: the booking was locked without the surcharge.
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking({ totalFee: 40000, peakSurcharge: 0, peakMinutes: 0 }));
    const payosSpy = vi
      .spyOn(paymentService, 'createPayosPaymentUrl')
      .mockResolvedValue({ success: false, message: 'PayOS tắt (test).' } as never);

    await goToPaymentStep('48.000 VND');
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Hiển thị mã QR' }));

    await waitFor(() => expect(payosSpy).toHaveBeenCalledTimes(1));
    expect(payosSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 40000 }));
    expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('40.000 VND');
    expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
  });

  it('does not charge the wallet an amount the customer has not seen', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());
    const pay = setWallet(1000000);

    await goToPaymentStep('40.000 VND');
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán bằng Ví SPACEIN' }));
    typeWalletPin(screen.getByLabelText('Mã PIN Ví SPACEIN'), '012345');

    await waitFor(() => expect(screen.getByTestId('booking-price-updated-note')).toHaveTextContent(UPDATED_NOTE));
    expect(pay).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán bằng Ví SPACEIN' }));
    typeWalletPin(screen.getByLabelText('Mã PIN Ví SPACEIN'), '012345');

    await waitFor(() => expect(pay).toHaveBeenCalledTimes(1));
    expect(pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 48000 }));
  });

  it('stops before VNPay when the server total is higher than the total shown', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());
    const vnpaySpy = vi
      .spyOn(paymentService, 'createVnpayPaymentUrl')
      .mockResolvedValue({ success: false, message: 'VNPay tắt (test).' } as never);

    await goToPaymentStep('40.000 VND');
    fireEvent.click(screen.getByTestId('payment-option-vnpay'));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo đặt chỗ & Thanh toán qua VNPay' }));

    await waitFor(() => expect(screen.getByTestId('booking-price-updated-note')).toHaveTextContent(UPDATED_NOTE));
    expect(vnpaySpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo đặt chỗ & Thanh toán qua VNPay' }));

    await waitFor(() => expect(vnpaySpy).toHaveBeenCalledTimes(1));
    expect(vnpaySpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 48000 }));
  });

  it('stops the mobile pay button too when the server total is higher than the total shown', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    vi.spyOn(bookingService, 'createBooking').mockResolvedValue(pendingBooking());
    const payosSpy = vi
      .spyOn(paymentService, 'createPayosPaymentUrl')
      .mockResolvedValue({ success: false, message: 'PayOS tắt (test).' } as never);

    await goToPaymentStep('40.000 VND');
    fireEvent.click(screen.getByTestId('mobile-checkout-pay-btn'));

    await waitFor(() => expect(screen.getByTestId('booking-price-updated-note')).toHaveTextContent(UPDATED_NOTE));
    expect(payosSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('mobile-checkout-total-amount')).toHaveTextContent('48.000 VND');

    fireEvent.click(screen.getByTestId('mobile-checkout-pay-btn'));

    await waitFor(() => expect(payosSpy).toHaveBeenCalledTimes(1));
    expect(payosSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 48000 }));
  });

  // Review 2, Medium-1
  it('gives up on a quote that never answers after 8 s and unlocks Tiếp tục with the estimate', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const quoteSpy = vi
      .spyOn(bookingService, 'getReservationQuote')
      .mockImplementation(() => new Promise<ReservationQuote>(() => {}));

    renderPage();
    await waitFor(() => expect(quoteSpy).toHaveBeenCalled());
    await waitForVehicle();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    expect(screen.getByTestId('booking-total-pending-note')).toBeInTheDocument();
    const signal = quoteSpy.mock.calls[quoteSpy.mock.calls.length - 1][4] as AbortSignal;

    await act(async () => {
      vi.advanceTimersByTime(8000);
    });

    await waitFor(() => expect(screen.getByTestId('booking-quote-fallback-note')).toBeInTheDocument());
    expect(signal.aborted).toBe(true);
    expect(screen.queryByTestId('booking-total-pending-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('40.000 VND');
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
  });

  // A4
  it('replaces the previous window breakdown with "Đang tính lại…" while the new quote loads', async () => {
    vi.spyOn(bookingService, 'getReservationQuote')
      .mockResolvedValueOnce(quote())
      .mockImplementation(() => new Promise<ReservationQuote>(() => {}));

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-peak-surcharge')).toBeInTheDocument());
    await waitForVehicle();

    fireEvent.change(document.getElementById('start-dt-minute')!, { target: { value: '15' } });

    const recalculating = await screen.findByTestId('booking-price-recalculating');
    expect(recalculating).toHaveTextContent('Đang tính lại…');
    expect(recalculating.parentElement).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('booking-hourly-tariff-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('booking-total-peak-reason')).not.toBeInTheDocument();
    // The total keeps the last server value, labelled, not dimmed.
    const total = screen.getByTestId('booking-total-amount');
    expect(total).toHaveTextContent('48.000 VND');
    expect(total.className).not.toMatch(/opacity/);
    expect(screen.getByTestId('booking-total-pending-note')).toHaveTextContent('Đang tính giá…');
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
  });

  it('links the peak time hint to the hour and minute inputs and keeps the mobile reason wrapping', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    renderPage();
    const hint = await screen.findByTestId('booking-peak-time-hint');
    expect(hint.id).toBeTruthy();
    for (const id of ['start-dt-hour', 'start-dt-minute', 'end-dt-hour', 'end-dt-minute']) {
      expect(document.getElementById(id)?.getAttribute('aria-describedby')).toContain(hint.id);
    }
    await waitFor(() => expect(screen.getByTestId('mobile-checkout-peak-reason')).toBeInTheDocument());
    expect(screen.getByTestId('mobile-checkout-peak-reason').className).not.toContain('truncate');
  });

  // B1
  it('explains the surcharge in plain words next to every total and under the time picker', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('booking-total-peak-reason')).toHaveTextContent('Đã gồm phụ thu giờ cao điểm +8.000 VND');
    });
    expect(screen.getByTestId('mobile-checkout-peak-reason')).toHaveTextContent('Đã gồm phụ thu giờ cao điểm +8.000 VND');
    expect(screen.getByTestId('booking-peak-surcharge')).toHaveTextContent(/Phụ thu giờ cao điểm 17:00–19:00 \(90 phút, \+20%\):\s*\+8\.000 VND/);
    expect(screen.queryByText(/×1,2/)).not.toBeInTheDocument();
    expect(screen.getByTestId('booking-peak-time-hint')).toHaveTextContent(
      'Phần thời gian trong 17:00–19:00 (T2–T6) tính thêm 20%.'
    );

    await waitForVehicle();
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-peak-included')).toHaveTextContent(
        'Đã gồm phụ thu giờ cao điểm +8.000 VND'
      );
    });
  });

  // Review 2, Low-2
  it('hides the time picker hint when the current quote has no peak surcharge', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({ totalAmount: 40000, baseAmount: 40000, peakSurcharge: 0, peakLines: [] })
    );

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('40.000 VND'));
    await waitFor(() => expect(screen.queryByTestId('booking-total-pending-note')).not.toBeInTheDocument());
    expect(screen.queryByTestId('booking-peak-time-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('booking-total-peak-reason')).not.toBeInTheDocument();
  });

  it('keeps the time picker hint while the quote loads and when it fails', async () => {
    vi.spyOn(bookingService, 'getReservationQuote')
      .mockImplementationOnce(() => new Promise<ReservationQuote>(() => {}))
      .mockRejectedValue(new Error('offline'));

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-peak-time-hint')).toBeInTheDocument());
    expect(screen.getByTestId('booking-total-pending-note')).toBeInTheDocument();

    // A new window (17:15) is priced and the quote fails: the hint stays, the estimate note shows.
    fireEvent.change(document.getElementById('start-dt-minute')!, { target: { value: '15' } });
    await waitFor(() => expect(screen.getByTestId('booking-quote-fallback-note')).toBeInTheDocument());
    expect(screen.getByTestId('booking-peak-time-hint')).toHaveTextContent('Phần thời gian trong 17:00–19:00 (T2–T6) tính thêm 20%.');
  });

  it('keeps the server reason and shows no hint when the loaded schedule has no window', async () => {
    // The server applied a surcharge the loaded schedule does not show (e.g. it changed): no hours are guessed.
    pricingMock.current = { ...basePricing, peakWindows: [] };
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('booking-total-peak-reason')).toHaveTextContent(/^Đã gồm phụ thu giờ cao điểm \+8\.000 VND$/);
    });
    expect(screen.queryByTestId('booking-peak-time-hint')).not.toBeInTheDocument();
  });
  // Time-segmented rule: one row per server line, base rows from the server blocks.
  it('shows one surcharge row per server line and the base fee from the server blocks', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      quote({
        totalAmount: 58000,
        baseAmount: 50000,
        peakSurcharge: 8000,
        peakMinutes: 120,
        peakLines: [
          { kind: 'Peak', label: '', start: '2026-11-23T10:30:00Z', end: '2026-11-23T12:00:00Z', scheduleStart: '17:00', scheduleEnd: '19:00', minutes: 90, multiplier: 1.2, amount: 5000 },
          { kind: 'Peak', label: '', start: '2026-11-23T12:00:00Z', end: '2026-11-23T12:30:00Z', scheduleStart: '19:00', scheduleEnd: '20:00', minutes: 30, multiplier: 1.4, amount: 3000 },
        ],
        blocks: [
          { kind: 'FirstBlock', start: '', end: '', minutes: 90, price: 30000 },
          { kind: 'Hourly', start: '', end: '', minutes: 60, price: 10000 },
          { kind: 'Hourly', start: '', end: '', minutes: 60, price: 10000 },
        ],
      })
    );

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('58.000 VND'));
    const rows = screen.getAllByTestId('booking-peak-surcharge');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/Phụ thu giờ cao điểm 17:00–19:00 \(90 phút, \+20%\):\s*\+5\.000 VND/);
    expect(rows[1]).toHaveTextContent(/Phụ thu giờ cao điểm 19:00–20:00 \(30 phút, \+40%\):\s*\+3\.000 VND/);
    const tariff = screen.getByTestId('booking-hourly-tariff-note');
    expect(tariff).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
    expect(tariff).toHaveTextContent(/2 giờ tiếp theo:\s*20\.000 VND/);
    expect(screen.getByTestId('booking-total-peak-reason')).toHaveTextContent('Đã gồm phụ thu giờ cao điểm +8.000 VND');
  });

  it('hints every window the booking runs into, not only the one at the start time', async () => {
    // 17:30 – 19:30 starts outside 18:00 – 20:00 but runs into it; 07:00 – 09:00 is not met.
    pricingMock.current = {
      ...basePricing,
      peakWindows: [
        { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5] },
        { start: '18:00', end: '20:00', days: [1, 2, 3, 4, 5], multiplier: 1.3 },
      ],
    };
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-peak-time-hint')).toBeInTheDocument());
    const hints = screen.getAllByTestId('booking-peak-time-hint');
    expect(hints).toHaveLength(1);
    expect(hints[0]).toHaveTextContent('Phần thời gian trong 18:00–20:00 (T2–T6) tính thêm 30%.');
  });

  it('shows no hint on a weekend day outside the window days', async () => {
    pricingMock.current = { ...basePricing, peakWindows: [{ start: '17:00', end: '19:00', days: [6, 7] }] };
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(quote());

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('48.000 VND'));
    expect(screen.queryByTestId('booking-peak-time-hint')).not.toBeInTheDocument();
  });
});
