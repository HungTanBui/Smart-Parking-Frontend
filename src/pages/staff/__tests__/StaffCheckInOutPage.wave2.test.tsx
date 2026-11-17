import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { checkinService } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const renderPage = (props = {}) =>
  render(
    <BrowserRouter>
      <StaffCheckInOutPage {...props} />
    </BrowserRouter>
  );

const checkout = { ...MOCK_SCENARIOS.success.checkout, sessionId: 'sess-1', estimatedFee: 45000 };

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
    useUserStore.setState({ role: 'guest', assignedLots: [] });
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('collects the session fee in cash at check-out', async () => {
    const cash = vi.spyOn(paymentService, 'recordCashPayment').mockResolvedValue({ success: true, message: '', data: {} as never });
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: checkout });
    fireEvent.click(screen.getByRole('button', { name: /Thu tiền mặt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    await waitFor(() =>
      expect(cash).toHaveBeenCalledWith({ orderReferenceId: 'sess-1', paymentType: 'SessionFee', amount: 45000, lotId: 'lot-1' })
    );
    expect(await screen.findByRole('status')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Thu tiền mặt/ })).toBeNull();
  });

  it('shows the API error when the session was already paid', async () => {
    vi.spyOn(paymentService, 'recordCashPayment').mockRejectedValue(new Error('Phiên đã được thanh toán'));
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: checkout });
    fireEvent.click(screen.getByRole('button', { name: /Thu tiền mặt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    expect(await screen.findByText('Phiên đã được thanh toán')).toBeDefined();
  });

  it('hides cash collection when there is no fee', () => {
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: { ...checkout, estimatedFee: 0 } });
    expect(screen.queryByRole('button', { name: /Thu tiền mặt/ })).toBeNull();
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
    expect((screen.getByLabelText('Loại vé checkin') as HTMLSelectElement).value).toBe('Đặt trước');
  });
});
