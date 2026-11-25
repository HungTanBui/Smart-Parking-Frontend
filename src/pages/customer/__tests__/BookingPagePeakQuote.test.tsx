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
import { ApiError } from '@/services/api/apiClient';
import { bookingService, type ReservationQuote } from '@/services/api/booking.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { useUserStore } from '@/stores/useUserStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';

const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
const targetDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
  tomorrow.getDate()
).padStart(2, '0')}`;
// 17:00-19:00: local tariff = 30.000 (first 90 min) + 10.000 (next hour) = 40.000.
const bookingUrl = `/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=17:00&endDate=${targetDate}&endTime=19:00`;

const peakQuote = (overrides: Partial<ReservationQuote> = {}): ReservationQuote => ({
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

describe('BookingPage peak-hour quote', () => {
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
    } as any);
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

  it('shows the peak surcharge line and the server total, also on the payment step', async () => {
    const quoteSpy = vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(peakQuote());

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('48.000 VND');
    });
    expect(quoteSpy).toHaveBeenCalledWith(
      'bai-xe-nguyen-hue',
      expect.stringMatching(/Z$/),
      expect.stringMatching(/Z$/),
      'hourly',
      expect.any(AbortSignal)
    );
    expect(screen.getByTestId('booking-peak-surcharge')).toHaveTextContent(
      /Phụ thu giờ cao điểm 17:00–19:00 \(120 phút, \+20%\):\s*\+8\.000 VND/
    );
    // Time-based lines keep the local tariff breakdown.
    expect(screen.getByTestId('booking-hourly-tariff-note')).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
    expect(screen.queryByTestId('booking-quote-fallback-note')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('48.000 VND');
    });
    const details = document.getElementById('booking-payment-price-details')!;
    expect(within(details).getByTestId('booking-peak-surcharge')).toHaveTextContent('+8.000 VND');
  });

  it('shows no surcharge line when the quote has no peak surcharge', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(
      peakQuote({ totalAmount: 40000, peakSurcharge: 0, peakLines: [] })
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('40.000 VND');
    });
    expect(screen.queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
  });

  it('falls back to the local estimate with a note when the quote fails', async () => {
    const quoteSpy = vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('booking-quote-fallback-note')).toHaveTextContent(
        'Giá cuối cùng sẽ được xác nhận khi đặt chỗ.'
      );
    });
    expect(quoteSpy).toHaveBeenCalled();
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('40.000 VND');
    expect(screen.queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
  });

  it('shows the server reason and blocks Tiếp tục when the quote is rejected with 400', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(
      new ApiError('Lượt đặt theo giờ tối đa 24 giờ.', 400, undefined, 'VALIDATION_ERROR')
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('booking-quote-invalid-note')).toHaveTextContent('Lượt đặt theo giờ tối đa 24 giờ.');
    });
    expect(screen.queryByTestId('booking-quote-fallback-note')).not.toBeInTheDocument();
    expect(screen.queryByText(/chưa gồm phụ thu/i)).not.toBeInTheDocument();
    await waitForVehicle();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    expect(screen.getByTestId('mobile-checkout-next-btn')).toBeDisabled();
    // The live region reads the reason, never a total.
    expect(screen.getByTestId('booking-total-live')).toHaveTextContent('Lượt đặt theo giờ tối đa 24 giờ.');
    expect(screen.getByTestId('booking-total-live')).not.toHaveTextContent('0 VND');
  });

  it('shows a dash instead of the estimate while the quote is rejected', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new ApiError('Không hợp lệ.', 400));

    renderPage();

    await waitFor(() => expect(screen.getByTestId('booking-quote-invalid-note')).toBeInTheDocument());
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('—');
    expect(screen.getByTestId('booking-total-amount')).not.toHaveTextContent('VND');
    expect(screen.getByTestId('mobile-checkout-total-amount')).toHaveTextContent('—');
  });

  it('clears the rejection and re-enables Tiếp tục once a changed time gets a valid quote', async () => {
    const quoteSpy = vi
      .spyOn(bookingService, 'getReservationQuote')
      .mockRejectedValueOnce(new ApiError('Không hợp lệ.', 400))
      .mockResolvedValue(peakQuote());

    renderPage();
    await waitFor(() => expect(screen.getByTestId('booking-quote-invalid-note')).toBeInTheDocument());
    await waitForVehicle();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();

    const minute = document.getElementById('end-dt-minute') as HTMLInputElement;
    fireEvent.change(minute, { target: { value: '30' } });
    fireEvent.blur(minute);

    await waitFor(() => expect(quoteSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('booking-quote-invalid-note')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled());
  });

  it('keeps the estimate and enables Tiếp tục when the quote fails with a network error', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockRejectedValue(new Error('Failed to fetch'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    renderPage();

    await waitFor(() => expect(screen.getByTestId('booking-quote-fallback-note')).toBeInTheDocument());
    expect(screen.queryByTestId('booking-quote-invalid-note')).not.toBeInTheDocument();
    await waitForVehicle();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
  });

  it('does not announce a 0 VND total while the time range is invalid', async () => {
    vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(peakQuote());
    render(
      <MemoryRouter
        initialEntries={[
          `/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=19:00&endDate=${targetDate}&endTime=17:00`,
        ]}
      >
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('booking-total-live')).toHaveTextContent(/Giờ kết thúc \(17:00\) không hợp lệ/);
    });
    expect(screen.getByTestId('booking-total-live')).not.toHaveTextContent('Tổng thanh toán');
  });

  it('ignores a stale quote that resolves after the schedule changed', async () => {
    let resolveStale: (quote: ReservationQuote) => void = () => {};
    const quoteSpy = vi
      .spyOn(bookingService, 'getReservationQuote')
      .mockImplementationOnce(
        () =>
          new Promise<ReservationQuote>((resolve) => {
            resolveStale = resolve;
          })
      )
      .mockResolvedValue(peakQuote());

    renderPage();
    await waitFor(() => expect(quoteSpy).toHaveBeenCalledTimes(1));
    const staleSignal = quoteSpy.mock.calls[0][4] as AbortSignal;

    // Changing the booking end time cancels the in-flight request and asks again.
    const endHourInput = screen.getAllByLabelText('Giờ')[1];
    fireEvent.change(endHourInput, { target: { value: '20' } });
    fireEvent.blur(endHourInput);
    await waitFor(() => {
      expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('48.000 VND');
    });
    expect(staleSignal.aborted).toBe(true);

    resolveStale(peakQuote({ totalAmount: 99000, peakSurcharge: 59000 }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent('48.000 VND');
    expect(screen.queryByText('99.000 VND')).not.toBeInTheDocument();
  });

  it('does not request a quote or show a surcharge for a monthly subscription', async () => {
    const quoteSpy = vi.spyOn(bookingService, 'getReservationQuote').mockResolvedValue(peakQuote());
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      id: 'sub-1',
      bookingCode: 'SUB-20261123-111111',
      lotId: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      slotCode: 'A-01',
      licensePlate: '51H-888.88',
      startDate: targetDate,
      endDate: targetDate,
      startTime: '17:00',
      endTime: '17:00',
      durationHours: 720,
      totalFee: 1600000,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      remainingSeconds: 600,
      bookingType: 'monthly',
    });

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&resume=sub-1']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('1.600.000 VND');
    });
    await new Promise((r) => setTimeout(r, 400));
    expect(quoteSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('booking-peak-surcharge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('booking-quote-fallback-note')).not.toBeInTheDocument();
  });
});
