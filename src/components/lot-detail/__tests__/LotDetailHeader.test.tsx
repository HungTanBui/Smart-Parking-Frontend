import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LotDetailHeader } from '../LotDetailHeader';
import { useUserStore } from '@/stores/useUserStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('LotDetailHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    useParkingLotStore.getState().setRememberedLotPath(null);
    useUserStore.getState().logout();
    useThemeStore.setState({ theme: 'dark' });
  });

  it('should render navigation tabs and brand link', () => {
    // Arrange: logged-in user can see all booking & vehicle tabs
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'vana@gmail.com',
      role: 'user',
    });

    // Act
    render(
      <MemoryRouter>
        <LotDetailHeader activeTab="booking" />
      </MemoryRouter>
    );

    // Assert
    expect(screen.getByAltText('SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Tìm bãi')).toBeInTheDocument();
    expect(screen.queryByText('Đặt chỗ')).not.toBeInTheDocument();
    expect(screen.queryByText('Lịch sử')).not.toBeInTheDocument();
    expect(screen.getByText('Xe')).toBeInTheDocument();
    expect(screen.getByText('Tôi')).toBeInTheDocument();
  });

  it('gives staff a "Đơn từ & Lương" tab that opens /staff/requests', () => {
    useUserStore.getState().login({ name: 'Nhân viên', email: 'staff@gmail.com', role: 'staff' });
    const onTabChange = vi.fn();
    render(
      <MemoryRouter>
        <LotDetailHeader activeTab="requests" onTabChange={onTabChange} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('Đơn từ & Lương'));

    expect(onTabChange).toHaveBeenCalledWith('requests');
    expect(mockNavigate).toHaveBeenCalledWith('/staff/requests');
  });

  it('should navigate to corresponding routes on tab click', () => {
    // Arrange
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'vana@gmail.com',
      role: 'user',
    });
    const onTabChange = vi.fn();
    render(
      <MemoryRouter>
        <LotDetailHeader onTabChange={onTabChange} />
      </MemoryRouter>
    );

    // Act: Click "Trang chủ"
    fireEvent.click(screen.getByText('Trang chủ'));
    expect(onTabChange).toHaveBeenCalledWith('home');
    expect(mockNavigate).toHaveBeenCalledWith('/');

    // Act: Click "Tìm bãi"
    fireEvent.click(screen.getByText('Tìm bãi'));
    expect(onTabChange).toHaveBeenCalledWith('find');
    expect(mockNavigate).toHaveBeenCalledWith('/find');

    // Act: Click "Xe"
    fireEvent.click(screen.getByText('Xe'));
    expect(onTabChange).toHaveBeenCalledWith('vehicles');
    expect(mockNavigate).toHaveBeenCalledWith('/vehicles');

    // Act: Click "Tôi"
    fireEvent.click(screen.getByText('Tôi'));
    expect(onTabChange).toHaveBeenCalledWith('profile');
    expect(mockNavigate).toHaveBeenCalledWith('/profile');
  });

  it('should toggle theme when theme button is clicked', () => {
    // Arrange
    render(
      <MemoryRouter>
        <LotDetailHeader />
      </MemoryRouter>
    );

    // Act: Click theme toggle
    const toggleBtn = screen.getByTitle(/Chuyển sang giao diện Sáng/i);
    fireEvent.click(toggleBtn);

    // Assert
    expect(useThemeStore.getState().theme).toBe('light');
  });

  it('should open user dropdown menu, show profile info, and handle logout', () => {
    // Arrange
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'vana@gmail.com',
      role: 'admin',
      avatarUrl: 'https://cdn/avatar-a.jpg',
    });

    render(
      <MemoryRouter>
        <LotDetailHeader />
      </MemoryRouter>
    );

    // Assert user info displayed
    expect(screen.getByText('Nguyen Van A')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();

    // Act: Open user menu
    const userBtn = screen.getByTitle('Tài khoản cá nhân');
    fireEvent.click(userBtn);

    // Assert dropdown open
    expect(screen.getByText('Hồ sơ cá nhân')).toBeInTheDocument();
    expect(screen.getByText('Đăng xuất')).toBeInTheDocument();

    // Act: Click profile link in dropdown
    fireEvent.click(screen.getByText('Hồ sơ cá nhân'));
    expect(mockNavigate).toHaveBeenCalledWith('/profile');

    // Act: Open again and click logout
    fireEvent.click(userBtn);
    fireEvent.click(screen.getByText('Đăng xuất'));

    // Assert
    expect(useUserStore.getState().isLoggedIn).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  it('should render initials when avatarUrl is absent', () => {
    // Arrange
    useUserStore.getState().login({
      name: 'Le Thi Hoa',
      role: 'customer',
      avatarUrl: undefined,
    });

    // Act
    render(
      <MemoryRouter>
        <LotDetailHeader />
      </MemoryRouter>
    );

    // Assert
    expect(screen.getByText('LH')).toBeInTheDocument();
  });

  it('should close user dropdown menu on clicking outside', () => {
    // Arrange
    useUserStore.getState().login({ name: 'Tran B', role: 'user' });
    render(
      <MemoryRouter>
        <div data-testid="outside-area">Outside</div>
        <LotDetailHeader />
      </MemoryRouter>
    );

    // Act: Open menu
    const userBtn = screen.getByTitle('Tài khoản cá nhân');
    fireEvent.click(userBtn);
    expect(screen.getByText('Hồ sơ cá nhân')).toBeInTheDocument();

    // Act: Click outside
    fireEvent.mouseDown(screen.getByTestId('outside-area'));

    // Assert
    expect(screen.queryByText('Hồ sơ cá nhân')).not.toBeInTheDocument();
  });

  it('should render the smooth animated sliding green indicator', () => {
    // Arrange & Act
    render(
      <MemoryRouter>
        <LotDetailHeader activeTab="home" />
      </MemoryRouter>
    );

    // Assert: The indicator is rendered with data-testid="header-tab-indicator"
    const indicator = screen.getByTestId('header-tab-indicator');
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveClass('bg-[var(--primary)]');
  });

  it('should navigate back to the remembered lot path instead of /find when clicking Tìm bãi', () => {
    useParkingLotStore.getState().setRememberedLotPath('/lots/lot-outdoor?view=2d');
    render(
      <MemoryRouter>
        <LotDetailHeader activeTab="booking" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('Tìm bãi'));
    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-outdoor?view=2d');
  });

  it.each(['/lots/lot-outdoor?view=2d', '/lots/lot-outdoor/map'])(
    'returns to the search map when clicking Tìm bãi from %s',
    (path) => {
      useParkingLotStore.getState().setRememberedLotPath('/lots/lot-outdoor?view=2d');
      render(
        <MemoryRouter initialEntries={[path]}>
          <LotDetailHeader activeTab="find" />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole('button', { name: 'Tìm bãi' }));
      expect(mockNavigate).toHaveBeenCalledWith('/find');
    }
  );

  it('opens booking history inside profile settings from the account menu', () => {
    useUserStore.getState().login({ name: 'Nguyen Van A', role: 'user' });

    render(
      <MemoryRouter>
        <LotDetailHeader />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTitle('Tài khoản cá nhân'));
    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử đặt chỗ' }));
    expect(mockNavigate).toHaveBeenCalledWith('/profile?tab=bookings');
  });
});
