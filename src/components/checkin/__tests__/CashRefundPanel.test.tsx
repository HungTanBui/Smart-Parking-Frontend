import { ApiError } from '@/services/api/apiClient';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { toast } from 'sonner';
import { CashRefundPanel } from '../CashRefundPanel';
import { paymentService } from '@/services/api/payment.service';
import { paymentApiClient } from '@/services/api/apiClient';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const refund = { id: 'cr1', transactionReference: 'T1', reservationId: 'RES-100', amount: 30000, createdAt: '2026-11-17T03:00:00Z' };

const openPanel = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Hoàn tiền mặt chờ trả/ }));
  await screen.findByText(/RES-100/);
};

describe('paymentService cash refunds', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('lists pending refunds by lot and posts paid-out with the optional note', async () => {
    const get = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, message: '', data: [] });
    const post = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, message: '' });
    await paymentService.getPendingCashRefunds('lot-1');
    expect(get).toHaveBeenCalledWith('/payments/cash-refunds?lotId=lot-1');
    await paymentService.markCashRefundPaidOut('cr1', 'ok');
    expect(post).toHaveBeenCalledWith('/payments/cash-refunds/cr1/paid-out', { note: 'ok' });
    await paymentService.markCashRefundPaidOut('cr1');
    expect(post).toHaveBeenLastCalledWith('/payments/cash-refunds/cr1/paid-out', {});
  });
});

describe('CashRefundPanel', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('lists pending refunds and removes one after "Đã trả tiền" is confirmed with a note', async () => {
    const list = vi.spyOn(paymentService, 'getPendingCashRefunds').mockResolvedValue({ success: true, message: '', data: [refund] });
    const paid = vi
      .spyOn(paymentService, 'markCashRefundPaidOut')
      .mockResolvedValue({ success: true, message: '', data: { id: 'cr1', amount: 30000, status: 'Completed', paidOutAt: 'x' } });
    render(<CashRefundPanel lotId="lot-1" />);
    await openPanel();
    expect(list).toHaveBeenCalledWith('lot-1');

    fireEvent.click(screen.getByRole('button', { name: 'Đã trả tiền' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú/), { target: { value: ' đã đưa khách ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã trả' }));

    await waitFor(() => expect(paid).toHaveBeenCalledWith('cr1', 'đã đưa khách'));
    await waitFor(() => expect(screen.queryByText(/RES-100/)).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalled();
  });

  it('shows the API error (409) and keeps the item', async () => {
    vi.spyOn(paymentService, 'getPendingCashRefunds').mockResolvedValue({ success: true, message: '', data: [refund] });
    vi.spyOn(paymentService, 'markCashRefundPaidOut').mockRejectedValue(new Error('CASH_REFUND_ALREADY_PAID'));
    render(<CashRefundPanel lotId="lot-1" />);
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Đã trả tiền' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã trả' }));
    expect(await screen.findByText('CASH_REFUND_ALREADY_PAID')).toBeInTheDocument();
    expect(screen.getAllByText(/RES-100/).length).toBeGreaterThan(0);
  });

  it('drops the row when another staff already paid it out (ApiError.code, 409)', async () => {
    vi.spyOn(paymentService, 'getPendingCashRefunds').mockResolvedValue({ success: true, message: '', data: [refund] });
    vi.spyOn(paymentService, 'markCashRefundPaidOut').mockRejectedValue(
      new ApiError('Khoản hoàn này đã được chi.', 409, undefined, 'CASH_REFUND_ALREADY_PAID'));
    render(<CashRefundPanel lotId="lot-1" />);
    await openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Đã trả tiền' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã trả' }));
    expect(await screen.findByText('Khoản hoàn này đã được chi.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đã trả tiền' })).toBeNull();
  });

  it('is keyboard operable: dialog takes focus, Esc closes without paying', async () => {
    vi.spyOn(paymentService, 'getPendingCashRefunds').mockResolvedValue({ success: true, message: '', data: [refund] });
    const paid = vi.spyOn(paymentService, 'markCashRefundPaidOut');
    render(<CashRefundPanel lotId="lot-1" />);
    await openPanel();
    const trigger = screen.getByRole('button', { name: 'Đã trả tiền' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(paid).not.toHaveBeenCalled();
  });

  it('handles missing lotId, empty list, load errors, unsuccessful response, and CASH_REFUND_NOT_FOUND', async () => {
    const { rerender } = render(<CashRefundPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tiền mặt chờ trả/ }));
    expect(screen.getByText('Chưa chọn bãi.')).toBeInTheDocument();

    // Switch to a lot whose load fails with empty error message -> fallback loadError
    const getSpy = vi
      .spyOn(paymentService, 'getPendingCashRefunds')
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce({ success: true, message: '', data: undefined as never })
      .mockResolvedValueOnce({ success: true, message: '', data: [refund] });

    rerender(<CashRefundPanel lotId="lot-err" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách hoàn tiền mặt.');

    // Switch lot -> empty list (data: undefined -> [])
    rerender(<CashRefundPanel lotId="lot-empty" />);
    expect(await screen.findByText('Không có khoản hoàn tiền mặt nào đang chờ.')).toBeInTheDocument();

    // Switch lot -> has 1 item; test res.success = false without message, then CASH_REFUND_NOT_FOUND
    rerender(<CashRefundPanel lotId="lot-2" />);
    await screen.findByText(/RES-100/);
    expect(getSpy).toHaveBeenCalledTimes(3);

    const paidSpy = vi
      .spyOn(paymentService, 'markCashRefundPaidOut')
      .mockResolvedValueOnce({ success: false, message: '' } as never)
      .mockRejectedValueOnce(new ApiError('', 404, undefined, 'CASH_REFUND_NOT_FOUND'));

    fireEvent.click(screen.getByRole('button', { name: 'Đã trả tiền' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã trả' }));
    expect(await screen.findByText('Không thể xác nhận đã trả tiền.')).toBeInTheDocument();

    // Second attempt: 404 CASH_REFUND_NOT_FOUND removes item and shows fallback error
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã trả' }));
    await waitFor(() => expect(paidSpy).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Đã trả tiền' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
