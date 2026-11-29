import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { WalletPage } from '../WalletPage';
import { TopupModal } from '../components/TopupModal';
import { walletService } from '@/services/api/wallet.service';

// The page runs on the local wallet mock, which only exists behind this dev flag.
vi.stubEnv('VITE_WALLET_MOCK', 'true');

vi.mock('@/components/lot-detail/LotDetailHeader', () => ({
  default: () => <div data-testid="mock-header">LotDetailHeader</div>,
}));

describe('WalletPage Integration', () => {
  beforeEach(async () => {
    // Keep the test offline: a backend running on this machine would answer 401 instead of falling back to the mock.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await walletService.resetMock();
    await walletService.apiSetPin({ pin: '123456', confirmPin: '123456' });
  });

  const renderPage = () => {
    return render(
      <MemoryRouter>
        <WalletPage />
      </MemoryRouter>
    );
  };

  it('renders wallet page with virtual card, tools next to it, utilities and history', async () => {
    renderPage();

    expect(screen.getByTestId('mock-header')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Ví điện tử SPACEIN PAY/ })).toBeInTheDocument();

    // Tools next to card (withdraw removed)
    expect(screen.queryByRole('button', { name: /Rút tiền/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chuyển tiền.*Tới SĐT \/ ví bạn bè/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mã QR Ví.*Nhận tiền & thanh toán/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cài đặt ví.*Hạn mức & bảo mật PIN/ })).toBeInTheDocument();

    // Utilities section (only 4 items)
    expect(screen.getByText('Tiện ích')).toBeInTheDocument();
    expect(screen.queryByText(/dịch vụ/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quét mã QR thanh toán/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Vé tháng/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đặt chỗ/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voucher/ })).toBeInTheDocument();

    // Loyalty Point card next to utilities
    expect(screen.getByText('Thẻ Loyalty Point')).toBeInTheDocument();
    expect(screen.getByText('Điểm tích lũy khả dụng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đổi điểm/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lịch sử/ })).toBeInTheDocument();

    // History section
    expect(screen.getByText('Lịch sử biến động số dư')).toBeInTheDocument();
  });

  it('opens RedeemConfirmModal when clicking Đổi điểm and requires confirmation', async () => {
    renderPage();

    const redeemBtn = await screen.findByRole('button', { name: /Đổi điểm/ });
    fireEvent.click(redeemBtn);

    expect(await screen.findByText('Đổi điểm lấy Voucher')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 5.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 10.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Voucher giảm 20.000 ₫')).toBeInTheDocument();

    // Select 20k voucher (200 pts)
    const selectBtn = screen.getByRole('button', { name: /Voucher giảm 20\.000/ });
    fireEvent.click(selectBtn);

    // Confirmation step must be visible
    expect(screen.getByText('Xác nhận đổi voucher')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận đổi/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy bỏ/ })).toBeInTheDocument();
  });

  it('opens LoyaltyPointHistoryModal when clicking Lịch sử and displays point history', async () => {
    renderPage();

    const historyBtn = await screen.findByRole('button', { name: /Lịch sử/ });
    fireEvent.click(historyBtn);

    expect(await screen.findByText('Lịch sử điểm thưởng SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('Cộng điểm (+)')).toBeInTheDocument();
    expect(screen.getByText('Trừ điểm (-)')).toBeInTheDocument();
    expect((await screen.findAllByText('Tích điểm đỗ xe')).length).toBeGreaterThan(0);
  });

  it('opens TopupModal when clicking Nạp tiền ngay on card', async () => {
    renderPage();

    const topupBtn = await screen.findByRole('button', { name: /Nạp tiền ngay/ });
    fireEvent.click(topupBtn);

    expect(await screen.findByText('1. Chọn số tiền nạp')).toBeInTheDocument();
    expect(screen.getByText('Chuyển khoản VietQR nhanh')).toBeInTheDocument();
  });

  it('does not add promotional credit to a top-up', async () => {
    const initiateTopupSpy = vi.spyOn(walletService, 'initiateTopup').mockResolvedValue({
      ok: false,
      error: { code: 'UNKNOWN', message: 'Test top-up request' },
    });
    render(<TopupModal isOpen onClose={vi.fn()} />);

    expect(await screen.findByText('1. Chọn số tiền nạp')).toBeInTheDocument();
    expect(screen.queryByText('+10.000 ₫')).not.toBeInTheDocument();
    expect(screen.queryByText('Được tặng 10.000 ₫')).not.toBeInTheDocument();
    expect(screen.queryByText('210.000 ₫')).not.toBeInTheDocument();
    expect(screen.queryByText('Thẻ Visa / Mastercard / JCB')).not.toBeInTheDocument();
    const recommendedPackage = await screen.findByRole('button', { name: '200.000 ₫' });
    expect(recommendedPackage.parentElement).toHaveClass('pt-4');
    expect(screen.getByRole('button', { name: '50.000 ₫' }).parentElement).toHaveClass('pt-4');
    expect(screen.getByRole('img', { name: 'VietQR' })).toHaveAttribute('src', '/payments/vietqr-logo.png');
    expect(screen.getByRole('img', { name: 'VNPay' })).toHaveAttribute('src', '/payments/vnpay-logo.png');

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán \(200\.000 ₫\)/ }));

    await waitFor(() => {
      expect(initiateTopupSpy).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 200000, bonusAmount: 0 })
      );
    });
  });

  it('opens TransferModal when clicking Chuyển tiền action', async () => {
    renderPage();

    const transferBtn = screen.getByRole('button', { name: /Chuyển tiền.*Tới SĐT \/ ví bạn bè/ });
    fireEvent.click(transferBtn);

    expect(await screen.findByText('Chuyển tiền ví SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('Số điện thoại người nhận')).toBeInTheDocument();
  });

  it('opens SettingsModal when clicking Cài đặt ví action', async () => {
    renderPage();

    const settingsBtn = screen.getByRole('button', { name: /Cài đặt ví.*Hạn mức & bảo mật PIN/ });
    fireEvent.click(settingsBtn);

    expect(await screen.findByText('Cài đặt & Hạn mức Ví')).toBeInTheDocument();
    expect(screen.getByText('Ngưỡng cảnh báo số dư thấp')).toBeInTheDocument();
  });

  it('shows warning banner and intercepts actions with SetWalletPinModal when wallet has no PIN', async () => {
    await walletService.resetMock();
    // Mock getWallet to return a wallet with hasPin = false
    vi.spyOn(walletService, 'getWallet').mockResolvedValueOnce({
      ok: true,
      data: {
        userId: 'test-user',
        balance: 100000,
        points: 50,
        status: 'active',
        hideBalance: false,
        lowBalanceThreshold: 50000,
        noPinLimit: 1000000,
        dailyLimit: 5000000,
        limits: { perTransaction: 1000000, perDay: 5000000 },
        hasPin: false,
      },
    } as any);

    renderPage();

    // Security banner should be rendered
    expect(await screen.findByText('Ví của bạn chưa thiết lập mã PIN bảo mật')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thiết lập mã PIN ngay/ })).toBeInTheDocument();

    // The SetWalletPinModal auto-opens
    expect(await screen.findByText('Kích hoạt mã PIN ví')).toBeInTheDocument();
  });
});
