import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CheckoutPaymentMethods } from '../CheckoutPaymentMethods';

const wallet = {
  balance: 250_000,
  limits: { perTransaction: 200_000, perDay: 2_000_000 },
};

describe('CheckoutPaymentMethods', () => {
  it('switches between PayOS, VNPay, and Wallet via click, radio change, and Enter key', () => {
    const setPaymentMethod = vi.fn();
    render(
      <CheckoutPaymentMethods
        paymentMethod="payos"
        setPaymentMethod={setPaymentMethod}
        wallet={null}
        hasSufficientBalance={false}
        missingAmount={50_000}
        requiresWalletPin={false}
        walletPin=""
        setWalletPin={vi.fn()}
      />
    );

    // Wallet null displays '...' and missing amount
    expect(screen.getByText('...')).toBeInTheDocument();
    expect(screen.getByText('(Thiếu 50.000 ₫)')).toBeInTheDocument();

    // Card clicks
    fireEvent.click(screen.getByTestId('payment-option-vnpay'));
    expect(setPaymentMethod).toHaveBeenLastCalledWith('vnpay');

    fireEvent.click(screen.getByTestId('payment-option-wallet'));
    expect(setPaymentMethod).toHaveBeenLastCalledWith('wallet');

    fireEvent.click(screen.getByTestId('payment-option-payos'));
    expect(setPaymentMethod).toHaveBeenLastCalledWith('payos');

    // Radio keyboard Enter vs non-Enter and onChange
    const payosRadio = screen.getByRole('radio', { name: 'VietQR (PayOS)' });
    const vnpayRadio = screen.getByRole('radio', { name: 'VNPay (Thẻ ATM & Quốc tế)' });
    const walletRadio = screen.getByRole('radio', { name: 'SPACEIN PAY (Ví điện tử)' });

    setPaymentMethod.mockClear();
    fireEvent.keyDown(payosRadio, { key: 'Tab' });
    fireEvent.keyDown(vnpayRadio, { key: 'Tab' });
    fireEvent.keyDown(walletRadio, { key: 'Tab' });
    expect(setPaymentMethod).not.toHaveBeenCalled();

    fireEvent.keyDown(payosRadio, { key: 'Enter' });
    expect(setPaymentMethod).toHaveBeenLastCalledWith('payos');
    fireEvent.keyDown(vnpayRadio, { key: 'Enter' });
    expect(setPaymentMethod).toHaveBeenLastCalledWith('vnpay');
    fireEvent.keyDown(walletRadio, { key: 'Enter' });
    expect(setPaymentMethod).toHaveBeenLastCalledWith('wallet');

    fireEvent.click(vnpayRadio);
    expect(setPaymentMethod).toHaveBeenLastCalledWith('vnpay');
    fireEvent.click(walletRadio);
    expect(setPaymentMethod).toHaveBeenLastCalledWith('wallet');
  });

  it('renders wallet insufficient-balance warning, custom unavailable message, and optional top-up action', () => {
    const onTopUp = vi.fn();
    const setPaymentMethod = vi.fn();

    const { rerender } = render(
      <CheckoutPaymentMethods
        paymentMethod="wallet"
        setPaymentMethod={setPaymentMethod}
        wallet={wallet}
        hasSufficientBalance={false}
        missingAmount={80_000}
        requiresWalletPin={false}
        walletPin=""
        setWalletPin={vi.fn()}
        onTopUp={onTopUp}
      />
    );

    expect(screen.getByText('250.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Số dư ví chưa đủ cho đơn đặt chỗ này')).toBeInTheDocument();

    const topUpBtn = screen.getByRole('button', { name: /Nạp thêm 80\.000 ₫/i });
    fireEvent.click(topUpBtn);
    expect(onTopUp).toHaveBeenCalledTimes(1);
    // stopPropagation prevents parent wallet option click
    expect(setPaymentMethod).not.toHaveBeenCalled();

    // Unavailable message with missingAmount = 0 and no onTopUp
    rerender(
      <CheckoutPaymentMethods
        paymentMethod="wallet"
        setPaymentMethod={setPaymentMethod}
        wallet={wallet}
        hasSufficientBalance={false}
        missingAmount={0}
        requiresWalletPin={false}
        walletPin=""
        setWalletPin={vi.fn()}
        walletUnavailableMessage="Ví SPACEIN đang bị khóa."
      />
    );
    expect(screen.getAllByText('Ví SPACEIN đang bị khóa.')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Nạp thêm/i })).not.toBeInTheDocument();
  });

  it('renders wallet PIN input when requiresWalletPin is true, sanitizes digits, and displays pinError', () => {
    const setWalletPin = vi.fn();
    const setPaymentMethod = vi.fn();

    const { rerender } = render(
      <CheckoutPaymentMethods
        paymentMethod="wallet"
        setPaymentMethod={setPaymentMethod}
        wallet={wallet}
        hasSufficientBalance={true}
        missingAmount={0}
        requiresWalletPin={true}
        walletPin="12"
        setWalletPin={setWalletPin}
      />
    );

    expect(screen.getByText('(Đủ số dư)')).toBeInTheDocument();
    const pinInput = screen.getByLabelText('Mã PIN Ví SPACEIN');
    expect(pinInput).toHaveAttribute('aria-invalid', 'false');

    fireEvent.click(pinInput);
    expect(setPaymentMethod).not.toHaveBeenCalled();

    fireEvent.change(pinInput, { target: { value: '12ab345678' } });
    expect(setWalletPin).toHaveBeenCalledWith('123456');

    rerender(
      <CheckoutPaymentMethods
        paymentMethod="wallet"
        setPaymentMethod={setPaymentMethod}
        wallet={wallet}
        hasSufficientBalance={true}
        missingAmount={0}
        requiresWalletPin={true}
        walletPin="123456"
        setWalletPin={setWalletPin}
        pinError="Mã PIN không chính xác"
      />
    );

    expect(screen.getByLabelText('Mã PIN Ví SPACEIN')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Mã PIN không chính xác');
  });
});
