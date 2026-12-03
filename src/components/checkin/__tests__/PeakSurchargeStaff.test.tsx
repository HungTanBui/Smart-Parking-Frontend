import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import VehicleInfoForm from '../VehicleInfoForm';
import SessionDetailModal from '../SessionDetailModal';
import { ReservationLookupPanel } from '../ReservationLookupPanel';
import {
  checkinService,
  type RecognitionResult,
  type SessionDetailData,
  type SessionHistoryItem,
} from '@/services/api/checkin.service';
import { sessionApiClient } from '@/services/api/apiClient';
import { bookingService } from '@/services/api/booking.service';
import type { BookingReservation } from '@/domain/entities/booking.entity';
import type { PeakLine } from '@/services/api/pricing.types';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Contract row #1: drive-in Monday 16:45–18:45, window 17:00–19:00 ×1,2 (no occupancy surcharge since 25/11).
const lines: PeakLine[] = [
  {
    kind: 'Peak',
    label: 'Giờ cao điểm 17:00–19:00 (T2 23/11)',
    start: '2026-11-23T10:00:00Z',
    end: '2026-11-23T11:45:00Z',
    scheduleStart: '17:00',
    scheduleEnd: '19:00',
    minutes: 105,
    multiplier: 1.2,
    amount: 7000,
  },
];

const checkout = (overrides: Partial<RecognitionResult> = {}): RecognitionResult => ({
  sessionId: 's1',
  licensePlate: '51K-123.45',
  entryLicensePlate: '51K-123.45',
  confidence: 95,
  fullImageUrl: '',
  croppedPlateUrl: '',
  checkInDate: '23-11-2026',
  checkInTime: '16:45:00',
  assignedSlot: 'A-01',
  ticketType: 'Vãng lai',
  checkOutDate: '23-11-2026',
  checkOutTime: '18:45:00',
  totalDuration: '02h 00m',
  estimatedFee: 47000,
  status: 'valid',
  peakSurchargeVnd: 7000,
  peakLines: lines,
  ...overrides,
});

describe('VehicleInfoForm checkout peak surcharge', () => {
  it('shows the surcharge in the fee and one row per line inside the info popover', () => {
    render(<VehicleInfoForm mode="checkout" uiState="success" data={checkout()} onChange={vi.fn()} />);

    expect(screen.queryByTestId('checkout-peak-surcharge')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));

    expect(screen.getByTestId('checkout-peak-surcharge')).toHaveTextContent(/^Gồm phụ thu 7\.000 ₫/);
    const rows = screen.getAllByTestId('checkout-peak-line');
    expect(rows.map((r) => r.textContent)).toEqual([
      'Phụ thu giờ cao điểm 17:00–19:00 (105 phút, +20%): 7.000 ₫',
    ]);
  });

  it('says the amount is the whole stay before the prepaid part for a booking', () => {
    render(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={checkout({ ticketType: 'Đặt trước', reservationId: 'r1', estimatedFee: 10000, peakLines: [] })}
        onChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));
    expect(screen.getByTestId('checkout-peak-surcharge')).toHaveTextContent(
      'Phí theo thời gian cả lượt (trước khi trừ trả trước) gồm phụ thu 7.000 ₫'
    );
    expect(screen.queryByTestId('checkout-peak-line')).not.toBeInTheDocument();
  });

  it('hides the surcharge note inside the popover when a walk-in fee was set below its own surcharge (manager override)', () => {
    render(<VehicleInfoForm mode="checkout" uiState="success" data={checkout({ estimatedFee: 5000 })} onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));
    expect(screen.queryByTestId('checkout-peak-surcharge')).not.toBeInTheDocument();
  });

  it('shows nothing without the new fields (older Session API) or while the fee is unavailable', () => {
    const { rerender } = render(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={checkout({ peakSurchargeVnd: undefined, peakLines: undefined })}
        onChange={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));
    expect(screen.queryByTestId('checkout-peak-surcharge')).not.toBeInTheDocument();

    rerender(<VehicleInfoForm mode="checkout" uiState="success" data={checkout({ feeUnavailable: true })} onChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Chi tiết phí gửi xe' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-peak-surcharge')).not.toBeInTheDocument();
  });
});

const historyItem = (overrides: Partial<SessionHistoryItem> = {}): SessionHistoryItem => ({
  id: 's1',
  sessionCode: 'SES-1',
  entryLicensePlate: '51K-123.45',
  exitLicensePlate: '51K-123.45',
  slotCode: 'A-01',
  vehicleType: 'Car',
  checkInDate: '23-11-2026',
  checkInTime: '16:45:00',
  checkOutDate: '23-11-2026',
  checkOutTime: '18:45:00',
  totalDuration: '02h 00m',
  totalFee: 52000,
  status: 'Completed',
  entryConfidence: 95,
  entryFullImageUrl: '',
  ...overrides,
});

describe('SessionDetailModal peak surcharge', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('shows the surcharge and its lines for a completed session', async () => {
    vi.spyOn(checkinService, 'getSessionDetail').mockResolvedValue({
      id: 's1',
      sessionCode: 'SES-1',
      parkingLotId: 'lot-1',
      slotId: 'slot-1',
      slotCode: 'A-01',
      vehicleType: 'Car',
      status: 'Completed',
      entryLicensePlate: '51K-123.45',
      entryConfidence: 95,
      entryDate: '23-11-2026',
      entryTime: '16:45:00',
      entryFullImageUrl: '',
      totalDuration: '02h 00m',
      totalFeeVnd: 47000,
      peakSurchargeVnd: 7000,
      peakLines: lines,
    } as SessionDetailData);

    render(<SessionDetailModal session={historyItem({ totalFee: 47000 })} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getAllByTestId('session-peak-line')).toHaveLength(1));
    expect(screen.getByTestId('session-peak-surcharge')).toHaveTextContent(/^Gồm phụ thu: 7\.000 ₫/);
  });

  it('does not say a replaced fee includes the surcharge: prepaid shows the whole-stay wording, override hides it', async () => {
    vi.spyOn(checkinService, 'getSessionDetail').mockResolvedValue(null);
    // Booked car leaving inside its window: 0 ₫ collected, 8.000 ₫ is the surcharge of the whole stay.
    const prepaid = render(
      <SessionDetailModal
        session={historyItem({ totalFee: 0, reservationId: 'r1', ticketType: 'Đặt trước', peakSurchargeVnd: 8000 })}
        onClose={vi.fn()}
      />
    );
    await waitFor(() =>
      expect(screen.getByTestId('session-peak-surcharge')).toHaveTextContent(
        'Phí theo thời gian cả lượt (trước khi trừ trả trước) gồm phụ thu 8.000 ₫'
      )
    );
    expect(screen.queryByText(/^Gồm phụ thu/)).not.toBeInTheDocument();
    prepaid.unmount();

    render(<SessionDetailModal session={historyItem({ totalFee: 3000, peakSurchargeVnd: 8000 })} onClose={vi.fn()} />);
    await waitFor(() => expect(checkinService.getSessionDetail).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('session-peak-surcharge')).not.toBeInTheDocument();
  });

  it('shows the amount from the list when the detail cannot be loaded, and nothing for an active session', async () => {
    vi.spyOn(checkinService, 'getSessionDetail').mockResolvedValue(null);
    const { unmount } = render(<SessionDetailModal session={historyItem({ peakSurchargeVnd: 7000 })} onClose={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId('session-peak-surcharge')).toHaveTextContent('Gồm phụ thu: 7.000 ₫')
    );
    expect(screen.queryByTestId('session-peak-line')).not.toBeInTheDocument();
    unmount();

    render(<SessionDetailModal session={historyItem({ status: 'Active', peakSurchargeVnd: null })} onClose={vi.fn()} />);
    await waitFor(() => expect(checkinService.getSessionDetail).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('session-peak-surcharge')).not.toBeInTheDocument();
  });
});

describe('ReservationLookupPanel peak surcharge', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('notes the surcharge already in the booking total, only when there is one', async () => {
    const booking: BookingReservation = {
      id: 'r1',
      bookingCode: 'RES-100',
      lotId: 'lot-1',
      slotCode: 'A-01',
      licensePlate: '51H-123.45',
      startDate: '2099-01-05',
      startTime: '17:00',
      endDate: '2099-01-05',
      endTime: '19:00',
      totalFee: 48000,
      peakSurcharge: 8000,
      status: 'confirmed',
      paymentStatus: 'paid',
    };
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([
      booking,
      { ...booking, id: 'r2', bookingCode: 'RES-200', totalFee: 40000, peakSurcharge: 0 },
    ]);
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu vé/ }));
    const input = screen.getByLabelText('Mã vé hoặc biển số');
    fireEvent.change(input, { target: { value: '51H-123.45' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    await screen.findByText(/RES-200/);
    expect(screen.getAllByTestId('lookup-peak-surcharge')).toHaveLength(1);
    expect(screen.getByTestId('lookup-peak-surcharge')).toHaveTextContent('Đã gồm phụ thu giờ cao điểm 8.000 ₫');
  });
});

describe('checkinService peak fields', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('maps the surcharge and lines of a checked-out session and drops bad lines', async () => {
    vi.spyOn(sessionApiClient, 'post').mockResolvedValue({
      success: true,
      data: {
        id: 's1',
        status: 'Completed',
        entryLicensePlate: '51K-123.45',
        totalFeeVnd: 52000,
        peakSurchargeVnd: 12000,
        peakLines: [...lines, { kind: 'Bad', amount: 1 }],
      },
    } as never);

    const res = await checkinService.confirmCheckOut({
      entryLicensePlate: '51K-123.45',
      exitLicensePlate: '51K-123.45',
      checkInTime: 'x',
      checkOutTime: 'y',
    });

    expect(res.session?.peakSurchargeVnd).toBe(12000);
    expect(res.session?.peakLines).toEqual(lines);
  });

  it('leaves the peak fields out when an older Session API does not send them', async () => {
    vi.spyOn(sessionApiClient, 'get').mockResolvedValue({
      success: true,
      data: { id: 's1', status: 'Active', entryLicensePlate: '51K-123.45', totalFeeVnd: 0 },
    } as never);

    const session = await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1');

    expect(session?.peakSurchargeVnd).toBeUndefined();
    expect(session?.peakLines).toBeUndefined();
  });
});
