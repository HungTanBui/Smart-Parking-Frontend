import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { checkinService } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const renderPage = (props = {}) =>
  render(
    <BrowserRouter>
      <StaffCheckInOutPage {...props} />
    </BrowserRouter>
  );

const checkout = { ...MOCK_SCENARIOS.success.checkout, sessionId: 'sess-1', estimatedFee: 45000 };
const completedSession = {
  id: 'sess-1',
  entryLicensePlate: checkout.entryLicensePlate,
  assignedSlotCode: checkout.assignedSlot,
  entryConfidence: checkout.confidence,
  entryFullImageUrl: checkout.entryFullImageUrl || '',
  entryCroppedPlateUrl: checkout.entryCroppedPlateUrl || '',
  checkInDate: checkout.checkInDate,
  checkInTime: checkout.checkInTime,
  checkOutDate: checkout.checkOutDate || '',
  checkOutTime: checkout.checkOutTime || '',
  totalDuration: checkout.totalDuration,
  status: 'Completed',
  totalFee: 46000,
};

const submitQuery = (value: string) => {
  const input = screen.getByLabelText('Mã vé hoặc biển số');
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(input.closest('form') as HTMLFormElement);
};

describe('StaffCheckInOutPage wave 2 (lookup + cash)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({
      role: 'staff',
      userId: null,
      assignedLots: [{ id: 'lot-1', name: 'Bãi 1', code: 'B1' } as never],
    });
    useParkingLotStore.setState({ activeLotId: 'lot-1' });
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue(null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useUserStore.setState({ role: 'guest', assignedLots: [] });
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('collects the session fee in cash at check-out', async () => {
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({
      success: true, message: 'Đã cho xe ra', session: completedSession,
    });
    const cash = vi.spyOn(paymentService, 'recordCashPayment').mockResolvedValue({ success: true, message: '', data: {} as never });
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: checkout });
    const ticket = screen.getByLabelText('Loại vé checkout');
    expect(ticket).toHaveValue('Vãng lai');
    expect(ticket).toHaveClass('bg-white');
    expect(screen.queryByRole('button', { name: /Thu tiền mặt/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Thu tiền mặt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    await waitFor(() =>
      expect(cash).toHaveBeenCalledWith({ orderReferenceId: 'sess-1', paymentType: 'SessionFee', amount: 46000, lotId: 'lot-1' })
    );
    expect(await screen.findByRole('status')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Thu tiền mặt/ })).toBeNull();
  });

  it('shows the API error when the session was already paid', async () => {
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({
      success: true, message: 'Đã cho xe ra', session: completedSession,
    });
    vi.spyOn(paymentService, 'recordCashPayment').mockRejectedValue(new Error('Phiên đã được thanh toán'));
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: checkout });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Thu tiền mặt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    expect(await screen.findByText('Phiên đã được thanh toán')).toBeDefined();
  });

  it('keeps the prepaid checkout quote and shows the ticket type without a cash action', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...checkout, ticketType: 'Đặt trước', reservationId: 'reservation-1', estimatedFee: 0,
    });
    vi.mocked(checkinService.lookupActiveSessionByPlate).mockResolvedValue({
      ...completedSession, status: 'Active', totalFee: 0, entryTimeUtc: '2026-11-19T14:29:32Z',
    });
    const genericQuote = vi.spyOn(checkinService, 'getFeeEstimate').mockResolvedValue(30000);
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({
      success: true, message: 'Đã cho xe ra', session: { ...completedSession, totalFee: 0 },
    });
    const { container } = renderPage();
    const lane = within(screen.getByLabelText('Làn Ra Check-out'));
    const checkoutInput = container.querySelectorAll('input[type="file"]')[1];
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:checkout');
    });
    fireEvent.change(checkoutInput, { target: { files: [new File(['x'], 'out.jpg', { type: 'image/jpeg' })] } });

    const ticket = lane.getByLabelText('Loại vé checkout');
    await waitFor(() => expect(ticket).toHaveValue('Đặt trước'));
    expect(ticket).toHaveClass('bg-emerald-100');
    expect(ticket).toBeDisabled();
    expect(lane.getByLabelText('Phí gửi xe checkout')).toHaveValue('0 ₫');
    expect(genericQuote).not.toHaveBeenCalled();
    fireEvent.click(lane.getByRole('button', { name: /Xác nhận Check-out/i }));
    await waitFor(() => expect(lane.getByText('Chờ xe...')).toBeDefined());
    expect(lane.queryByRole('button', { name: /Thu tiền mặt/ })).toBeNull();
  });

  it('uses the manually matched ticket type and waits for the final amount', async () => {
    vi.mocked(checkinService.lookupActiveSessionByPlate).mockResolvedValue({
      ...completedSession, id: 'monthly-session', status: 'Active', totalFee: 0,
      entryLicensePlate: '51A-888.88', ticketType: 'Vé tháng',
    });
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: checkout });
    const lane = within(screen.getByLabelText('Làn Ra Check-out'));
    fireEvent.change(lane.getByLabelText(/Biển số xe ra/i), { target: { value: '51A-888.88' } });

    const ticket = lane.getByLabelText('Loại vé checkout');
    await waitFor(() => expect(ticket).toHaveValue('Vé tháng'));
    expect(ticket).toHaveClass('bg-sky-100');
    expect(lane.getByLabelText('Phí gửi xe checkout')).toHaveValue('');
    expect(lane.getByText('Phí sẽ được tính khi xác nhận check-out')).toBeDefined();
  });

  it('prefills the check-in lane from a looked-up paid booking', async () => {
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([
      {
        id: 'r2', bookingCode: 'RES-200', lotId: 'lot-1', slotCode: 'B-07', licensePlate: '30A-999.99',
        startDate: '2099-01-01', startTime: '08:00', endDate: '2099-01-01', endTime: '10:00',
        totalFee: 1, status: 'confirmed', paymentStatus: 'paid',
      },
    ]);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu vé/ }));
    submitQuery('RES-200');
    expect(bookingService.lookupReservations).toHaveBeenCalledWith('lot-1', { code: 'RES-200' });
    fireEvent.click(await screen.findByRole('button', { name: 'Dùng cho check-in' }));
    expect(screen.getAllByDisplayValue('30A-999.99').length).toBeGreaterThan(0);
    expect(screen.getAllByDisplayValue('B-07').length).toBeGreaterThan(0);
    const ticketSelect = screen.getByLabelText('Loại vé checkin') as HTMLSelectElement;
    expect(ticketSelect.value).toBe('Đặt trước');
    expect(ticketSelect.className).toContain('bg-emerald-100');
    expect(ticketSelect.disabled).toBe(true);
  });

  it('shows the booking reason after a plate lookup', async () => {
    vi.spyOn(checkinService, 'lookupBookingForCheckIn').mockResolvedValue({ hasActiveBooking: false, bookingMessage: 'X' });
    renderPage({ initialCheckInState: 'success', initialCheckInData: MOCK_SCENARIOS.success.checkin });
    fireEvent.change(screen.getAllByLabelText(/Biển số xe vào/i)[0], { target: { value: '51A-888.88' } });
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('X', { id: 'checkin-booking-reason', duration: 8000 }));
  });

  it('shows the booking reason after walk-in recognition', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin, ticketType: 'Vãng lai', bookingMessage: 'X',
    });
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:x') });
    const { container } = renderPage();
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['x'], 'cam.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('X', { id: 'checkin-booking-reason', duration: 8000 }));
  });

  it('applies distinct ticket-type backgrounds (white walk-in, green booking, blue monthly) and locks manual switching on lookup', async () => {
    vi.spyOn(checkinService, 'lookupBookingForCheckIn').mockResolvedValue({
      hasActiveBooking: true,
      reservationId: 'res-m1',
      slotCode: 'M-02',
      ticketType: 'Vé tháng',
    });

    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: {
        ...MOCK_SCENARIOS.success.checkin,
        licensePlate: '51A-111.11',
        ticketType: 'Vãng lai',
      },
    });

    const ticketSelect = screen.getByLabelText('Loại vé checkin') as HTMLSelectElement;
    expect(ticketSelect.className).toContain('bg-white');
    expect(ticketSelect.disabled).toBe(true);

    const plateInput = screen.getAllByLabelText(/Biển số xe vào/i)[0];
    fireEvent.change(plateInput, { target: { value: '51A-888.88' } });

    await waitFor(() => {
      expect(checkinService.lookupBookingForCheckIn).toHaveBeenCalledWith('51A-888.88', 'lot-1');
      expect(ticketSelect.value).toBe('Vé tháng');
      expect(ticketSelect.className).toContain('bg-sky-100');
      expect(ticketSelect.disabled).toBe(true);
    });
  });
});
