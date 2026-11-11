import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { LoyaltyPointHistoryModal } from '../LoyaltyPointHistoryModal';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

describe('LoyaltyPointHistoryModal Component', () => {
  beforeEach(async () => {
    // These modals run on the local wallet mock: enable it and keep the test offline so a running backend cannot answer.
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await walletService.resetMock();
    await useWalletStore.getState().fetchPointHistory();
    await useWalletStore.getState().fetchWallet();
  });

  it('renders point history summary and transaction records', async () => {
    render(<LoyaltyPointHistoryModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Lịch sử điểm thưởng SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('Điểm khả dụng')).toBeInTheDocument();
    expect(screen.getByText('Đã tích lũy')).toBeInTheDocument();
    expect(screen.getByText('Đã sử dụng')).toBeInTheDocument();

    // Verify initial mock events are rendered
    expect((await screen.findAllByText('Tích điểm đỗ xe')).length).toBeGreaterThan(0);
    expect(screen.getByText('Đổi voucher đỗ xe')).toBeInTheDocument();
    expect(screen.getByText('Thưởng nạp ví')).toBeInTheDocument();
  });

  it('filters point history by earn (+) and redeem (-)', async () => {
    render(<LoyaltyPointHistoryModal isOpen={true} onClose={vi.fn()} />);

    // Filter to redeem (-) only
    const redeemTab = screen.getByRole('button', { name: /Trừ điểm/ });
    fireEvent.click(redeemTab);

    expect(screen.getByText('Đổi voucher đỗ xe')).toBeInTheDocument();
    expect(screen.queryByText('Thưởng nạp ví')).not.toBeInTheDocument();

    // Filter to earn (+) only
    const earnTab = screen.getByRole('button', { name: /Cộng điểm/ });
    fireEvent.click(earnTab);

    expect(screen.getByText('Thưởng nạp ví')).toBeInTheDocument();
    expect(screen.queryByText('Đổi voucher đỗ xe')).not.toBeInTheDocument();
  });
});
