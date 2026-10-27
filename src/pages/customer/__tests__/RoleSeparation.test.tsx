import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import UserProfilePage from '@/pages/customer/UserProfilePage';
import VehiclesPage from '@/pages/customer/VehiclesPage';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useUserStore, getRoleHome } from '@/stores/useUserStore';

const renderWithRouter = (ui: React.ReactElement) => {
  return render(<BrowserRouter>{ui}</BrowserRouter>);
};

describe('Role Separation for Page Functions', () => {
  beforeEach(() => {
    localStorage.clear();
    useUserStore.getState().logout();
  });

  describe('UserProfilePage Role Permissions', () => {
    it('shows full customer tabs & debt card for user/customer role', () => {
      useUserStore.getState().login({
        userId: 'U-01',
        name: 'Nguyễn Văn A',
        email: 'user@spacein.vn',
        role: 'user',
      });

      renderWithRouter(<UserProfilePage />);

      expect(screen.getAllByText(/Thông tin cá nhân & Bảo mật/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Quản lý xe & Đăng ký biển số/i)).toBeDefined();
      expect(screen.getByText(/Giao dịch & Hóa đơn/i)).toBeDefined();
      expect(screen.getByText(/Trung tâm thông báo/i)).toBeDefined();
      expect(screen.getByText(/Quyền riêng tư & Dữ liệu/i)).toBeDefined();
      expect(screen.getByText(/Hỗ trợ 24\/7/i)).toBeDefined();
      expect(screen.getByText(/Công nợ quá hạn/i)).toBeDefined();
    });

    it('hides transactions, privacy, and debt card for manager role', () => {
      useUserStore.getState().login({
        userId: 'M-01',
        name: 'Quản Lý Trần',
        email: 'manager@spacein.vn',
        role: 'manager',
      });

      renderWithRouter(<UserProfilePage />);

      expect(screen.getAllByText(/Thông tin cá nhân & Bảo mật/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Quản lý xe & Duyệt eKYC/i)).toBeDefined();
      expect(screen.getByText(/Trung tâm thông báo/i)).toBeDefined();
      expect(screen.getByText(/Hỗ trợ 24\/7/i)).toBeDefined();

      // Transactions, Privacy, and Debt card MUST be hidden
      expect(screen.queryByText(/Giao dịch & Hóa đơn/i)).toBeNull();
      expect(screen.queryByText(/Quyền riêng tư & Dữ liệu/i)).toBeNull();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('hides transactions, privacy, and debt card for staff role', () => {
      useUserStore.getState().login({
        userId: 'S-01',
        name: 'Nhân Viên Lê',
        email: 'staff@spacein.vn',
        role: 'staff',
      });

      renderWithRouter(<UserProfilePage />);

      expect(screen.getAllByText(/Thông tin cá nhân & Bảo mật/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Tra cứu xe trong bãi/i)).toBeDefined();
      expect(screen.getByText(/Trung tâm thông báo/i)).toBeDefined();
      expect(screen.getByText(/Hỗ trợ 24\/7/i)).toBeDefined();

      // Transactions, Privacy, and Debt card MUST be hidden
      expect(screen.queryByText(/Giao dịch & Hóa đơn/i)).toBeNull();
      expect(screen.queryByText(/Quyền riêng tư & Dữ liệu/i)).toBeNull();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('shows only profile & security for admin, hiding vehicle, transactions, notifications, privacy, support and debt card', () => {
      useUserStore.getState().login({
        userId: 'A-01',
        name: 'Admin Master',
        role: 'admin',
      });

      renderWithRouter(<UserProfilePage />);

      // Admin only sees their own Profile & Security
      expect(screen.getAllByText(/Thông tin cá nhân & Bảo mật/i).length).toBeGreaterThan(0);

      // All customer/staff/manager items are hidden for admin
      expect(screen.queryByText(/Quản lý xe/i)).toBeNull();
      expect(screen.queryByText(/Giao dịch & Hóa đơn/i)).toBeNull();
      expect(screen.queryByText(/Trung tâm thông báo/i)).toBeNull();
      expect(screen.queryByText(/Quyền riêng tư & Dữ liệu/i)).toBeNull();
      expect(screen.queryByText(/Hỗ trợ 24\/7/i)).toBeNull();
      expect(screen.queryByText(/Tài chính & Thông báo/i)).toBeNull();
      expect(screen.queryByText(/Hệ thống & Hỗ trợ/i)).toBeNull();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('syncs admin header when admin visits user profile page', () => {
      useUserStore.getState().login({
        userId: 'A-01',
        name: 'System Administrator',
        role: 'admin',
      });

      renderWithRouter(<UserProfilePage />);

      // Admin header elements should be rendered
      expect(screen.getByText('ADMIN')).toBeDefined();
      expect(screen.getByText('Tài khoản')).toBeDefined();
      expect(screen.getByText('Quản lý bãi đỗ')).toBeDefined();
      expect(screen.queryByText('Xem & Chỉnh sửa')).toBeNull();

      // Customer navigation tabs should not be rendered
      expect(screen.queryByText('Trang chủ')).toBeNull();
      expect(screen.queryByText('Tìm bãi')).toBeNull();
      expect(screen.queryByText('Đặt chỗ')).toBeNull();
    });
  });

  describe('LotDetailHeader Role Filtering', () => {
    it('shows slot booking, lot finding, and my vehicle for user and admin', () => {
      useUserStore.getState().login({
        userId: 'U-01',
        name: 'User Test',
        role: 'user',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Trang chủ')).toBeDefined();
      expect(screen.getByText('Tìm bãi')).toBeDefined();
      expect(screen.getByText('Đặt chỗ')).toBeDefined();
      expect(screen.getByText('Xe')).toBeDefined();
      expect(screen.getByText('Tôi')).toBeDefined();
    });

    it('shows lot finding for unauthenticated guest, but hides slot booking and my vehicle', () => {
      // User is not logged in -> automatic guest role
      useUserStore.getState().logout();
      expect(useUserStore.getState().role).toBe('guest');
      expect(useUserStore.getState().isLoggedIn).toBe(false);

      renderWithRouter(<LotDetailHeader />);

      // Guest can find lots & view home/profile
      expect(screen.getByText('Trang chủ')).toBeDefined();
      expect(screen.getByText('Tìm bãi')).toBeDefined();
      expect(screen.getByText('Tôi')).toBeDefined();

      // Guest cannot access slot booking or my vehicle from nav
      expect(screen.queryByText('Đặt chỗ')).toBeNull();
      expect(screen.queryByText('Xe')).toBeNull();

      // Guest sees login button
      expect(screen.getByText('Đăng nhập')).toBeDefined();
    });

    it('hides lot finding, slot booking, and my vehicle for staff role', () => {
      useUserStore.getState().login({
        userId: 'S-01',
        name: 'Staff Test',
        role: 'staff',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Soát vé')).toBeDefined();
      expect(screen.queryByText('Tôi')).toBeNull();
      expect(screen.queryByText('Tìm bãi')).toBeNull();
      expect(screen.queryByText('Đặt chỗ')).toBeNull();
      expect(screen.queryByText('Xe')).toBeNull();
    });
    it('hides Xe tab for admin role in header', () => {
      useUserStore.getState().login({
        userId: 'A-01',
        name: 'Admin Test',
        role: 'admin',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Trang chủ')).toBeDefined();
      expect(screen.getByText('Tìm bãi')).toBeDefined();
      expect(screen.getByText('Đặt chỗ')).toBeDefined();
      expect(screen.queryByText('Xe')).toBeNull();
    });
  });

  describe('VehiclesPage Role Views', () => {
    it('renders staff in-lot vehicle lookup view when logged in as staff', () => {
      useUserStore.getState().login({
        userId: 'S-01',
        name: 'Staff An',
        role: 'staff',
      });

      renderWithRouter(<VehiclesPage />);

      expect(screen.getByText(/Chế Độ Nhân Viên Vận Hành/i)).toBeDefined();
      expect(screen.getByPlaceholderText(/Nhập biển số xe cần tra cứu/i)).toBeDefined();
    });

    it('renders manager eKYC approvals view when logged in as manager', () => {
      useUserStore.getState().login({
        userId: 'M-01',
        name: 'Manager B',
        role: 'manager',
      });

      renderWithRouter(<VehiclesPage />);

      expect(screen.getByText(/Chế Độ Quản Lý: Phê Duyệt Hồ Sơ Xe eKYC/i)).toBeDefined();
      expect(screen.getByText(/Hàng Chờ Duyệt Giấy Tờ Xe/i)).toBeDefined();
    });

    it('renders customer vehicle view when logged in as user', () => {
      useUserStore.getState().login({
        userId: 'U-01',
        name: 'User Test',
        role: 'user',
      });

      renderWithRouter(<VehiclesPage />);

      expect(screen.getByText(/Thêm xe đầu tiên ngay/i)).toBeDefined();
    });
  });

  describe('Login Role Redirection & Isolation', () => {
    it('Admin role is never redirected to Staff (/check-in-out) or Customer (/lots/lot-central) pages', () => {
      expect(getRoleHome('admin')).toBe('/admin');
      expect(getRoleHome('admin', '/check-in-out')).toBe('/admin');
      expect(getRoleHome('admin', '/staff/history')).toBe('/admin');
      expect(getRoleHome('admin', '/lots/lot-central')).toBe('/admin');
      expect(getRoleHome('admin', '/find')).toBe('/admin');
      expect(getRoleHome('admin', '/admin/lots')).toBe('/admin/lots');
    });

    it('Staff role is never redirected to Admin (/admin) or Customer (/lots/lot-central) pages', () => {
      expect(getRoleHome('staff')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/admin')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/admin/staff')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/lots/lot-central')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/staff/history')).toBe('/staff/history');
    });
  });
});
