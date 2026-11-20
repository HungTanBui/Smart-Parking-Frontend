import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router-dom';
import UserProfilePage from '@/pages/customer/UserProfilePage';
import VehiclesPage from '@/pages/customer/VehiclesPage';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useUserStore } from '@/stores/useUserStore';
import { bookingService } from '@/services/api/booking.service';

const renderWithRouter = (ui: React.ReactElement) => {
  return render(<BrowserRouter>{ui}</BrowserRouter>);
};

const ProfileLocation = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="profile-location">{pathname}{search}</output>;
};

describe('Role Separation for Page Functions', () => {
  beforeEach(() => {
    localStorage.clear();
    useUserStore.getState().logout();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('UserProfilePage Role Permissions', () => {
    it('shows full customer tabs for user/customer role', () => {
      useUserStore.getState().login({
        userId: 'U-01',
        name: 'Nguyễn Văn A',
        email: 'user@spacein.vn',
        role: 'user',
      });

      renderWithRouter(<UserProfilePage />);

      expect(screen.getAllByText(/Thông tin cá nhân & Bảo mật/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Quản lý xe & Đăng ký biển số/i)).toBeDefined();
      expect(screen.getByRole('button', { name: 'Lịch sử đặt chỗ' })).toBeInTheDocument();
      expect(screen.getByText(/Trung tâm thông báo/i)).toBeDefined();
      expect(screen.getByText(/Quyền riêng tư & Dữ liệu/i)).toBeDefined();
      expect(screen.getByText(/Hỗ trợ 24\/7/i)).toBeDefined();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('opens the booking list inside customer settings', async () => {
      useUserStore.getState().login({ userId: 'U-01', name: 'Nguyễn Văn A', role: 'user' });
      const getMyBookings = vi.spyOn(bookingService, 'getMyBookings')
        .mockResolvedValue({ items: [], totalCount: 0, totalPages: 0, page: 1, pageSize: 10 });
      render(
        <MemoryRouter initialEntries={['/profile']}>
          <UserProfilePage />
          <ProfileLocation />
        </MemoryRouter>
      );

      const history = screen.getByRole('button', { name: 'Lịch sử đặt chỗ' });
      fireEvent.click(history);
      expect(history).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('heading', { name: 'Hồ sơ & Cài đặt' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Lịch sử đặt chỗ' })).toBeInTheDocument();
      expect(screen.getByTestId('profile-location')).toHaveTextContent('/profile?tab=bookings');
      expect(await screen.findByText('Bạn chưa có yêu cầu đặt chỗ đỗ xe nào trên hệ thống.')).toBeInTheDocument();
      expect(getMyBookings).toHaveBeenCalledOnce();
    });

    it('uses the selected settings title to label the content region', () => {
      useUserStore.getState().login({ userId: 'U-01', name: 'Nguyễn Văn A', role: 'user' });
      render(<MemoryRouter initialEntries={['/profile']}><UserProfilePage /></MemoryRouter>);

      const initialHeading = screen.getByRole('heading', { name: 'Thông tin cá nhân & Bảo mật', level: 2 });
      for (const [menuLabel, title] of [
        ['Quyền riêng tư & Dữ liệu', 'Quyền riêng tư & Dữ liệu'],
        ['Hỗ trợ 24/7', 'Hỗ trợ khách hàng'],
        ['Trung tâm thông báo', 'Trung tâm thông báo'],
      ]) {
        fireEvent.click(screen.getByRole('button', { name: new RegExp(menuLabel) }));
        expect(screen.getByRole('heading', { name: title, level: 2 })).toBe(initialHeading);
        expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
      }
    });

    it('hides booking history, privacy, and debt card for manager role', () => {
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

      expect(screen.queryByRole('button', { name: 'Lịch sử đặt chỗ' })).toBeNull();
      expect(screen.queryByText(/Quyền riêng tư & Dữ liệu/i)).toBeNull();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('hides booking history, privacy, and debt card for staff role', () => {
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

      expect(screen.queryByRole('button', { name: 'Lịch sử đặt chỗ' })).toBeNull();
      expect(screen.queryByText(/Quyền riêng tư & Dữ liệu/i)).toBeNull();
      expect(screen.queryByText(/Công nợ quá hạn/i)).toBeNull();
    });

    it('shows only profile & security for admin', () => {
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
      expect(screen.queryByRole('button', { name: 'Lịch sử đặt chỗ' })).toBeNull();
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
    it('shows lot finding and my vehicle (without booking tab) for user', () => {
      useUserStore.getState().login({
        userId: 'U-01',
        name: 'User Test',
        role: 'user',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Trang chủ')).toBeDefined();
      expect(screen.getByText('Tìm bãi')).toBeDefined();
      expect(screen.queryByText('Đặt chỗ')).toBeNull();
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

    it('shows the staff reservation roster instead of customer navigation', () => {
      useUserStore.getState().login({
        userId: 'S-01',
        name: 'Staff Test',
        role: 'staff',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Soát vé')).toBeDefined();
      expect(screen.queryByText('Tôi')).toBeNull();
      expect(screen.queryByText('Tìm bãi')).toBeNull();
      expect(screen.getByRole('button', { name: 'Đặt chỗ' }).getAttribute('data-tab-id')).toBe('reservations');
      expect(screen.queryByText('Xe')).toBeNull();
    });
    it('hides Xe and Đặt chỗ tabs for admin role in header', () => {
      useUserStore.getState().login({
        userId: 'A-01',
        name: 'Admin Test',
        role: 'admin',
      });

      renderWithRouter(<LotDetailHeader />);

      expect(screen.getByText('Trang chủ')).toBeDefined();
      expect(screen.getByText('Tìm bãi')).toBeDefined();
      expect(screen.queryByText('Đặt chỗ')).toBeNull();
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
});
