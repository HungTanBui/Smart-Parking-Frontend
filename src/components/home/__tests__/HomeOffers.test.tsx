import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { HomeMonthlyPassBanner, HomeOffers } from '../HomeOffers';
import type { ParkingVoucher } from '@/pages/customer/wallet/mockParkingVouchers';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

it('links the monthly pass banner to registration', () => {
  render(<MemoryRouter><HomeMonthlyPassBanner /></MemoryRouter>);

  expect(screen.getByRole('link', { name: 'Chọn bãi mua vé tháng' }))
    .toHaveAttribute('href', '/subscriptions?tab=register');
});

describe('HomeOffers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders available account and system vouchers without sample-data label', async () => {
    const vouchers: ParkingVoucher[] = [
      {
        code: 'SP20K-ABCD',
        discount: 'Giảm 20.000 ₫',
        desc: 'Giảm 20.000 ₫ cho đơn đặt chỗ từ 50.000 ₫',
        expiry: 'Hạn dùng: 27/12/2026',
        minOrder: 'Đơn từ 50.000 ₫',
        discountType: 'fixed',
        discountValue: 20000,
        minOrderAmount: 50000,
        source: 'redeemed',
      },
      {
        code: 'SPACEIN20K',
        discount: 'Giảm 20.000 ₫',
        desc: 'Áp dụng cho lượt gửi xe đầu tuần',
        expiry: 'Hạn dùng: 30/11/2026',
        minOrder: 'Đơn từ 40.000 ₫',
        discountType: 'fixed',
        discountValue: 20000,
        minOrderAmount: 40000,
        source: 'system',
      },
    ];

    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Clipboard denied'));
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <MemoryRouter>
        <HomeOffers vouchers={vouchers} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Ưu đãi gửi xe' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Chọn bãi mua vé tháng/i })).not.toBeInTheDocument();
    expect(screen.getByText('Voucher của bạn')).toBeInTheDocument();
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument();
    expect(screen.getByText('2 mã khả dụng · Đổi thêm')).toBeInTheDocument();
    expect(screen.getByText('Từ điểm thưởng')).toBeInTheDocument();
    expect(screen.getByText('Ưu đãi hệ thống')).toBeInTheDocument();
    expect(screen.getByText('SP20K-ABCD')).toBeInTheDocument();
    expect(screen.getByText('SPACEIN20K')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã SP20K-ABCD' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('SP20K-ABCD');
      expect(toast.success).toHaveBeenCalledWith('Đã sao chép mã SP20K-ABCD');
      expect(screen.getByText('Đã chép')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã SPACEIN20K' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('SPACEIN20K');
      expect(toast.error).toHaveBeenCalledWith('Chưa sao chép được. Bạn có thể chọn và chép mã trên thẻ.');
    });
  });

  it('shows empty state with link to wallet when account has no available vouchers', () => {
    render(
      <MemoryRouter>
        <HomeOffers vouchers={[]} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Ưu đãi gửi xe' })).toBeInTheDocument();
    expect(screen.getByText(/Tài khoản của bạn hiện chưa có voucher khả dụng/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đổi voucher ngay' })).toHaveAttribute('href', '/wallet');
  });
});
