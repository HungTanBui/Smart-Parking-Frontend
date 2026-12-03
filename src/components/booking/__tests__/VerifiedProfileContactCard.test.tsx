import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { VerifiedProfileContactCard } from '../VerifiedProfileContactCard';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

let mockUser = {
  role: 'guest',
  isLoggedIn: false,
  fullName: '',
  userName: 'Khách vãng lai',
  email: '',
  phoneNumber: '',
};

vi.mock('@/stores/useUserStore', () => ({
  useUserStore: () => mockUser,
}));

describe('VerifiedProfileContactCard', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockUser = {
      role: 'guest',
      isLoggedIn: false,
      fullName: '',
      userName: 'Khách vãng lai',
      email: '',
      phoneNumber: '',
    };
  });

  it('renders guest state with login CTA, placeholder fields, and missing-contact notice', () => {
    render(
      <MemoryRouter>
        <VerifiedProfileContactCard />
      </MemoryRouter>
    );

    expect(
      screen.getByText('Đăng nhập hoặc đăng ký để có giá rẻ hơn và nhiều ưu đãi hơn!')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Member/)).not.toBeInTheDocument();
    expect(screen.queryByText('Đã đồng bộ hồ sơ')).not.toBeInTheDocument();

    expect(screen.getByText('Chưa cập nhật họ tên')).toBeInTheDocument();
    expect(screen.getByText('Chưa có SĐT trong hồ sơ')).toBeInTheDocument();
    expect(screen.getByText('Chưa có email trong hồ sơ')).toBeInTheDocument();
    expect(screen.getByTestId('missing-profile-contact-notice')).toHaveTextContent('Đặt chỗ của bạn');

    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập/Đăng ký' }));
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  it('renders logged-in booking state with normalized +84 phone, fallback userName, and Gold tier', () => {
    mockUser = {
      role: 'user',
      isLoggedIn: true,
      fullName: '',
      userName: 'minh_tran',
      email: 'minh@spacein.vn',
      phoneNumber: '+84 912 345 678',
    };

    render(
      <MemoryRouter>
        <VerifiedProfileContactCard />
      </MemoryRouter>
    );

    expect(screen.getByText('Gold Member')).toBeInTheDocument();
    expect(screen.getByText('Đã đồng bộ hồ sơ')).toBeInTheDocument();
    expect(screen.getByText('minh_tran')).toBeInTheDocument();
    expect(screen.getByText('0912345678')).toBeInTheDocument();
    expect(screen.getByText('minh@spacein.vn')).toBeInTheDocument();
    expect(screen.queryByTestId('missing-profile-contact-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('booking-profile-link')).toHaveAttribute('href', '/profile');

    fireEvent.click(screen.getByRole('button', { name: 'Xem ví' }));
    expect(mockNavigate).toHaveBeenCalledWith('/wallet');
  });

  it('renders subscription mode with custom walletTier, headingStepAttr, local phone, and subscription missing notice', () => {
    mockUser = {
      role: 'user',
      isLoggedIn: true,
      fullName: 'Trần Minh',
      userName: 'Khách vãng lai',
      email: '',
      phoneNumber: '0909111222',
    };

    const { rerender } = render(
      <MemoryRouter>
        <VerifiedProfileContactCard walletTier="Platinum" mode="subscription" headingStepAttr={true} />
      </MemoryRouter>
    );

    expect(screen.getByText('Platinum Member')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { name: 'Hồ sơ người đăng ký từ tài khoản' });
    expect(heading).toHaveAttribute('data-step-heading');
    expect(screen.getByText('Người đăng ký')).toBeInTheDocument();
    expect(screen.getByText('Trần Minh')).toBeInTheDocument();
    expect(screen.getByText('0909111222')).toBeInTheDocument();
    expect(screen.getByText('Email nhận thông báo')).toBeInTheDocument();
    expect(screen.getByTestId('missing-profile-contact-notice')).toHaveTextContent('Vé tháng của tôi');

    // Logged in with 'Khách vãng lai' userName and empty fullName falls back to placeholder
    mockUser = { ...mockUser, fullName: '' };
    rerender(
      <MemoryRouter>
        <VerifiedProfileContactCard mode="subscription" />
      </MemoryRouter>
    );
    expect(screen.getByText('Chưa cập nhật họ tên')).toBeInTheDocument();
  });
});
