import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { RedeemConfirmModal } from '../RedeemConfirmModal';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';

describe('RedeemConfirmModal Component', () => {
  beforeEach(async () => {
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await walletService.resetMock();
    await useWalletStore.getState().fetchWallet({ force: true });
    await useWalletStore.getState().fetchVouchers();
  });

  const renderModal = (onOpenVouchers?: () => void) =>
    render(
      <MemoryRouter>
        <RedeemConfirmModal isOpen={true} onClose={vi.fn()} onOpenVouchers={onOpenVouchers} />
      </MemoryRouter>
    );

  it('renders 5k, 10k, and 20k discount voucher options when open', () => {
    renderModal();

    expect(screen.getByText('Đổi điểm lấy Voucher')).toBeInTheDocument();
    expect(screen.getByText('Hạng Gold')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 5.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 10.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 20.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('50 pts')).toBeInTheDocument();
    expect(screen.getByText('100 pts')).toBeInTheDocument();
    expect(screen.getByText('200 pts')).toBeInTheDocument();
  });

  it('prompts confirmation dialog and mints a voucher code without crediting wallet cash', async () => {
    const initialBalance = useWalletStore.getState().wallet?.balance ?? 0;
    const initialPoints = useWalletStore.getState().wallet?.points ?? 0;

    renderModal(vi.fn());

    // Select 20k voucher (200 pts)
    const btn200 = screen.getByRole('button', { name: /Voucher giảm 20\.000/ });
    fireEvent.click(btn200);

    expect(screen.getByText('Xác nhận đổi voucher')).toBeInTheDocument();
    expect(screen.getByText(/-200 pts/)).toBeInTheDocument();

    // Confirm redemption
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đổi/ }));

    await waitFor(() => {
      expect(screen.getByText('Đổi voucher thành công!')).toBeInTheDocument();
    });

    expect(screen.getByText(/^SP20K-/)).toBeInTheDocument();
    expect(useWalletStore.getState().wallet?.balance).toBe(initialBalance);
    expect(useWalletStore.getState().wallet?.points).toBe(initialPoints - 200);
    expect(useWalletStore.getState().vouchers).toHaveLength(1);
    expect(useWalletStore.getState().vouchers[0].discountAmount).toBe(20000);
  });

  it('allows cancelling from confirmation step', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Voucher giảm 10\.000/ }));
    expect(screen.getByText('Xác nhận đổi voucher')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hủy bỏ/ }));
    expect(screen.queryByText('Xác nhận đổi voucher')).not.toBeInTheDocument();
  });
});
