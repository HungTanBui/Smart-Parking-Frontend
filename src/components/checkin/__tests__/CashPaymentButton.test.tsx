import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { CashPaymentButton } from '../CashPaymentButton';
import { paymentService } from '@/services/api/payment.service';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('CashPaymentButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('disables the trigger button when lotId is missing and guards confirm if lotId becomes undefined', () => {
    const spy = vi.spyOn(paymentService, 'recordCashPayment');
    const { rerender } = render(
      <CashPaymentButton
        orderReferenceId="ord-1"
        paymentType="BookingDeposit"
        amount={25000}
        description="vé RES-1"
        onPaid={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Thu tiền mặt/i })).toBeDisabled();

    rerender(
      <CashPaymentButton
        orderReferenceId="ord-1"
        paymentType="BookingDeposit"
        amount={25000}
        lotId="lot-1"
        description="vé RES-1"
        onPaid={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Thu tiền mặt/i }));
    rerender(
      <CashPaymentButton
        orderReferenceId="ord-1"
        paymentType="BookingDeposit"
        amount={25000}
        description="vé RES-1"
        onPaid={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('opens confirm dialog, ignores close/Escape while busy, and closes cleanly via Cancel or Escape when idle', async () => {
    let resolvePayment!: (val: never) => void;
    vi.spyOn(paymentService, 'recordCashPayment').mockReturnValueOnce(
      new Promise((res) => {
        resolvePayment = res;
      })
    );

    const onPaid = vi.fn();
    render(
      <CashPaymentButton
        orderReferenceId="ord-1"
        paymentType="BookingDeposit"
        amount={25000}
        lotId="lot-1"
        description="vé RES-1"
        onPaid={onPaid}
      />
    );

    const trigger = screen.getByRole('button', { name: /Thu tiền mặt/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Xác nhận thu tiền mặt' })).toBeInTheDocument();

    // Non-Escape key does not close
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Close via Cancel button when idle
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Re-open and start confirming (busy = true)
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));

    // Escape while busy does nothing
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolvePayment({
      success: true,
      message: 'OK',
      data: { transactionId: 'tx-1', status: 'Completed' },
    } as never);

    await waitFor(() => {
      expect(onPaid).toHaveBeenCalledWith({ transactionId: 'tx-1', status: 'Completed' });
      expect(toast.success).toHaveBeenCalledWith('Đã thu 25.000 đ tiền mặt cho vé RES-1');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('displays fallback error messages when response data is missing or error has no message', async () => {
    const spy = vi
      .spyOn(paymentService, 'recordCashPayment')
      .mockResolvedValueOnce({ success: false, message: '', data: undefined as never })
      .mockRejectedValueOnce({});

    render(
      <CashPaymentButton
        orderReferenceId="ord-2"
        paymentType="ParkingFee"
        amount={40000}
        lotId="lot-1"
        description="lượt xe 51G-111.22"
        onPaid={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Thu tiền mặt/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));

    expect(await screen.findByText('Không thể ghi nhận thanh toán tiền mặt.')).toBeInTheDocument();

    // Second attempt: rejected object without message
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã thu' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Không thể ghi nhận thanh toán tiền mặt.')).toBeInTheDocument();

    // Escape closes once idle
    await waitFor(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
