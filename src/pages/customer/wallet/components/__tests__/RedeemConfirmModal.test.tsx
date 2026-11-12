import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { RedeemConfirmModal } from '../RedeemConfirmModal';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

describe('RedeemConfirmModal Component', () => {
  beforeEach(async () => {
    // These modals run on the local wallet mock: enable it and keep the test offline so a running backend cannot answer.
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await walletService.resetMock();
    await useWalletStore.getState().fetchWallet();
  });

  it('renders reward options when open', () => {
    render(<RedeemConfirmModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Đổi ưu đãi điểm thưởng')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 20.000 đ đỗ xe')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 50.000 đ đỗ xe')).toBeInTheDocument();
  });

  it('prompts confirmation dialog before executing point redemption', () => {
    render(<RedeemConfirmModal isOpen={true} onClose={vi.fn()} />);

    // Click 200 pts button
    const btn200 = screen.getByRole('button', { name: /200 pts/ });
    fireEvent.click(btn200);

    // Verify confirmation prompt
    expect(screen.getByText('Xác nhận đổi ưu đãi')).toBeInTheDocument();
    expect(screen.getByText(/Bạn có chắc chắn muốn dùng/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận đổi/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy bỏ/ })).toBeInTheDocument();

    // Click Hủy bỏ to cancel
    fireEvent.click(screen.getByRole('button', { name: /Hủy bỏ/ }));
    expect(screen.queryByText('Xác nhận đổi ưu đãi')).not.toBeInTheDocument();
  });
});

