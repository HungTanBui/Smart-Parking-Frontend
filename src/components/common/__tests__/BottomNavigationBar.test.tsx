import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BottomNavigationBar } from '../BottomNavigationBar';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNavigationBar />
    </MemoryRouter>
  );

describe('BottomNavigationBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    useParkingLotStore.getState().setRememberedLotPath(null);
    useUserStore.getState().logout();
  });

  it('renders guest navigation tabs when logged out', () => {
    renderAt('/');

    const nav = screen.getByTestId('bottom-nav');
    expect(nav).toBeInTheDocument();

    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Tìm bãi')).toBeInTheDocument();
    expect(screen.getByText('Tôi')).toBeInTheDocument();
    // Booking and Vehicles are hidden for guest
    expect(screen.queryByText('Đặt chỗ')).not.toBeInTheDocument();
    expect(screen.queryByText('Xe')).not.toBeInTheDocument();
  });

  it('renders all customer navigation tabs when user is signed in', () => {
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'user@example.com',
      role: 'user',
    });

    renderAt('/find');

    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Tìm bãi')).toBeInTheDocument();
    expect(screen.getByText('Đặt chỗ')).toBeInTheDocument();
    expect(screen.getByText('Xe')).toBeInTheDocument();
    expect(screen.getByText('Tôi')).toBeInTheDocument();

    // /find tab should be marked active
    const findTab = screen.getByTestId('bottom-nav').querySelector('[data-tab-id="find"]');
    expect(findTab).toHaveAttribute('data-active', 'true');
  });

  it('navigates to the corresponding path when tab button is clicked', () => {
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'user@example.com',
      role: 'user',
    });

    renderAt('/find');

    fireEvent.click(screen.getByText('Xe'));
    expect(mockNavigate).toHaveBeenCalledWith('/vehicles');

    fireEvent.click(screen.getByText('Đặt chỗ'));
    expect(mockNavigate).toHaveBeenCalledWith('/booking');

    fireEvent.click(screen.getByText('Tôi'));
    expect(mockNavigate).toHaveBeenCalledWith('/profile');
  });

  it('renders staff specific navigation tabs when staff is signed in', () => {
    useUserStore.setState({ isLoggedIn: true, role: 'staff', accessToken: null });

    renderAt('/check-in-out');

    expect(screen.getByText('Soát vé')).toBeInTheDocument();
    expect(screen.getByText('Lịch sử')).toBeInTheDocument();
    expect(screen.getByText('Sơ đồ bãi')).toBeInTheDocument();
    expect(screen.queryByText('Tìm bãi')).not.toBeInTheDocument();
  });

  it('hides completely on admin and manager routes or roles', () => {
    // Hidden on /admin
    renderAt('/admin');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();

    // Hidden on /manager
    renderAt('/manager/pricing');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();

    // Hidden for admin role
    useUserStore.setState({ isLoggedIn: true, role: 'admin', accessToken: null });
    renderAt('/profile');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();
  });

  it('hides completely on auth routes', () => {
    renderAt('/login');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();

    renderAt('/register');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();
  });

  it('navigates to the remembered lot path on Tìm bãi tap when a lot was previously selected', () => {
    useParkingLotStore.getState().setRememberedLotPath('/lots/lot-diagonal?view=2d');
    renderAt('/vehicles');

    fireEvent.click(screen.getByText('Tìm bãi'));
    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-diagonal?view=2d');
  });
});

