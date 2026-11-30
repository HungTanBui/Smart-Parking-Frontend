import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MonthlySubscriptionPayment } from '../MonthlySubscriptionPayment';
import type { WalletInfo } from '@/domain/entities/wallet.entity';

const makeWallet = (overrides: Partial<WalletInfo> = {}): WalletInfo => ({
  id: 'w-1',
  userId: 'u-1',
  balance: 5_000_000,
  withdrawableBalance: 5_000_000,
  points: 100,
  tier: 'Gold',
  cardNumber: '8899 •••• •••• 2026',
  status: 'active',
  hasPin: true,
  hideBalance: false,
  lowBalanceThreshold: 50_000,
  limits: { perTransaction: 1_000_000, perDay: 10_000_000 },
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const summary = {
  orderCode: 'SUB-100',
  lotName: 'Bãi A',
  plateNumber: '51H-123.45',
  startDate: '01/12/2026',
  endDate: '01/01/2027',
  months: 1,
};

describe('MonthlySubscriptionPayment', () => {
  it('focuses heading on mount, submits PayOS and VNPay, and respects submitting lock', () => {
    const onPay = vi.fn();
    const { rerender, container } = render(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        monthlyFee={1_500_000}
        wallet={makeWallet()}
        submitting={false}
        onPay={onPay}
      />
    );

    expect(screen.getByRole('heading', { name: 'Bạn muốn thanh toán thế nào?' })).toHaveFocus();
    expect(screen.getByText('Đơn giá mỗi tháng')).toBeInTheDocument();

    // Clicking PayOS while already on PayOS keeps state intact
    fireEvent.click(screen.getByTestId('payment-option-payos'));
    fireEvent.submit(container.querySelector('form')!);
    expect(onPay).toHaveBeenLastCalledWith('payos', '');

    // Switch to VNPay and submit
    fireEvent.click(screen.getByTestId('payment-option-vnpay'));
    fireEvent.submit(container.querySelector('form')!);
    expect(onPay).toHaveBeenLastCalledWith('vnpay', '');

    // Submitting state disables buttons and prevents method change
    rerender(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        wallet={makeWallet()}
        submitting={true}
        onPay={onPay}
      />
    );
    expect(screen.getByText('Vé tháng')).toBeInTheDocument();
    expect(screen.getByText('Đang xử lý giao dịch…')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Xác nhận thanh toán (di động)' })).toHaveTextContent('Đang xử lý…');
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    fireEvent.submit(container.querySelector('form')!);
    expect(onPay).toHaveBeenCalledTimes(2);
  });

  it('validates wallet availability and submits each complete PIN once, including after rejection', async () => {
    const onPay = vi.fn().mockResolvedValueOnce('Mã PIN không chính xác.').mockResolvedValue(undefined);
    const { rerender, container } = render(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        wallet={null}
        submitting={false}
        onPay={onPay}
      />
    );

    // Select wallet when wallet is null -> disabled
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    expect(screen.getByText('Chưa tải được số dư ví.')).toBeInTheDocument();
    fireEvent.submit(container.querySelector('form')!);
    expect(onPay).not.toHaveBeenCalled();

    // Locked wallet
    rerender(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        wallet={makeWallet({ status: 'locked' })}
        submitting={false}
        onPay={onPay}
      />
    );
    expect(screen.getAllByText('Ví SPACEIN đang bị khóa.').length).toBeGreaterThan(0);

    // Insufficient balance
    rerender(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        wallet={makeWallet({ balance: 500_000 })}
        submitting={false}
        onPay={onPay}
      />
    );
    expect(screen.getByText('Số dư ví chưa đủ cho đơn vé tháng này.')).toBeInTheDocument();

    // Sufficient balance with PIN required (1_500_000 > 1_000_000)
    rerender(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={1_500_000}
        wallet={makeWallet({ balance: 5_000_000 })}
        submitting={false}
        onPay={onPay}
      />
    );
    expect(screen.queryByLabelText('Mã PIN Ví SPACEIN')).not.toBeInTheDocument();
    fireEvent.submit(container.querySelector('form')!);
    const pinInput = screen.getByLabelText('Mã PIN Ví SPACEIN');
    fireEvent.change(pinInput, { target: { value: '123' } });
    expect(screen.queryByRole('button', { name: 'Xác nhận thanh toán' })).not.toBeInTheDocument();
    expect(onPay).not.toHaveBeenCalled();

    fireEvent.change(pinInput, { target: { value: '123456' } });
    expect(screen.getByRole('status')).toHaveTextContent('Đang xử lý thanh toán');
    fireEvent.change(pinInput, { target: { value: '654321' } });
    expect(onPay).toHaveBeenCalledExactlyOnceWith('wallet', '123456');
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã PIN không chính xác.');
    expect(pinInput).toHaveValue('');
    fireEvent.change(pinInput, { target: { value: '012345' } });
    expect(onPay).toHaveBeenLastCalledWith('wallet', '012345');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Payments below the former threshold also require a fresh PIN.
    onPay.mockClear();
    rerender(
      <MonthlySubscriptionPayment
        summary={summary}
        amount={500_000}
        wallet={makeWallet({ balance: 5_000_000, limits: { perTransaction: 1_000_000, perDay: 5_000_000 } })}
        submitting={false}
        onPay={onPay}
      />
    );
    // Switch away and back to reset PIN to ''
    fireEvent.click(screen.getByTestId('payment-option-payos'));
    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    fireEvent.submit(container.querySelector('form')!);
    expect(onPay).not.toHaveBeenCalledWith('wallet', '');
    fireEvent.change(screen.getByLabelText('Mã PIN Ví SPACEIN'), { target: { value: '012345' } });
    expect(onPay).toHaveBeenLastCalledWith('wallet', '012345');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
