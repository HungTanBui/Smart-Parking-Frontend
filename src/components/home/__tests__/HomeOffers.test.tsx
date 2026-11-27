import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { HomeOffers } from '../HomeOffers';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const sampleVouchers = [
  {
    code: 'SPACEIN20',
    discount: 'Giảm 20%',
    desc: 'Giảm tối đa 15.000đ cho lượt đặt trước',
    minOrder: 'Đơn từ 30.000đ',
    expiry: 'HSD 31/12/2026',
  },
  {
    code: 'NEWUSER50',
    discount: 'Giảm 50%',
    desc: 'Ưu đãi khách hàng mới',
    minOrder: 'Không giới hạn',
    expiry: 'HSD 30/11/2026',
  },
];

describe('HomeOffers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders monthly pass CTA without voucher list when vouchers array is empty', () => {
    render(
      <MemoryRouter>
        <HomeOffers vouchers={[]} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Ưu đãi gửi xe' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Chọn bãi mua vé tháng/i })).toBeInTheDocument();
    expect(screen.queryByText('Voucher của bạn')).not.toBeInTheDocument();
  });

  it('copies voucher code to clipboard and shows success state, or shows error toast on failure', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Clipboard denied'));
    Object.assign(navigator, {
      clipboard: { writeText },
    });

    render(
      <MemoryRouter>
        <HomeOffers vouchers={sampleVouchers} />
      </MemoryRouter>
    );

    expect(screen.getByText('Voucher của bạn')).toBeInTheDocument();

    const copyBtn1 = screen.getByRole('button', { name: 'Sao chép mã SPACEIN20' });
    fireEvent.click(copyBtn1);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('SPACEIN20');
      expect(toast.success).toHaveBeenCalledWith('Đã sao chép mã SPACEIN20');
      expect(screen.getByText('Đã chép')).toBeInTheDocument();
    });

    // Second voucher fails clipboard write
    const copyBtn2 = screen.getByRole('button', { name: 'Sao chép mã NEWUSER50' });
    fireEvent.click(copyBtn2);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('NEWUSER50');
      expect(toast.error).toHaveBeenCalledWith('Chưa sao chép được. Bạn có thể chọn và chép mã trên thẻ.');
    });
  });
});
