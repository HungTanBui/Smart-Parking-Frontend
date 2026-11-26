import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminHeader from '../AdminHeader';
import { useUserStore } from '@/stores/useUserStore';

describe('AdminHeader responsive layout', () => {
  afterEach(() => {
    useUserStore.getState().logout();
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
      'Sơ đồ',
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

    const activeLink = screen.getByRole('link', { name: 'Sơ đồ' });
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
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(8);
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
});
