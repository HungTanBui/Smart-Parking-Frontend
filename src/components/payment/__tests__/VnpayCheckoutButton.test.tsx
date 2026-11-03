import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { VnpayCheckoutButton } from '../VnpayCheckoutButton';
import { paymentService, PaymentType } from '@/services/api/payment.service';

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      createVnpayPaymentUrl: vi.fn(),
    },
  };
});

describe('VnpayCheckoutButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders button with formatted amount text', () => {
    render(
      <VnpayCheckoutButton
        amount={50000}
        orderReferenceId="session-1"
        orderInfo="Thanh toan phi do xe"
      />
    );

    expect(screen.getByText('Thanh toán 50.000 đ qua VNPay')).toBeInTheDocument();
  });

  it('renders custom buttonText when provided', () => {
    render(
      <VnpayCheckoutButton
        amount={50000}
        orderReferenceId="session-1"
        orderInfo="Thanh toan phi do xe"
        buttonText="Xác nhận & Chuyển sang VNPay"
      />
    );

    expect(screen.getByText('Xác nhận & Chuyển sang VNPay')).toBeInTheDocument();
  });

  it('is disabled when disabled prop is true or amount <= 0', () => {
    const { rerender } = render(
      <VnpayCheckoutButton
        amount={0}
        orderReferenceId="session-1"
        orderInfo="Phi 0d"
      />
    );

    const btn = screen.getByRole('button');
    expect(btn).toBeDisabled();

    rerender(
      <VnpayCheckoutButton
        amount={50000}
        orderReferenceId="session-1"
        orderInfo="Phi"
        disabled={true}
      />
    );
    expect(btn).toBeDisabled();
  });

  it('calls createVnpayPaymentUrl and saves context to sessionStorage on click', async () => {
    vi.mocked(paymentService.createVnpayPaymentUrl).mockResolvedValue({
      success: true,
      message: 'Created',
      data: {
        paymentId: 'p1',
        transactionReference: 'TXN1',
        paymentUrl: 'https://sandbox.vnpayment.vn/test-url',
        amount: 50000,
      },
    });

    render(
      <VnpayCheckoutButton
        amount={50000}
        orderReferenceId="session-999"
        orderInfo="Thanh toan session 999"
        paymentType={PaymentType.SessionFee}
        redirectAfterSuccess="/history"
        sourceTitle="Phiên đỗ #999"
      />
    );

    const btn = screen.getByRole('button');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(paymentService.createVnpayPaymentUrl).toHaveBeenCalledWith({
        amount: 50000,
        orderInfo: 'Thanh toan session 999',
        paymentType: PaymentType.SessionFee,
        orderReferenceId: 'session-999',
      });
    });

    const stored = JSON.parse(sessionStorage.getItem('payment_context') || '{}');
    expect(stored.orderReferenceId).toBe('session-999');
    expect(stored.redirectAfterSuccess).toBe('/history');
    expect(stored.sourceTitle).toBe('Phiên đỗ #999');
  });
});

