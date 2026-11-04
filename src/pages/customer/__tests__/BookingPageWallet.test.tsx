import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { BookingPage } from '../BookingPage';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

vi.mock('@/components/lot-detail/LotDetailHeader', () => ({
  default: () => <div data-testid="mock-header">LotDetailHeader</div>,
}));

vi.mock('@/components/payment/VnpayCheckoutButton', () => ({
  VnpayCheckoutButton: ({ buttonText }: any) => (
    <button data-testid="mock-vnpay-button">{buttonText}</button>
  ),
}));

describe('BookingPage Wallet Payment Option', () => {
  beforeEach(async () => {
    await walletService.resetMock();
    await useWalletStore.getState().fetchWallet();
  });

  const renderBooking = () => {
    return render(
      <MemoryRouter initialEntries={['/booking?spotId=1-A01&lotName=Bãi xe nhiều tầng A']}>
        <BookingPage />
      </MemoryRouter>
    );
  };

  it('defaults to SPACEIN PAY as recommended payment method', async () => {
    renderBooking();

    expect(screen.getByText('SPACEIN PAY')).toBeInTheDocument();
    expect(screen.getByText(/Khuyên dùng • 1 Chạm/)).toBeInTheDocument();
    expect(screen.getByText(/Số dư ví:/)).toBeInTheDocument();
  });

  it('shows 1-click pay button when balance is sufficient (250k >= 50k)', async () => {
    renderBooking();

    const payButton = screen.getByRole('button', {
      name: /Thanh toán 50\.000 đ bằng Ví SPACEIN/,
    });
    expect(payButton).toBeInTheDocument();
  });

  it('switches to VNPay when VNPay option is selected', async () => {
    renderBooking();

    const vnpayOption = screen.getByText('Cổng thanh toán VNPay');
    fireEvent.click(vnpayOption);

    expect(screen.getByTestId('mock-vnpay-button')).toBeInTheDocument();
  });

  it('shows topup prompt when wallet balance is insufficient', async () => {
    // Manually set balance to 10k (< 50k)
    await act(async () => {
      // simulate deduction
      await walletService.pay({
        amount: 245000,
        orderReferenceId: 'ORD-DRAIN',
        description: 'Rút cạn số dư để test',
        idempotencyKey: 'drain-01',
      });
      await useWalletStore.getState().fetchWallet();
    });

    renderBooking();

    expect(await screen.findByText(/Thiếu/)).toBeInTheDocument();
    const topupButtons = screen.getAllByRole('button', { name: /Nạp thêm/ });
    expect(topupButtons.length).toBeGreaterThan(0);
  });
});
