import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import BookingHistoryView from '../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const p = (n: number) => String(n).padStart(2, '0');
const at = (offsetMs: number) => {
  const d = new Date(Date.now() + offsetMs);
  const e = new Date(d.getTime() + 3 * 3600_000);
  return {
    startDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    startTime: `${p(d.getHours())}:${p(d.getMinutes())}`,
    endDate: `${e.getFullYear()}-${p(e.getMonth() + 1)}-${p(e.getDate())}`,
    endTime: `${p(e.getHours())}:${p(e.getMinutes())}`,
  };
};

const mk = (over: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'b1', bookingCode: 'RES-1', lotId: 'l', lotName: 'Bãi A', slotCode: 'A-01', licensePlate: '51H-1',
  totalFee: 50000, status: 'confirmed', paymentStatus: 'paid', ...at(5 * 3600_000), ...over,
});

const load = (items: BookingReservation[], totalCount = items.length, page = 1, totalPages = 1) => {
  vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue(null);
  return vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
    items,
    totalCount,
    page,
    pageSize: 10,
    totalPages,
  } as never);
};

describe('BookingHistoryView paid-booking cancellation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
  });

  it('cancels a booking more than 1h ahead with a 100% wallet refund toast without duplicating an inline banner', async () => {
    const list = load([mk()]);
    const cancel = vi.spyOn(bookingService, 'cancelBooking').mockResolvedValue(mk());
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    const dialog = screen.getByRole('dialog', { name: /Huỷ vé RES-1/ });
    expect(dialog.textContent).toMatch(/hoàn 100% vào ví SPACEIN/);
    expect(dialog.textContent).not.toMatch(/tại quầy/i);
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận huỷ vé' });
    expect(confirmBtn.className).toContain('bg-rose-600');
    expect(confirmBtn.className).toContain('text-white');
    confirmBtn.focus();
    expect(document.activeElement?.tagName).toBe('BUTTON');
    fireEvent.click(document.activeElement as HTMLElement);
    await waitFor(() => expect(cancel).toHaveBeenCalledWith('b1'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/hoàn vào ví SPACEIN/)));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(1));
  });

  it('warns about 0% refund within the last hour', async () => {
    load([mk(at(20 * 60_000))]);
    vi.spyOn(bookingService, 'cancelBooking').mockResolvedValue(mk());
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/không được hoàn tiền \(0%\)/);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/không được hoàn tiền/)));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the API error when the window already started', async () => {
    load([mk()]);
    vi.spyOn(bookingService, 'cancelBooking').mockRejectedValue(new Error('Đặt chỗ đã bắt đầu, không thể huỷ'));
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    expect(await screen.findByText('Đặt chỗ đã bắt đầu, không thể huỷ')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('does not offer cancel within 15 minutes of the start (BE refuses it)', async () => {
    load([mk(at(10 * 60_000))]);
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    await screen.findByText('RES-1');
    expect(screen.queryByRole('button', { name: 'Huỷ vé RES-1' })).toBeNull();
  });

  it('does not offer cancel once the booking has started', async () => {
    load([mk(at(-10 * 60_000))]);
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    await screen.findByText('RES-1');
    expect(screen.queryByRole('button', { name: 'Huỷ vé RES-1' })).toBeNull();
  });
});

describe('BookingHistoryView status-based actions and modals', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
  });

  it('shows pay, cancel, and live countdown clock for pending_payment without paid Huỷ vé or demo controls', async () => {
    const onContinuePayment = vi.fn();
    load([
      mk({
        id: 'p1',
        bookingCode: 'RES-PAY',
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      }),
    ]);

    render(<BookingHistoryView onContinuePayment={onContinuePayment} />);
    const payBtn = await screen.findByRole('button', { name: /Tiếp tục thanh toán/i });
    expect(payBtn).toBeDefined();
    expect(screen.getByRole('button', { name: 'Hủy đặt chỗ RES-PAY' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /huỷ vé/i })).toBeNull();
    expect(screen.queryByText(/Demo:/i)).toBeNull();
    expect(screen.getByTestId('payment-countdown').textContent).toMatch(/Còn \d{2}:\d{2}/);

    fireEvent.click(payBtn);
    expect(onContinuePayment).toHaveBeenCalledTimes(1);
  });

  it('shows Invoice and Huỷ vé (without QR) for confirmed booking and opens Invoice dialog', async () => {
    load([mk({ id: 'c1', bookingCode: 'RES-CONF', status: 'confirmed', paymentStatus: 'paid' })]);
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    const invBtn = await screen.findByRole('button', { name: 'Xem hoá đơn RES-CONF' });
    expect(screen.getByRole('button', { name: 'Huỷ vé RES-CONF' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Xem mã QR RES-CONF' })).toBeNull();

    fireEvent.click(invBtn);
    expect(screen.getByRole('dialog', { name: /Hoá đơn đặt chỗ RES-CONF/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows QR and Invoice actions (without Extend or Huỷ vé) for active booking and opens QR dialog', async () => {
    load([mk({ id: 'a1', bookingCode: 'RES-ACT', status: 'active', paymentStatus: 'paid', ...at(-30 * 60_000) })]);

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    const qrBtn = await screen.findByRole('button', { name: 'Xem mã QR RES-ACT' });
    expect(screen.getByRole('button', { name: 'Xem hoá đơn RES-ACT' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Gia hạn/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /huỷ vé/i })).toBeNull();

    fireEvent.click(qrBtn);
    expect(screen.getByRole('dialog', { name: /Vé QR check-in RES-ACT/i })).toBeDefined();
  });

  it('removes Hoàn thành filter and shows Invoice + Rebook for paid expired vs Rebook only for canceled', async () => {
    const onRebook = vi.fn();
    load([
      mk({ id: 'x1', bookingCode: 'RES-CAN', status: 'canceled', paymentStatus: 'unpaid' }),
      mk({ id: 'e1', bookingCode: 'RES-EXP', status: 'expired', paymentStatus: 'paid', ...at(-6 * 3600_000) }),
    ]);

    render(<BookingHistoryView onContinuePayment={vi.fn()} onRebook={onRebook} />);

    const rebookCanBtn = await screen.findByRole('button', { name: 'Đặt lại RES-CAN' });
    expect(screen.queryByRole('button', { name: 'Hoàn thành' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem hoá đơn RES-EXP' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đặt lại RES-EXP' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Xem chi tiết RES-EXP' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Xem chi tiết RES-CAN' })).toBeDefined();
    expect(screen.getByText('Chưa thanh toán')).toBeDefined();

    fireEvent.click(rebookCanBtn);
    expect(onRebook).toHaveBeenCalledWith(expect.objectContaining({ id: 'x1' }));
  });

  it('renders separate EV tags for EV slots vs EV vehicles without mislabeling gas cars on EV slots', async () => {
    load([
      mk({
        id: 'ev1',
        bookingCode: 'RES-EV-SLOT-GAS',
        slotCode: 'EV-01',
        slotType: 'ev',
        licensePlate: '51H-111.11',
        vehicleModel: 'Toyota Camry',
      }),
      mk({
        id: 'ev2',
        bookingCode: 'RES-STD-SLOT-EV',
        slotCode: 'A-02',
        slotType: 'standard',
        licensePlate: '51K-999.99',
      }),
    ]);

    render(
      <BookingHistoryView
        onContinuePayment={vi.fn()}
        vehicles={[
          {
            id: 'v-ev',
            userId: 'u1',
            licensePlate: '51K-999.99',
            type: 'ev',
            brand: 'VinFast',
            model: 'VF 8',
          } as any,
        ]}
      />
    );

    await screen.findByText('RES-EV-SLOT-GAS');
    expect(screen.getAllByText('Ô sạc EV')).toHaveLength(1);
    expect(screen.getAllByText('Xe điện EV')).toHaveLength(1);
    expect(screen.getByText('VinFast VF 8')).toBeDefined();
  });

  it('shows green Đã hủy đơn (đã hoàn tiền) vs green Đã hủy đơn + red (không hoàn tiền) for paid cancellations', async () => {
    const futureStart = at(5 * 3600_000);
    const soonStart = at(30 * 60_000);
    load([
      mk({
        id: 'c-ref',
        bookingCode: 'RES-CANCEL-REF',
        status: 'canceled',
        paymentStatus: 'refunded',
        cancellationRefundPercent: 100,
        confirmedAt: new Date(Date.now() - 3600_000).toISOString(),
        ...futureStart,
      }),
      mk({
        id: 'c-noref',
        bookingCode: 'RES-CANCEL-NOREF',
        status: 'canceled',
        paymentStatus: 'paid',
        cancellationRefundPercent: 0,
        confirmedAt: new Date(Date.now() - 3600_000).toISOString(),
        ...soonStart,
      }),
    ]);

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    const refundedLabel = await screen.findByText('Đã hủy đơn (đã hoàn tiền)');
    expect(refundedLabel.className).toContain('text-emerald-600');

    const partialGreen = screen.getByText('Đã hủy đơn');
    const partialRed = screen.getByText('(không hoàn tiền)');
    expect(partialGreen.className).toContain('text-emerald-600');
    expect(partialRed.className).toContain('text-rose-600');
  });

  it('filters strictly by effective lifecycle status across all 5 status tabs', async () => {
    const mixed = [
      mk({
        id: 'f-pend',
        bookingCode: 'RES-F-PEND',
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        ...at(2 * 3600_000),
      }),
      mk({
        id: 'f-conf',
        bookingCode: 'RES-F-CONF',
        status: 'confirmed',
        paymentStatus: 'paid',
        ...at(3 * 3600_000),
      }),
      mk({
        id: 'f-act',
        bookingCode: 'RES-F-ACT',
        status: 'active',
        paymentStatus: 'paid',
        ...at(-30 * 60_000),
      }),
      mk({
        id: 'f-exp-paid',
        bookingCode: 'RES-F-EXP-PAID',
        status: 'confirmed',
        paymentStatus: 'paid',
        ...at(-8 * 3600_000),
      }),
      mk({
        id: 'f-can',
        bookingCode: 'RES-F-CAN',
        status: 'canceled',
        paymentStatus: 'unpaid',
        ...at(-12 * 3600_000),
      }),
      mk({
        id: 'f-exp-unpaid',
        bookingCode: 'RES-F-EXP-UNPAID',
        status: 'expired',
        paymentStatus: 'unpaid',
        ...at(-14 * 3600_000),
      }),
    ];
    load(mixed);

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    await screen.findByText('RES-F-PEND');

    fireEvent.click(screen.getByRole('button', { name: 'Chờ gửi xe' }));
    await waitFor(() => expect(screen.queryByText('RES-F-EXP-PAID')).toBeNull());
    expect(screen.getByText('RES-F-CONF')).toBeDefined();
    expect(screen.queryByText('RES-F-ACT')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đang hoạt động' }));
    await waitFor(() => expect(screen.queryByText('RES-F-CONF')).toBeNull());
    expect(screen.getByText('RES-F-ACT')).toBeDefined();
    expect(screen.queryByText('RES-F-EXP-PAID')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hết hạn' }));
    await waitFor(() => expect(screen.queryByText('RES-F-ACT')).toBeNull());
    expect(screen.getByText('RES-F-EXP-PAID')).toBeDefined();
    expect(screen.queryByText('RES-F-EXP-UNPAID')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đã hủy' }));
    await waitFor(() => expect(screen.queryByText('RES-F-EXP-PAID')).toBeNull());
    expect(screen.getByText('RES-F-CAN')).toBeDefined();
    expect(screen.getByText('RES-F-EXP-UNPAID')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Chờ thanh toán' }));
    await waitFor(() => expect(screen.queryByText('RES-F-CAN')).toBeNull());
    expect(screen.getByText('RES-F-PEND')).toBeDefined();
  });

  it('uses getMyBookingSummary for KPI totals and reports SPACEIN wallet cancel settlement via Sonner only', async () => {
    const fetchWallet = vi.fn().mockResolvedValue(undefined);
    const fetchTransactions = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(useWalletStore, 'getState').mockReturnValue({
      ...useWalletStore.getState(),
      fetchWallet,
      fetchTransactions,
    });

    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue({
      total: 12,
      pendingPayment: 2,
      confirmed: 3,
      active: 1,
      expired: 4,
      cancelled: 2,
    });
    const listSpy = vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [
        mk({ id: 'w1', bookingCode: 'RES-WALLET', totalFee: 70000 }),
        mk({ id: 'c1', bookingCode: 'RES-CASH', totalFee: 90000 }),
      ],
      totalCount: 2,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    } as never);

    vi.spyOn(bookingService, 'cancelBooking')
      .mockResolvedValueOnce(
        mk({
          id: 'w1',
          bookingCode: 'RES-WALLET',
          status: 'canceled',
          cancellationRefundPercent: 100,
          refundAmount: 70000,
          refundChannel: 'Wallet',
        })
      )
      .mockResolvedValueOnce(
        mk({
          id: 'c1',
          bookingCode: 'RES-CASH',
          status: 'canceled',
          cancellationRefundPercent: 100,
          refundAmount: 90000,
          refundChannel: 'CashCounter',
        })
      );

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    await screen.findByText('RES-WALLET');
    const statusTabs = screen.getByRole('navigation', { name: 'Trạng thái đặt chỗ' });
    expect(screen.queryByText('Thống kê đặt chỗ')).toBeNull();
    expect(within(within(statusTabs).getByRole('button', { name: 'Tất cả' })).getByText('12')).toBeDefined();
    expect(within(within(statusTabs).getByRole('button', { name: 'Chờ thanh toán' })).getByText('2')).toBeDefined();
    expect(within(within(statusTabs).getByRole('button', { name: 'Chờ gửi xe' })).getByText('3')).toBeDefined();
    expect(within(within(statusTabs).getByRole('button', { name: 'Đang hoạt động' })).getByText('1')).toBeDefined();
    expect(within(within(statusTabs).getByRole('button', { name: 'Hết hạn' })).getByText('4')).toBeDefined();
    expect(within(within(statusTabs).getByRole('button', { name: 'Đã hủy' })).getByText('2')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Huỷ vé RES-WALLET' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/70\.000 đ đã được hoàn vào ví SPACEIN/))
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(fetchWallet).toHaveBeenCalledTimes(1);
    expect(fetchTransactions).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Huỷ vé RES-CASH' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/90\.000 đ đã được hoàn vào ví SPACEIN/))
    );
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đang hoạt động' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'active', page: 1, pageSize: 10 }))
    );
  });

  it('looks up payment by reservation id before bookingCode for VAT invoice and renders ellipsis pagination', async () => {
    load(
      Array.from({ length: 10 }, (_, idx) =>
        mk({ id: `guid-${idx + 1}`, bookingCode: `RES-P-${idx + 1}`, totalFee: 30000 })
      ),
      120,
      1,
      12
    );

    const getPayRef = vi
      .spyOn(paymentService, 'getPaymentByReference')
      .mockRejectedValueOnce(new Error('404'));

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    await screen.findByText('RES-P-1');
    expect(screen.getByRole('button', { name: '12' })).toBeDefined();
    expect(screen.getByText('…')).toBeDefined();
    expect(screen.queryByRole('button', { name: '8' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem hoá đơn RES-P-1' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Hoá đơn VAT' }));

    await waitFor(() => expect(getPayRef.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(getPayRef.mock.calls[0][0]).toBe('guid-1');
    expect(getPayRef.mock.calls[1][0]).toBe('RES-P-1');
  });

  it('places search + sort horizontally on top, shows Shopee status tabs without sidebar stats, and resets filters', async () => {
    const listSpy = load([
      mk({ id: 's1', bookingCode: 'RES-MID', totalFee: 50000 }),
      mk({ id: 's2', bookingCode: 'RES-LOW', totalFee: 20000 }),
      mk({ id: 's3', bookingCode: 'RES-HIGH', totalFee: 120000 }),
    ]);

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    const listRegion = await screen.findByRole('region', { name: 'Danh sách lịch sử đặt chỗ' });
    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và sắp xếp đặt chỗ' });
    const statusTabs = screen.getByRole('navigation', { name: 'Trạng thái đặt chỗ' });

    expect(screen.queryByText('Thống kê đặt chỗ')).toBeNull();
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(within(listRegion).getAllByRole('article').map((el) => el.textContent)).toEqual([
      expect.stringContaining('RES-MID'),
      expect.stringContaining('RES-LOW'),
      expect.stringContaining('RES-HIGH'),
    ]);

    const sortSelect = within(toolbar).getByRole('combobox', {
      name: 'Sắp xếp lịch sử đặt chỗ',
    }) as HTMLSelectElement;

    fireEvent.change(sortSelect, { target: { value: 'fee_desc' } });
    expect(within(listRegion).getAllByRole('article').map((el) => el.textContent)).toEqual([
      expect.stringContaining('RES-HIGH'),
      expect.stringContaining('RES-MID'),
      expect.stringContaining('RES-LOW'),
    ]);

    fireEvent.change(sortSelect, { target: { value: 'fee_asc' } });
    expect(within(listRegion).getAllByRole('article').map((el) => el.textContent)).toEqual([
      expect.stringContaining('RES-LOW'),
      expect.stringContaining('RES-MID'),
      expect.stringContaining('RES-HIGH'),
    ]);

    const searchInput = within(toolbar).getByPlaceholderText(
      'Tìm theo mã đặt chỗ, ô đỗ, biển số xe...'
    ) as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'RES-HIGH' } });
    fireEvent.click(within(statusTabs).getByRole('button', { name: 'Chờ gửi xe' }));

    const resetBtn = within(toolbar).getByRole('button', { name: 'Đặt lại bộ lọc' });
    fireEvent.click(resetBtn);

    expect(sortSelect.value).toBe('newest');
    expect(searchInput.value).toBe('');
    expect(
      within(statusTabs).getByRole('button', { name: 'Tất cả' }).getAttribute('aria-pressed')
    ).toBe('true');
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'all', search: '', page: 1 })
      )
    );
  });

  it('renders booking code compactly in bottom footer, vehicle thumbnail image, and 3-column timeline schedule', async () => {
    load([
      mk({
        id: 'card-1',
        bookingCode: 'RES-THM',
        lotName: 'Bãi Trung Tâm',
        licensePlate: '51A-123.45',
        startDate: '2030-05-10',
        startTime: '08:00',
        endDate: '2030-05-10',
        endTime: '11:00',
        durationHours: 3,
      }),
    ]);
    const imageSpy = vi
      .spyOn(vehicleService, 'getVehicleImageBlobUrl')
      .mockResolvedValue('blob:http://localhost/car-1');

    render(
      <BookingHistoryView
        onContinuePayment={vi.fn()}
        vehicles={[
          {
            id: 'veh-1',
            userId: 'u1',
            licensePlate: '51A-123.45',
            brand: 'Mazda',
            model: 'CX-5',
            type: 'gas/oil',
            hasImage: true,
            imageUrl: '/api/vehicles/veh-1/image',
          } as any,
        ]}
      />
    );

    const codeNode = await screen.findByText('RES-THM');
    expect(codeNode.className).toContain('text-[11px]');

    const card = codeNode.closest('article')!;
    expect(within(card).getByText('Nhận chỗ')).toBeDefined();
    expect(within(card).getByText('Rời bãi')).toBeDefined();
    expect(within(card).getByText('Từ 08:00')).toBeDefined();
    expect(within(card).getByText('Trước 11:00')).toBeDefined();
    expect(within(card).getByText('3 giờ')).toBeDefined();

    const thumb = await within(card).findByRole('img', { name: 'Mazda CX-5 (51A-123.45)' });
    expect(imageSpy).toHaveBeenCalledWith('veh-1');
    expect(thumb.getAttribute('src')).toBe('blob:http://localhost/car-1');
  });
});
