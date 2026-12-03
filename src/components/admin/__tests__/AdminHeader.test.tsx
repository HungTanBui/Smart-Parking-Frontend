import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import AdminHeader from '../AdminHeader';
import { useUserStore } from '@/stores/useUserStore';
import { useThemeStore } from '@/stores/useThemeStore';

describe('AdminHeader responsive layout', () => {
  afterEach(() => {
    useUserStore.getState().logout();
    useThemeStore.setState({ theme: 'dark' });
  });

  it('keeps manager navigation in normal flex flow with single-line non-wrapping tabs', () => {
    useUserStore.getState().login({ name: 'Thanh Hậu', role: 'manager' });

    const { container } = render(
      <MemoryRouter initialEntries={['/manager/layout-editor']}>
        <AdminHeader activeTab="layout-editor" />
      </MemoryRouter>
    );

    const header = container.querySelector('header')!;
    expect(header.className).toContain('h-15');

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(nav.className).not.toContain('absolute');
    expect(nav.className).not.toContain('-translate-x-1/2');
    expect(nav.className).toContain('flex-1');
    expect(nav.className).toContain('min-w-0');

    const tabs = [
      'Tổng quan',
      'Bãi đỗ',
      'Bảng giá',
      'Chính sách',
      'Nhân viên',
      'Ca làm',
      'Nhật ký',
    ];
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(tabs);
    for (const label of tabs) {
      const link = screen.getByRole('link', { name: label });
      expect(link.className).toContain('whitespace-nowrap');
      expect(link.className).toContain('shrink-0');
    }

    const activeLink = screen.getByRole('link', { name: 'Bãi đỗ' });
    expect(activeLink).toHaveAttribute('aria-current', 'page');
    expect(activeLink).toHaveAttribute('data-active', 'true');
    expect(activeLink.className).toContain('text-[var(--text-main)]');
    expect(activeLink.className).toContain('font-bold');

    const indicator = screen.getByTestId('admin-header-tab-indicator');
    expect(indicator.className).toContain('rounded-full');
  });

  it('toggles mobile navigation drawer cleanly and keeps it mutually exclusive with user menu', () => {
    useUserStore.getState().login({ name: 'Thanh Hậu', role: 'manager' });

    render(
      <MemoryRouter initialEntries={['/manager/lots']}>
        <div data-testid="outside-area">outside</div>
        <AdminHeader activeTab="lots" />
      </MemoryRouter>
    );

    const menuButton = screen.getByRole('button', { name: 'Mở menu điều hướng' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('admin-header-mobile-menu')).not.toBeInTheDocument();

    fireEvent.click(menuButton);
    const mobileNav = screen.getByRole('navigation', { name: 'Điều hướng di động' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(7);
    expect(within(mobileNav).getByRole('link', { name: 'Bãi đỗ' })).toHaveAttribute('aria-current', 'page');
    expect(within(mobileNav).queryByRole('link', { name: 'Hồ sơ của tôi' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đóng menu điều hướng' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    // Clicking outside closes the mobile drawer
    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(screen.queryByTestId('admin-header-mobile-menu')).not.toBeInTheDocument();

    // Opening user menu closes mobile menu if open
    fireEvent.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    expect(screen.getByTestId('admin-header-mobile-menu')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    expect(screen.queryByTestId('admin-header-mobile-menu')).not.toBeInTheDocument();
    expect(screen.getByText('Đăng xuất')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hồ sơ tài khoản' })).toBeInTheDocument();
  });

  it('auto-detects active tabs from pathname/propActiveTab, toggles theme, renders avatar/fallbacks, and handles user/mobile menu actions', async () => {
    const PathProbe = () => {
      const loc = useLocation();
      return <div data-testid="current-path">{loc.pathname}</div>;
    };

    // 1. Admin with avatarUrl, empty userName fallback ('Quản trị viên'), /admin/users active, user menu navigation + logout
    useUserStore.setState({
      isLoggedIn: true,
      role: 'admin',
      userName: '',
      avatarUrl: 'https://example.com/avatar.png',
      accessToken: null,
      fetchProfile: vi.fn().mockResolvedValue(undefined),
    });
    useThemeStore.setState({ theme: 'dark' });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <div data-testid="outside">out</div>
        <AdminHeader />
        <PathProbe />
      </MemoryRouter>
    );

    // Wait for requestAnimationFrame setHasMounted
    await waitFor(() => {
      expect(screen.getByTestId('admin-header-tab-indicator').style.transition).toContain('transform 300ms');
    });

    // Resize triggers updateIndicator with unchanged rect
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(screen.getByRole('link', { name: 'Tài khoản' })).toHaveAttribute('data-active', 'true');
    expect(screen.getByText('Quản trị viên')).toBeInTheDocument();

    // Theme toggle from dark -> light -> dark
    const themeBtn = screen.getByRole('button', { name: 'Chuyển sang giao diện Sáng' });
    fireEvent.click(themeBtn);
    expect(screen.getByRole('button', { name: 'Chuyển sang giao diện Tối' })).toBeInTheDocument();

    // Admin mobile menu link click & brand logo click close mobile drawer
    fireEvent.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    const mobileNav = screen.getByTestId('admin-header-mobile-menu');
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Nhật ký' }));
    expect(screen.queryByTestId('admin-header-mobile-menu')).not.toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/admin/audit-logs');

    fireEvent.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    fireEvent.click(screen.getByAltText('SPACEIN'));
    expect(screen.queryByTestId('admin-header-mobile-menu')).not.toBeInTheDocument();

    // Open user menu -> click outside closes user menu
    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    expect(screen.getByText('Quản lý người dùng')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByText('Quản lý người dùng')).not.toBeInTheDocument();

    // Navigate via 'Quản lý người dùng' -> '/admin/users', then 'Hồ sơ tài khoản' -> '/profile', then 'Đăng xuất' -> '/login'
    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    fireEvent.click(screen.getByRole('button', { name: 'Quản lý người dùng' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/admin/users');

    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    expect(screen.getByRole('button', { name: 'Quản lý người dùng' }).className).toContain('font-bold');
    fireEvent.click(screen.getByRole('button', { name: 'Hồ sơ tài khoản' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/profile');
    expect(screen.getByRole('link', { name: 'Hồ sơ của tôi' })).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    expect(screen.getByRole('button', { name: 'Hồ sơ tài khoản' }).className).toContain('font-bold');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/login');
    unmount();

    // 2. Auto-detect remaining manager/admin paths & design-import prop + empty name User icon + non-nav role fallback
    const routeChecks: Array<{ path: string; role: 'manager' | 'admin'; expectedLabel: string; propTab?: 'design-import' | 'layout-editor' }> = [
      { path: '/manager', role: 'manager', expectedLabel: 'Tổng quan' },
      { path: '/manager/lots', role: 'manager', expectedLabel: 'Bãi đỗ' },
      { path: '/manager/layout-editor', role: 'manager', expectedLabel: 'Bãi đỗ' },
      { path: '/manager/design-import', role: 'manager', expectedLabel: 'Bãi đỗ' },
      { path: '/manager', role: 'manager', expectedLabel: 'Bãi đỗ', propTab: 'design-import' },
      { path: '/manager', role: 'manager', expectedLabel: 'Bãi đỗ', propTab: 'layout-editor' },
      { path: '/manager/pricing', role: 'manager', expectedLabel: 'Bảng giá' },
      { path: '/manager/policy', role: 'manager', expectedLabel: 'Chính sách' },
      { path: '/manager/staff', role: 'manager', expectedLabel: 'Nhân viên' },
      { path: '/manager/shifts', role: 'manager', expectedLabel: 'Ca làm' },
    ];

    for (const check of routeChecks) {
      useUserStore.setState({ isLoggedIn: false, role: check.role, userName: '', avatarUrl: null });
      const view = render(
        <MemoryRouter initialEntries={[check.path]}>
          <AdminHeader activeTab={check.propTab} />
        </MemoryRouter>
      );
      expect(screen.getByRole('link', { name: check.expectedLabel })).toHaveAttribute('data-active', 'true');
      fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
      expect(screen.getAllByText('Chủ bãi đỗ').length).toBeGreaterThanOrEqual(2);
      view.unmount();
    }

    // 3. Whitespace-only userName hits !name.trim(), unknown role -> empty navItems, indicator opacity drops to 0, role label falls back to 'Khách hàng'
    useUserStore.setState({ isLoggedIn: false, role: '' as never, userName: '   ', avatarUrl: null });
    render(
      <MemoryRouter initialEntries={['/']}>
        <AdminHeader />
      </MemoryRouter>
    );
    expect(screen.queryByRole('button', { name: /menu điều hướng/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Tài khoản quản trị'));
    expect(screen.getAllByText('Khách hàng').length).toBeGreaterThanOrEqual(1);
  });
});
