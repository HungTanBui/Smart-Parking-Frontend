import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ReservationLookupPanel } from '../ReservationLookupPanel';
import { isTooEarlyForCheckIn } from '@/utils/bookingEntryWindow';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { BookingReservation } from '@/domain/entities/booking.entity';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const pending: BookingReservation = {
  id: 'r1',
  bookingCode: 'RES-100',
  lotId: 'lot-1',
  slotCode: 'A-01',
  licensePlate: '51H-123.45',
  startDate: '2099-01-01',
  startTime: '08:00',
  endDate: '2099-01-01',
  endTime: '10:00',
  totalFee: 30000,
  status: 'pending_payment',
  paymentStatus: 'unpaid',
};
const confirmed: BookingReservation = { ...pending, id: 'r2', bookingCode: 'RES-200', status: 'confirmed', paymentStatus: 'paid' };

const open = () => fireEvent.click(screen.getByRole('button', { name: /Tra cứu vé/ }));

const submitQuery = (value: string) => {
  const input = screen.getByLabelText('Mã vé hoặc biển số');
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(input.closest('form') as HTMLFormElement);
};

describe('ReservationLookupPanel', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('looks up by code with the keyboard (Enter) and shows the result', async () => {
    const lookup = vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([pending]);
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    expect(screen.queryByLabelText('Mã vé hoặc biển số')).toBeNull();
    open();
    submitQuery('res-100');
    expect(lookup).toHaveBeenCalledWith('lot-1', { code: 'RES-100' });
    expect(await screen.findByText(/RES-100 · 51H-123.45 · Ô A-01/)).toBeDefined();
    expect(screen.getByText(/Chưa thanh toán/)).toBeDefined();
  });

  it('looks up by plate and shows empty and error states', async () => {
    const lookup = vi.spyOn(bookingService, 'lookupReservations').mockResolvedValueOnce([]);
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    open();
    fireEvent.change(screen.getByLabelText('Mã vé hoặc biển số'), { target: { value: '51H-123.45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));
    expect(lookup).toHaveBeenCalledWith('lot-1', { plate: '51H-123.45' });
    expect(await screen.findByText(/Không tìm thấy vé nào/)).toBeDefined();

    lookup.mockRejectedValueOnce(new Error('Bạn không trực tại bãi này'));
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Bạn không trực tại bãi này');
  });

  it('collects cash for a pending booking via the dialog, then refreshes', async () => {
    const lookup = vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([pending]);
    const cash = vi.spyOn(paymentService, 'recordCashPayment').mockResolvedValue({ success: true, message: '', data: {} as never });
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    open();
    submitQuery('RES-100');
    fireEvent.click(await screen.findByRole('button', { name: /Thu tiền mặt/ }));
    expect(screen.getByRole('dialog', { name: 'Xác nhận thu tiền mặt' })).toBeDefined();
    const amount = screen.getByLabelText('Số tiền (đ)') as HTMLInputElement;
    expect(amount.readOnly).toBe(true);
    expect(amount.value).toBe((30000).toLocaleString('vi-VN'));
    screen.getByRole('button', { name: 'Xác nhận đã thu' }).focus();
    expect(document.activeElement?.tagName).toBe('BUTTON');
    fireEvent.click(document.activeElement as HTMLElement);
    await waitFor(() =>
      expect(cash).toHaveBeenCalledWith({ orderReferenceId: 'r1', paymentType: 'BookingDeposit', amount: 30000, lotId: 'lot-1' })
    );
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the API message in the dialog when cash payment fails and closes on Escape', async () => {
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([pending]);
    vi.spyOn(paymentService, 'recordCashPayment').mockRejectedValue(new Error('Đặt chỗ đã hết hạn'));
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    open();
    submitQuery('RES-100');
    fireEvent.click(await screen.findByRole('button', { name: /Thu tiền mặt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    expect(await screen.findByText('Đặt chỗ đã hết hạn')).toBeDefined();
    // The Escape listener is re-attached in an effect once the request is no longer busy; under a loaded full run that
    // effect can run after the error is shown, so keep pressing Escape until the dialog closes.
    await waitFor(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Thu tiền mặt/ }));
  });

  it('offers check-in prefill for a paid booking', async () => {
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([confirmed]);
    const use = vi.fn();
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={use} />);
    open();
    submitQuery('RES-200');
    fireEvent.click(await screen.findByRole('button', { name: 'Dùng cho check-in' }));
    expect(use).toHaveBeenCalledWith(confirmed);
  });

  it('checks the early entry boundary and invalid dates', () => {
    const now = Date.parse('2026-11-23T10:00:00Z');
    expect(isTooEarlyForCheckIn('2026-11-23T10:16:00Z', now)).toBe(true);
    expect(isTooEarlyForCheckIn('2026-11-23T10:15:00Z', now)).toBe(false);
    expect(isTooEarlyForCheckIn('2026-11-23T10:05:00Z', now)).toBe(false);
    expect(isTooEarlyForCheckIn(undefined, now)).toBe(false);
    expect(isTooEarlyForCheckIn('invalid', now)).toBe(false);
  });

  it('allows selecting paid bookings too early with an early-entry tooltip so check-in lane can warn and confirm', async () => {
    const use = vi.fn();
    const earlyBooking = { ...confirmed, startTimeIso: new Date(Date.now() + 16 * 60_000).toISOString() };
    const windowBooking = { ...confirmed, id: 'r3', startTimeIso: new Date(Date.now() + 5 * 60_000).toISOString() };
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([earlyBooking, windowBooking]);
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={use} />);
    open();
    submitQuery('RES-200');
    const buttons = await screen.findAllByRole('button', { name: 'Dùng cho check-in' });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toBeEnabled();
    expect(buttons[0].getAttribute('title')).toBe(`Xe chỉ được vào sớm tối đa 15 phút trước ${confirmed.startTime} ${confirmed.startDate}`);
    fireEvent.click(buttons[0]);
    expect(use).toHaveBeenCalledWith(earlyBooking);
    expect(buttons[1]).toBeEnabled();
  });

  it('disables search without a lot', async () => {
    render(<ReservationLookupPanel onUseForCheckIn={vi.fn()} />);
    open();
    fireEvent.change(screen.getByLabelText('Mã vé hoặc biển số'), { target: { value: 'RES-1' } });
    expect((screen.getByRole('button', { name: 'Tra cứu' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('recognizes SUB- and BK- QR codes as code lookups and blocks cancelled, expired, and wrong-lot bookings', async () => {
    const lookup = vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([
      { ...confirmed, id: 'sub-1', bookingCode: 'SUB-888', bookingType: 'monthly', status: 'confirmed', paymentStatus: 'paid', lotId: 'lot-1' },
      { ...confirmed, id: 'c1', bookingCode: 'RES-CANCELED', status: 'canceled', paymentStatus: 'paid', lotId: 'lot-1' },
      { ...confirmed, id: 'e1', bookingCode: 'BK-EXPIRED', status: 'expired', endDate: '2020-01-01', endTime: '00:00', paymentStatus: 'paid', lotId: 'lot-1' },
      { ...confirmed, id: 'w1', bookingCode: 'RES-OTHERLOT', status: 'confirmed', paymentStatus: 'paid', lotId: 'lot-other' },
    ]);
    const use = vi.fn();
    render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={use} />);
    open();

    submitQuery('sub-888');
    expect(lookup).toHaveBeenCalledWith('lot-1', { code: 'SUB-888' });
    await screen.findByText(/SUB-888/);

    submitQuery('bk-expired');
    expect(lookup).toHaveBeenCalledWith('lot-1', { code: 'BK-EXPIRED' });

    const prefillButtons = screen.getAllByRole('button', { name: 'Dùng cho check-in' });
    expect(prefillButtons).toHaveLength(1);
    expect(screen.getByText('Vé đã bị hủy')).toBeDefined();
    expect(screen.getByText('Vé đã hết hạn')).toBeDefined();
    expect(screen.getByText('Vé thuộc bãi khác')).toBeDefined();
  });

  it('discards stale lookup results when switching lots while a request is in flight', async () => {
    let resolveFirst!: (rows: BookingReservation[]) => void;
    const firstPromise = new Promise<BookingReservation[]>((res) => {
      resolveFirst = res;
    });
    vi.spyOn(bookingService, 'lookupReservations').mockReturnValueOnce(firstPromise);

    const { rerender } = render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    open();
    submitQuery('RES-200');

    rerender(<ReservationLookupPanel lotId="lot-2" onUseForCheckIn={vi.fn()} />);
    resolveFirst([confirmed]);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Dùng cho check-in' })).toBeNull());
    expect(screen.queryByText(/RES-200/)).toBeNull();
  });

  it('shows completed rejection badge, fallback error message, and discards stale rejections on lot switch', async () => {
    const lookup = vi.spyOn(bookingService, 'lookupReservations');
    lookup.mockResolvedValueOnce([
      { ...confirmed, id: 'comp-1', bookingCode: 'RES-DONE', status: 'completed' as never, paymentStatus: 'paid', lotId: 'lot-1' },
    ]);

    const { rerender } = render(<ReservationLookupPanel lotId="lot-1" onUseForCheckIn={vi.fn()} />);
    open();

    // Blank query submit -> ignored
    submitQuery('   ');
    expect(lookup).not.toHaveBeenCalled();

    submitQuery('RES-DONE');
    expect(await screen.findByText('Vé đã hoàn tất')).toBeInTheDocument();

    // Error without message -> fallback
    lookup.mockRejectedValueOnce({});
    submitQuery('RES-ERR');
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tra cứu vé.');

    // Stale rejection after switching lot
    let rejectStale!: (err: Error) => void;
    lookup.mockReturnValueOnce(
      new Promise((_, rej) => {
        rejectStale = rej;
      })
    );
    submitQuery('RES-STALE');
    rerender(<ReservationLookupPanel lotId="lot-2" onUseForCheckIn={vi.fn()} />);
    rejectStale(new Error('Stale fail'));

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
