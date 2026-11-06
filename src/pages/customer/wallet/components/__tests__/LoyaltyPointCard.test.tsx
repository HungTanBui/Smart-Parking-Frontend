import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { LoyaltyPointCard } from '../LoyaltyPointCard';
import { WalletInfo } from '@/domain/entities/wallet.entity';

describe('LoyaltyPointCard Component', () => {
  const mockWallet: WalletInfo = {
    id: 'wallet-001',
    userId: 'user-001',
    balance: 485000,
    withdrawableBalance: 485000,
    points: 1250,
    tier: 'Gold',
    cardNumber: '8899 •••• •••• 2026',
    status: 'active',
    hasPin: true,
    hideBalance: false,
    lowBalanceThreshold: 50000,
    limits: { perTransaction: 1000000, perDay: 5000000 },
    createdAt: '2026-01-01T00:00:00Z',
  };

  it('renders points, tier info, and Spacein logo correctly with English tier names', () => {
    const onRedeem = vi.fn();
    render(<LoyaltyPointCard wallet={mockWallet} onRedeemPoints={onRedeem} />);

    expect(screen.getByText('Thẻ Loyalty Point')).toBeInTheDocument();
    expect(screen.getByAltText('SPACEIN')).toBeInTheDocument();
    expect(screen.queryByText('SPACEIN REWARDS')).not.toBeInTheDocument();
    expect(screen.queryByText(/Hoàn 5%/)).not.toBeInTheDocument();
    expect(screen.getByTestId('loyalty-tier-name')).toHaveTextContent('Gold');
    expect(screen.getByText('1.250')).toBeInTheDocument();
    expect(screen.getByText('pts')).toBeInTheDocument();
    expect(screen.getByText(/Lên hạng Premium/)).toBeInTheDocument();
    expect(screen.getByText(/Còn 750 pts/)).toBeInTheDocument();
  });

  it('triggers onViewHistory when clicking Lịch sử', () => {
    const onViewHistory = vi.fn();
    render(
      <LoyaltyPointCard
        wallet={mockWallet}
        onRedeemPoints={vi.fn()}
        onViewHistory={onViewHistory}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Lịch sử/ }));
    expect(onViewHistory).toHaveBeenCalledOnce();
  });

  it('renders Premium tier correctly with rotated luxury background image', () => {
    const premiumWallet: WalletInfo = {
      ...mockWallet,
      tier: 'Premium',
      points: 4200,
    };
    const { container } = render(
      <LoyaltyPointCard wallet={premiumWallet} onRedeemPoints={vi.fn()} />
    );

    expect(screen.getByTestId('loyalty-tier-name')).toHaveTextContent('Premium');
    expect(screen.getByText('4.200')).toBeInTheDocument();
    const bgElement = container.querySelector('[style*="premium-bg.jpg"]');
    expect(bgElement).toBeInTheDocument();
  });

  it('renders Silver tier correctly with rotated silver background image', () => {
    const silverWallet: WalletInfo = {
      ...mockWallet,
      tier: 'Silver',
      points: 800,
    };
    const { container } = render(
      <LoyaltyPointCard wallet={silverWallet} onRedeemPoints={vi.fn()} />
    );

    expect(screen.getByTestId('loyalty-tier-name')).toHaveTextContent('Silver');
    expect(screen.getByText('800')).toBeInTheDocument();
    expect(screen.getByText(/Lên hạng Gold/)).toBeInTheDocument();
    const bgElement = container.querySelector('[style*="silver-bg.jpg"]');
    expect(bgElement).toBeInTheDocument();
  });

  it('renders Gold and Standard tiers with their rotated background images', () => {
    // Gold tier
    const { container: goldContainer } = render(
      <LoyaltyPointCard wallet={mockWallet} onRedeemPoints={vi.fn()} />
    );
    expect(goldContainer.querySelector('[style*="gold-bg.jpg"]')).toBeInTheDocument();

    // Standard tier
    const standardWallet: WalletInfo = {
      ...mockWallet,
      tier: 'Standard',
      points: 200,
    };
    const { container: stdContainer } = render(
      <LoyaltyPointCard wallet={standardWallet} onRedeemPoints={vi.fn()} />
    );
    expect(stdContainer.querySelector('[style*="standard-bg.jpg"]')).toBeInTheDocument();
  });

  it('resets progress percentage to default (0%) when reaching exact threshold points', () => {
    // When exactly reaching Gold threshold (1000 pts)
    const thresholdGoldWallet: WalletInfo = {
      ...mockWallet,
      tier: 'Gold',
      points: 1000,
    };
    const { container: c1 } = render(
      <LoyaltyPointCard wallet={thresholdGoldWallet} onRedeemPoints={vi.fn()} />
    );
    const progressBarGold = c1.querySelector('[style*="width: 0%"]');
    expect(progressBarGold).toBeInTheDocument();

    // When exactly reaching Silver threshold (500 pts)
    const thresholdSilverWallet: WalletInfo = {
      ...mockWallet,
      tier: 'Silver',
      points: 500,
    };
    const { container: c2 } = render(
      <LoyaltyPointCard wallet={thresholdSilverWallet} onRedeemPoints={vi.fn()} />
    );
    const progressBarSilver = c2.querySelector('[style*="width: 0%"]');
    expect(progressBarSilver).toBeInTheDocument();
  });

  it('triggers points simulation adjustments and quick tier jumps', () => {
    const onAdjust = vi.fn();
    const onSet = vi.fn();

    render(
      <LoyaltyPointCard
        wallet={mockWallet}
        onRedeemPoints={vi.fn()}
        onAdjustPoints={onAdjust}
        onSetPoints={onSet}
      />
    );

    // Click +100
    fireEvent.click(screen.getByRole('button', { name: '+100' }));
    expect(onAdjust).toHaveBeenCalledWith(100);

    // Click -500
    fireEvent.click(screen.getByRole('button', { name: '-500' }));
    expect(onAdjust).toHaveBeenCalledWith(-500);

    // Click quick preset Silver
    fireEvent.click(screen.getByRole('button', { name: 'Silver' }));
    expect(onSet).toHaveBeenCalledWith(500);

    // Click quick preset Gold
    fireEvent.click(screen.getByRole('button', { name: 'Gold' }));
    expect(onSet).toHaveBeenCalledWith(1000);

    // Click quick preset Premium
    fireEvent.click(screen.getByRole('button', { name: 'Premium' }));
    expect(onSet).toHaveBeenCalledWith(2000);
  });
});
