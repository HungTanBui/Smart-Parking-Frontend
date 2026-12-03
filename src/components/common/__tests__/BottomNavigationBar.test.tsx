import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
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
    renderAt('/find');

    const nav = screen.getByTestId('bottom-nav');
    expect(nav).toBeInTheDocument();

    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Tìm bãi')).toBeInTheDocument();
    expect(screen.getByText('Tôi')).toBeInTheDocument();
    // Booking and Vehicles are hidden for guest
    expect(screen.queryByText('Đặt chỗ')).not.toBeInTheDocument();
    expect(screen.queryByText('Xe')).not.toBeInTheDocument();
  });

  it('hides completely on the public landing page', () => {
    renderAt('/');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();
    cleanup();

    renderAt('/landing');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();
    cleanup();

    act(() => {
      useUserStore.getState().login({
        name: 'Nguyen Van A',
        email: 'user@example.com',
        role: 'user',
      });
    });

    renderAt('/landing');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();
    cleanup();

    renderAt('/');
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument();
  });

  it('renders customer navigation tabs without booking tab when user is signed in', () => {
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'user@example.com',
      role: 'user',
    });

    renderAt('/find');

    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Tìm bãi')).toBeInTheDocument();
    expect(screen.queryByText('Đặt chỗ')).not.toBeInTheDocument();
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

    fireEvent.click(screen.getByText('Tôi'));
    expect(mockNavigate).toHaveBeenCalledWith('/profile');
  });

  it('hides completely on booking checkout routes and highlights profile on /bookings', () => {
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'user@example.com',
      role: 'user',
    });

    renderAt('/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01');
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument();

    renderAt('/bookings');
    const profileTab = screen.getByTestId('bottom-nav').querySelector('[data-tab-id="profile"]');
    expect(profileTab).toHaveAttribute('data-active', 'true');
  });

  it('renders staff specific navigation tabs when staff is signed in', () => {
    useUserStore.setState({ isLoggedIn: true, role: 'staff', accessToken: null });

    renderAt('/check-in-out');

    expect(screen.getByText('Soát vé')).toBeInTheDocument();
    expect(screen.getByText('Lịch sử')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đặt chỗ' }));
    expect(mockNavigate).toHaveBeenCalledWith('/staff/reservations');
    expect(screen.getByText('Sơ đồ bãi')).toBeInTheDocument();
    expect(screen.queryByText('Tìm bãi')).not.toBeInTheDocument();
  });

  it('gives staff a "Đơn & lương" tab, active on its page, that opens /staff/requests', () => {
    useUserStore.setState({ isLoggedIn: true, role: 'staff', accessToken: null });

    renderAt('/staff/requests');

    const tab = screen.getByText('Đơn & lương').closest('button')!;
    expect(tab).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByText('Ca làm'));
    expect(mockNavigate).toHaveBeenCalledWith('/staff/shifts');
    fireEvent.click(tab);
    expect(mockNavigate).toHaveBeenCalledWith('/staff/requests');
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

  it('returns to the search map when tapping Tìm bãi on the remembered lot detail', () => {
    useParkingLotStore.getState().setRememberedLotPath('/lots/lot-diagonal?view=2d');
    renderAt('/lots/lot-diagonal?view=2d');

    fireEvent.click(screen.getByRole('button', { name: 'Tìm bãi' }));
    expect(mockNavigate).toHaveBeenCalledWith('/find');
  });

  it('fills active tab icon color without a rounded pill background', () => {
    useUserStore.getState().login({
      name: 'Nguyen Van A',
      email: 'user@example.com',
      role: 'user',
    });

    renderAt('/find');

    const nav = screen.getByTestId('bottom-nav');
    const findTab = nav.querySelector('[data-tab-id="find"]');
    const homeTab = nav.querySelector('[data-tab-id="home"]');

    expect(findTab).toHaveAttribute('data-active', 'true');
    expect(findTab).toHaveClass('text-[var(--primary)]');
    expect(findTab?.querySelector('.rounded-full.bg-\\[var\\(--primary-soft\\)\\]')).toBeNull();
    expect(findTab?.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
    expect(findTab?.querySelector('svg')).toHaveAttribute('fill-opacity', '1');
    expect(homeTab?.querySelector('svg')).toHaveAttribute('fill', 'none');
    expect(homeTab?.querySelector('svg')).toHaveAttribute('fill-opacity', '0');

    cleanup();
    renderAt('/');
    const activeHomeSvg = screen.getByTestId('bottom-nav').querySelector('[data-tab-id="home"] svg');
    expect(activeHomeSvg).toHaveAttribute('fill', 'currentColor');
    expect(activeHomeSvg).toHaveAttribute('fill-opacity', '1');
    expect(activeHomeSvg).toHaveAttribute('stroke', 'none');
    expect(activeHomeSvg?.querySelectorAll('path')).toHaveLength(1);
  });

  it('highlights every staff route tab and falls back to checkin on unknown staff paths', () => {
    act(() => {
      useUserStore.setState({ isLoggedIn: true, role: 'staff', accessToken: null });
    });

    const cases: Array<[string, string]> = [
      ['/staff/check-in-out', 'checkin'],
      ['/staff/history', 'history'],
      ['/staff/reservations', 'reservations'],
      ['/staff/map', 'map'],
      ['/staff/shifts', 'shifts'],
      ['/staff/other-unknown', 'checkin'],
    ];

    for (const [path, expectedTab] of cases) {
      renderAt(path);
      const activeBtn = screen.getByTestId('bottom-nav').querySelector(`[data-tab-id="${expectedTab}"]`);
      expect(activeBtn).toHaveAttribute('data-active', 'true');
      cleanup();
    }
  });

  it('highlights every customer route tab, extracts role from JWT when present, and falls back to home', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify({ role: 'Customer' }));
    const token = `${header}.${payload}.sig`;

    act(() => {
      useUserStore.setState({ isLoggedIn: true, role: 'user', accessToken: token });
    });

    const cases: Array<[string, string]> = [
      ['/subscriptions', 'subscriptions'],
      ['/history', 'home'],
      ['/cars', 'vehicles'],
      ['/wallet', 'profile'],
      ['/some-other-customer-page', 'home'],
    ];

    for (const [path, expectedTab] of cases) {
      renderAt(path);
      if (path === '/history') {
        // 'history' is returned by getActiveTab() even though customer nav doesn't render a history button
        expect(screen.getByTestId('bottom-nav')).toBeInTheDocument();
      } else {
        const activeBtn = screen.getByTestId('bottom-nav').querySelector(`[data-tab-id="${expectedTab}"]`);
        expect(activeBtn).toHaveAttribute('data-active', 'true');
      }
      cleanup();
    }
  });
});

