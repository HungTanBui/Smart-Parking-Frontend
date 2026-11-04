import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { VirtualWalletCard } from '../components/VirtualWalletCard';
import { WalletInfo } from '@/domain/entities/wallet.entity';

describe('VirtualWalletCard Component', () => {
  const mockWallet: WalletInfo = {
    id: 'wal-01',
    userId: 'usr-01',
    balance: 250000,
    withdrawableBalance: 240000,
    points: 1250,
    tier: 'Gold',
    cardNumber: '8899 4520 8912 2026',
    status: 'active',
    hasPin: true,
    hideBalance: false,
    lowBalanceThreshold: 50000,
    limits: { perTransaction: 1000000, perDay: 5000000 },
    createdAt: '2026-01-01T00:00:00Z',
  };

  it('renders wallet details correctly with convenient eye button next to amount', () => {
    const onOpenTopup = vi.fn();
    const onOpenWithdraw = vi.fn();

    render(
      <VirtualWalletCard
        wallet={mockWallet}
        onToggleHideBalance={vi.fn()}
        onOpenTopup={onOpenTopup}
        onOpenWithdraw={onOpenWithdraw}
      />
    );

    expect(screen.getByText('SỐ DƯ KHẢ DỤNG')).toBeInTheDocument();
    expect(screen.getByText('250.000')).toBeInTheDocument();
    expect(screen.getByText('Sẵn sàng thanh toán')).toBeInTheDocument();
    expect(screen.getByText('Nạp tiền ngay')).toBeInTheDocument();
    expect(screen.getByText('Chuyển / Rút')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nạp tiền ngay/ }));
    expect(onOpenTopup).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: /Chuyển \/ Rút/ }));
    expect(onOpenWithdraw).toHaveBeenCalledOnce();
  });

  it('masks balance when hideBalance is true', () => {
    const hiddenWallet = { ...mockWallet, hideBalance: true };
    render(
      <VirtualWalletCard
        wallet={hiddenWallet}
        onToggleHideBalance={vi.fn()}
      />
    );

    expect(screen.queryByText('250.000')).not.toBeInTheDocument();
    expect(screen.getByText(/••••••••/)).toBeInTheDocument();
  });

  it('triggers onToggleHideBalance on eye button click', () => {
    const onToggle = vi.fn();
    render(
      <VirtualWalletCard
        wallet={mockWallet}
        onToggleHideBalance={onToggle}
      />
    );

    const btn = screen.getByRole('button', { name: /Ẩn số dư ví/ });
    fireEvent.click(btn);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('displays low balance warning when balance is below threshold', () => {
    const lowWallet = { ...mockWallet, balance: 30000, lowBalanceThreshold: 50000 };
    render(
      <VirtualWalletCard
        wallet={lowWallet}
        onToggleHideBalance={vi.fn()}
      />
    );

    expect(screen.getByText('Số dư thấp')).toBeInTheDocument();
  });

  it('shows locked overlay when wallet status is locked', () => {
    const lockedWallet = { ...mockWallet, status: 'locked' as const };
    render(
      <VirtualWalletCard
        wallet={lockedWallet}
        onToggleHideBalance={vi.fn()}
      />
    );

    expect(screen.getByText('Ví đang tạm khóa')).toBeInTheDocument();
  });
});
