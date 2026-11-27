import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import BookingHistoryView from '../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  Toaster: () => null,
}));

const p = (n: number) => String(n).padStart(2, '0');
const at = (offsetMs: number, durationHours = 3) => {
  const d = new Date(Date.now() + offsetMs);
  const e = new Date(d.getTime() + durationHours * 3600_000);
  return {
    startDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    startTime: `${p(d.getHours())}:${p(d.getMinutes())}`,
    endDate: `${e.getFullYear()}-${p(e.getMonth() + 1)}-${p(e.getDate())}`,
    endTime: `${p(e.getHours())}:${p(e.getMinutes())}`,
    startTimeIso: d.toISOString(),
    endTimeIso: e.toISOString(),
  };
};

const mk = (over: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'b1',
  bookingCode: 'RES-101',
  lotId: 'lot-1',
  lotName: 'Bãi Trung Tâm',
  floorName: 'Tầng 2',
  slotCode: 'B-02',
  licensePlate: '51H-123.45',
  totalFee: 60_000,
  durationHours: 3,
  status: 'confirmed',
  paymentStatus: 'paid',
  ...at(5 * 3600_000),
  ...over,
});

describe('BookingHistoryView extended flows and edge cases', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
  });

  it('renders empty state with onNewBookingClick, handles API load failure, debounced search, and manual reload', async () => {
    const onNewBookingClick = vi.fn();
    vi.spyOn(bookingService, 'getMyBookingSummary').mockRejectedValue(new Error('summary err'));
    const listSpy = vi
      .spyOn(bookingService, 'getMyBookings')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      } as never);
    vi.spyOn(vehicleService, 'getMyVehicles').mockRejectedValue(new Error('veh err'));

    render(
      <MemoryRouter>
        <BookingHistoryView onContinuePayment={vi.fn()} onNewBookingClick={onNewBookingClick} />
      </MemoryRouter>
    );

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không thể tải lịch sử đặt chỗ.'));

    // Empty default message + Đặt chỗ ngay button
    expect(screen.getByText('Bạn chưa có yêu cầu đặt chỗ đỗ xe nào trên hệ thống.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đặt chỗ ngay' }));
    expect(onNewBookingClick).toHaveBeenCalledTimes(1);

    // Manual reload button
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại lịch sử đặt chỗ' }));
    await waitFor(() => expect(listSpy).toHaveBeenCalledTimes(2));

    // Debounced search triggers reload after 300ms and shows filtered empty message
    fireEvent.change(screen.getByPlaceholderText(/Tìm theo mã đặt chỗ/i), {
      target: { value: 'RES-NOT-FOUND' },
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 350));
    });
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'RES-NOT-FOUND', page: 1 })
      )
    );
    expect(screen.getByText('Không tìm thấy kết quả phù hợp với bộ lọc hiện tại.')).toBeInTheDocument();
  });

  it('handles unpaid cancellation dialog (close, error, pending store clear, Wallet & CashCounter refunds)', async () => {
    const clearPending = vi.fn();
    vi.spyOn(usePendingBookingStore, 'getState').mockReturnValue({
      ...usePendingBookingStore.getState(),
      pendingBooking: { id: 'unpaid-1' } as any,
      clearPendingBooking: clearPending,
    });
    vi.spyOn(useWalletStore, 'getState').mockReturnValue({
      ...useWalletStore.getState(),
      fetchWallet: vi.fn().mockResolvedValue(undefined),
      fetchTransactions: vi.fn().mockResolvedValue(undefined),
    });

    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue(null);
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [
        mk({
          id: 'unpaid-1',
          bookingCode: 'RES-UNPAID-1',
          status: 'pending_payment',
          paymentStatus: 'unpaid',
          paymentExpiresAt: undefined,
          remainingSeconds: 120,
        }),
        mk({
          id: 'unpaid-2',
          bookingCode: 'RES-UNPAID-2',
          status: 'pending_payment',
          paymentStatus: 'unpaid',
          paymentExpiresAt: undefined,
          remainingSeconds: 0,
        }),
      ],
      totalCount: 2,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    } as never);
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({ status: 200, success: true, vehicles: [] });

    const cancelSpy = vi
      .spyOn(bookingService, 'cancelBooking')
      .mockRejectedValueOnce(new Error('Không thể huỷ lúc này'))
      .mockResolvedValueOnce(
        mk({ id: 'unpaid-1', refundAmount: 20_000, refundChannel: 'CashCounter' })
      )
      .mockResolvedValueOnce(
        mk({ id: 'unpaid-2', refundAmount: 15_000, refundChannel: 'Wallet' })
      )
      .mockResolvedValueOnce(
        mk({ id: 'unpaid-2', refundAmount: 0 })
      );

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    // remainingSeconds > 0 renders countdown; remainingSeconds = 0 renders fallback text
    expect(await screen.findByText(/Còn 02:00/)).toBeInTheDocument();
    expect(screen.getByText('Cần thanh toán để giữ chỗ')).toBeInTheDocument();

    // Open unpaid cancel dialog and close it first
    fireEvent.click(screen.getByRole('button', { name: 'Hủy đặt chỗ RES-UNPAID-1' }));
    expect(screen.getByRole('dialog', { name: /Huỷ đặt chỗ RES-UNPAID-1/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Re-open -> first confirm fails with error
    fireEvent.click(screen.getByRole('button', { name: 'Hủy đặt chỗ RES-UNPAID-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ đặt chỗ' }));
    expect(await screen.findByText('Không thể huỷ lúc này')).toBeInTheDocument();

    // Retry -> succeeds with CashCounter refund and clears matching pendingBooking
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ đặt chỗ' }));
    await waitFor(() => expect(clearPending).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('hoàn tiền mặt 20.000 đ tại quầy'));

    // Cancel second unpaid item -> Wallet refund
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ RES-UNPAID-2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ đặt chỗ' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('15.000 đ đã được hoàn vào ví SPACEIN'))
    );

    // Cancel unpaid item with 0 refundAmount
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ RES-UNPAID-2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ đặt chỗ' }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledTimes(4));
    expect(toast.success).toHaveBeenCalledWith('Đã hủy đặt chỗ RES-UNPAID-2');
  });

  it('covers WalletAndCash paid cancellation, notice dismissal, sorting modes, vehicle enrichment, copy fallbacks, and pagination controls', async () => {
    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue(null);
    const listSpy = vi.spyOn(bookingService, 'getMyBookings').mockImplementation(async (params: any) => ({
      items: [
        mk({
          id: 'item-1',
          bookingCode: 'RES-SORT-1',
          licensePlate: '51A-777.77',
          vehicleModel: '',
          bookingType: 'monthly',
          totalFee: 1_200_000,
          createdAt: '2026-11-25T10:00:00Z',
          ...at(6 * 3600_000, 48), // multi-day
        }),
        mk({
          id: 'item-2',
          bookingCode: 'RES-SORT-2',
          licensePlate: '51B-888.88',
          vehicleModel: '',
          totalFee: 80_000,
          createdAt: undefined,
          ...at(2 * 3600_000, 2),
        }),
        mk({
          id: 'item-3',
          bookingCode: 'RES-EXPIRED-UNPAID',
          status: 'expired',
          paymentStatus: 'refunded',
          ...at(-10 * 3600_000, 2),
        }),
      ],
      totalCount: 120,
      page: params?.page ?? 1,
      pageSize: 10,
      totalPages: 12,
    }) as never);

    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [
        {
          id: 'vh-1',
          licensePlate: '51A-777.77',
          brand: 'Toyota',
          model: 'Cross',
          type: 'hybrid',
        } as any,
        {
          id: 'vh-2',
          licensePlate: '51B-888.88',
          brand: '',
          model: '',
          nickname: 'Xe Gia Đình',
          type: 'gas/oil',
        } as any,
      ],
    });

    vi.spyOn(bookingService, 'cancelBooking').mockResolvedValue(
      mk({
        id: 'item-1',
        bookingCode: 'RES-SORT-1',
        cancellationRefundPercent: 100,
        refundAmount: 1_200_000,
        refundChannel: 'WalletAndCash',
      })
    );

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    expect(await screen.findByText('RES-SORT-1')).toBeInTheDocument();
    // Enriched Hybrid vehicle + nickname fallback + monthly badge
    expect(screen.getByText('Hybrid')).toBeInTheDocument();
    expect(screen.getByText('Toyota Cross')).toBeInTheDocument();
    expect(screen.getByText('Xe Gia Đình')).toBeInTheDocument();
    expect(screen.getByText('Vé tháng')).toBeInTheDocument();
    expect(screen.getByText('Đã hoàn tiền')).toBeInTheDocument();

    // Fallback rebook toast when onRebook prop is omitted
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại RES-EXPIRED-UNPAID' }));
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Đã chuẩn bị thông tin đặt lại'));

    // Copy booking code: success then clipboard failure fallback
    Object.assign(navigator, {
      clipboard: {
        writeText: vi
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error('denied')),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã RES-SORT-1' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã sao chép mã RES-SORT-1'));

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã RES-SORT-2' }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Mã đặt chỗ: RES-SORT-2'));

    // Sorting modes: oldest, start_asc, start_desc
    const sortSelect = screen.getByRole('combobox', { name: 'Sắp xếp lịch sử đặt chỗ' });
    fireEvent.change(sortSelect, { target: { value: 'oldest' } });
    fireEvent.change(sortSelect, { target: { value: 'start_asc' } });
    fireEvent.change(sortSelect, { target: { value: 'start_desc' } });

    // Paid cancel dialog: WalletAndCash channel + dismiss cancelNotice banner
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ vé RES-SORT-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/vào ví và quầy thu ngân/);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Pagination controls across middle & end pages (both leading and trailing ellipsis)
    const nav = screen.getByRole('navigation', { name: 'Phân trang lịch sử' });
    fireEvent.click(within(nav).getByTitle('Trang sau'));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    fireEvent.click(within(nav).getByRole('button', { name: '4' }));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 4 })));

    fireEvent.click(within(nav).getByRole('button', { name: '5' }));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 5 })));
    // On page 5 of 12, both leading and trailing ellipses render
    expect(within(nav).getAllByText('…')).toHaveLength(2);

    fireEvent.click(within(nav).getByTitle('Trang cuối'));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 12 })));

    fireEvent.click(within(nav).getByTitle('Trang trước'));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 11 })));

    fireEvent.click(within(nav).getByTitle('Trang đầu'));
    await waitFor(() => expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 })));
  });

  it('opens QR, Invoice, Print, VAT Invoice modal (by id & by bookingCode), and triggers QR/Invoice from BookingDetailModal', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    // Confirmed booking within 10 mins of start (not cancellable -> renders Mã QR button!) with multi-day dates
    const soonMultiDay = mk({
      id: 'qr-inv-1',
      bookingCode: 'RES-QR-INV',
      ...at(10 * 60_000, 30),
    });

    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue(null);
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [soonMultiDay],
      totalCount: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    } as never);
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue(soonMultiDay);
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({ status: 200, success: true, vehicles: [] });
    vi.spyOn(paymentService, 'getVatInvoice').mockResolvedValue({ success: false } as any);

    const getPayRef = vi
      .spyOn(paymentService, 'getPaymentByReference')
      .mockResolvedValueOnce({ success: true, data: { id: 'pay-by-id' } } as any)
      .mockResolvedValueOnce(null as any)
      .mockResolvedValueOnce({ success: true, data: { id: 'pay-by-code' } } as any);

    render(<BookingHistoryView onContinuePayment={vi.fn()} />);

    // Confirmed non-cancellable booking shows Mã QR button -> open QR modal, copy code, close via backdrop
    const qrBtn = await screen.findByRole('button', { name: 'Xem mã QR RES-QR-INV' });
    fireEvent.click(qrBtn);
    const qrDialog = screen.getByRole('dialog', { name: 'Vé QR check-in RES-QR-INV' });
    fireEvent.click(within(qrDialog).getByTitle('Sao chép mã vé'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('RES-QR-INV'));
    fireEvent.click(qrDialog.parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Vé QR check-in RES-QR-INV' })).not.toBeInTheDocument();

    // Open BookingDetailModal -> trigger onShowQr -> opens QR modal -> close
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết RES-QR-INV' }));
    const detailDialog = await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-QR-INV' });
    fireEvent.click(within(detailDialog).getByRole('button', { name: /Xem mã QR/i }));
    expect(await screen.findByRole('dialog', { name: 'Vé QR check-in RES-QR-INV' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));

    // Open BookingDetailModal -> trigger onShowInvoice -> opens Invoice modal -> Print & VAT Invoice
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết RES-QR-INV' }));
    const detailDialog2 = await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-QR-INV' });
    fireEvent.click(within(detailDialog2).getByRole('button', { name: /^Hoá đơn$/i }));

    const invDialog = await screen.findByRole('dialog', { name: 'Hoá đơn đặt chỗ RES-QR-INV' });
    fireEvent.click(within(invDialog).getByRole('button', { name: /In biên lai/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // 1st VAT lookup succeeds by reservation id -> opens VatInvoiceModal -> close VatInvoiceModal
    fireEvent.click(within(invDialog).getByRole('button', { name: 'Hoá đơn VAT' }));
    expect(await screen.findByText('Yêu cầu xuất hóa đơn điện tử VAT')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy bỏ' }));
    await waitFor(() =>
      expect(screen.queryByText('Yêu cầu xuất hóa đơn điện tử VAT')).not.toBeInTheDocument()
    );

    // 2nd VAT lookup misses by id, succeeds by bookingCode
    fireEvent.click(within(invDialog).getByRole('button', { name: 'Hoá đơn VAT' }));
    expect(await screen.findByText('Yêu cầu xuất hóa đơn điện tử VAT')).toBeInTheDocument();
    expect(getPayRef).toHaveBeenCalledWith('RES-QR-INV');
  });
});
