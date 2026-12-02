import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, matchPath } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute';

import { useUserStore, homePathForRole, extractRoleFromJwt } from './stores/useUserStore';
import { useParkingLotStore } from './stores/useParkingLotStore';
import { useThemeStore } from './stores/useThemeStore';
import { Toaster } from 'sonner';
import NaviChatbot from './components/landing/NaviChatbot';
import BottomNavigationBar from './components/common/BottomNavigationBar';
import NotificationListener from './components/notifications/NotificationListener';

const LandingPage = lazy(() => import('./pages/customer/LandingPage'));
const CustomerHomePage = lazy(() => import('./pages/customer/CustomerHomePage'));
const UserProfilePage = lazy(() => import('./pages/customer/UserProfilePage'));
const VehiclesPage = lazy(() => import('./pages/customer/VehiclesPage'));
const LotOverviewPage = lazy(() => import('./pages/customer/LotOverviewPage'));
const AdminLotsPage = lazy(() => import('./pages/admin/AdminLotsPage'));
const ManagerLotPage = lazy(() => import('./pages/manager/ManagerLotPage'));
const ManagerDashboardPage = lazy(() => import('./pages/manager/ManagerDashboardPage'));
const ManagerPricingPage = lazy(() => import('./pages/manager/ManagerPricingPage'));
const ManagerPolicyPage = lazy(() => import('./pages/manager/ManagerPolicyPage'));
const ManagerStaffPage = lazy(() => import('./pages/manager/ManagerStaffPage'));
const ManagerShiftsPage = lazy(() => import('./pages/manager/ManagerShiftsPage'));
const AdminPayrollPage = lazy(() => import('./pages/admin/AdminPayrollPage'));
const StaffManagementPage = lazy(() => import('./pages/admin/StaffManagementPage'));
const LotAdminDetailPage = lazy(() => import('./pages/admin/LotAdminDetailPage'));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage'));
const UserManagementPage = lazy(() => import('./pages/admin/UserManagementPage'));
const LoginPage = lazy(() => import('./pages/customer/LoginPage'));
const RegisterPage = lazy(() => import('./pages/customer/RegisterPage'));
const FindParkingPage = lazy(() => import('./pages/customer/FindParkingPage'));
const BookingPage = lazy(() => import('./pages/customer/BookingPage'));
const BookingsPage = lazy(() => import('./pages/customer/BookingsPage'));
const MonthlySubscriptionsPage = lazy(() => import('./pages/customer/MonthlySubscriptionsPage'));
const StaffCheckInOutPage = lazy(() => import('./pages/staff/StaffCheckInOutPage'));
const StaffSessionHistoryPage = lazy(() => import('./pages/staff/StaffSessionHistoryPage'));
const StaffReservationsPage = lazy(() => import('./pages/staff/StaffReservationsPage'));
const StaffLotMapPage = lazy(() => import('./pages/staff/StaffLotMapPage'));
const StaffShiftsPage = lazy(() => import('./pages/staff/StaffShiftsPage'));
const StaffRequestsPage = lazy(() => import('./pages/staff/StaffRequestsPage'));
const VneidCallbackPage = lazy(() => import('./pages/customer/VneidCallbackPage'));
const VnpayReturnPage = lazy(() => import('./pages/customer/VnpayReturnPage'));
const PayosReturnPage = lazy(() => import('./pages/customer/PayosReturnPage'));
const WalletPage = lazy(() => import('./pages/customer/wallet/WalletPage'));
const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

/**
 * Điều hướng trang Lịch sử:
 * - Nếu là Staff: Hiển thị trang lịch sử xe vào ra (StaffSessionHistoryPage).
 * - Nếu là Khách hàng / Admin: chuyển sang trang đơn đặt chỗ (/bookings).
 */
const HistoryRoute: React.FC = () => {
  const { role } = useUserStore();
  if (role === 'staff') {
    return <StaffSessionHistoryPage />;
  }
  return <Navigate to="/bookings" replace />;
};

const LotsIndexRoute: React.FC = () => {
  const rememberedLotPath = useParkingLotStore((s) => s.rememberedLotPath);
  return <Navigate to={rememberedLotPath || '/find'} replace />;
};

const LegacyLayoutEditorRedirect: React.FC = () => {
  const { search } = useLocation();
  return <Navigate to={`/manager/lots${search}`} replace />;
};

/**
 * Route khởi động cho trang gốc (/):
 * - Admin đã đăng nhập → /admin; Manager (chủ bãi) → /manager (dashboard); Staff → /check-in-out.
 * - Khách hàng: trang chủ đặt chỗ. Khách vãng lai: trang giới thiệu dịch vụ.
 */
const StartupRoute: React.FC = () => {
  const { isLoggedIn, role, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? role) : 'guest';
  if (isLoggedIn && (effectiveRole === 'admin' || effectiveRole === 'manager')) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }
  if (isLoggedIn && effectiveRole === 'staff') {
    return <Navigate to="/check-in-out" replace />;
  }
  return effectiveRole === 'user' ? <CustomerHomePage /> : <LandingPage />;
};

// Navi is mounted once for every customer/guest page so the chat survives navigation; management areas and staff/admin/manager accounts never see it.
const NAVI_HIDDEN_PREFIXES = ['/admin', '/manager', '/check-in-out', '/staff'];
const NAVI_HIDDEN_ROLES = ['admin', 'manager', 'staff'];

export const GlobalNavi: React.FC = () => {
  const { pathname } = useLocation();
  const { isLoggedIn, role, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? role) : 'guest';
  if (NAVI_HIDDEN_ROLES.includes(effectiveRole)) return null;
  if (NAVI_HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  const isLandingPage = pathname === '/landing' || (pathname === '/' && effectiveRole !== 'user');
  return <NaviChatbot launcherLifted={!!matchPath('/lots/:lotId', pathname)} forceLightTheme={isLandingPage} />;
};

export const AppRoutes: React.FC = () => (
  <Routes>
    {/* Public Landing Pages (Bên ngoài) */}
    <Route path="/" element={<StartupRoute />} />
    <Route path="/landing" element={<LandingPage />} />

    {/* Authentication Pages (Chỉ dành cho người chưa đăng nhập) */}
    <Route
      path="/login"
      element={
        <PublicOnlyRoute>
          <LoginPage />
        </PublicOnlyRoute>
      }
    />
    <Route
      path="/register"
      element={
        <PublicOnlyRoute>
          <RegisterPage />
        </PublicOnlyRoute>
      }
    />
    <Route path="/auth" element={<Navigate to="/login" replace />} />
    {/* VNeID returns here for sign-in and for linking from the profile (already signed in) */}
    <Route path="/auth/vneid/callback" element={<VneidCallbackPage />} />
    {/* VNPay & PayOS Gateway Callback Return URLs */}
    <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
    <Route path="/payment/payos-return" element={<PayosReturnPage />} />
    <Route path="/payment/payos_return" element={<PayosReturnPage />} />
    <Route path="/forgot-password" element={<LoginPage initialMode="forgot" />} />

    {/* Trang dành cho Staff: Check-in / Check-out & Lịch sử */}
    <Route
      path="/check-in-out"
      element={
        <ProtectedRoute allowedRoles={['staff']}>
          <StaffCheckInOutPage />
        </ProtectedRoute>
      }
    />
    <Route path="/staff/check-in" element={<Navigate to="/check-in-out" replace />} />
    <Route
      path="/staff/history"
      element={
        <ProtectedRoute allowedRoles={['staff', 'manager', 'admin']}>
          <StaffSessionHistoryPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/staff/reservations"
      element={
        <ProtectedRoute allowedRoles={['staff']}>
          <StaffReservationsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/staff/map"
      element={
        <ProtectedRoute allowedRoles={['staff', 'manager', 'admin']}>
          <StaffLotMapPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/staff/shifts"
      element={
        <ProtectedRoute allowedRoles={['staff']}>
          <StaffShiftsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/staff/requests"
      element={
        <ProtectedRoute allowedRoles={['staff']}>
          <StaffRequestsPage />
        </ProtectedRoute>
      }
    />

    {/* Customer & Guest Routes (Phân quyền theo vai trò) */}
    <Route
      path="/find"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
          <FindParkingPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/lots"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
          <LotsIndexRoute />
        </ProtectedRoute>
      }
    />
    <Route
      path="/lots/:lotId"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
          <LotOverviewPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/lots/:lotId/map"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
          <Lot3DViewerPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/booking"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
          <BookingPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/bookings"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user']}>
          <BookingsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/subscriptions"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user']}>
          <MonthlySubscriptionsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/history"
      element={
        <ProtectedRoute allowedRoles={['admin', 'user', 'staff', 'manager']}>
          <HistoryRoute />
        </ProtectedRoute>
      }
    />
    <Route
      path="/profile"
      element={
        <ProtectedRoute allowedRoles={['admin', 'manager', 'staff', 'user']}>
          <UserProfilePage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/vehicles"
      element={
        <ProtectedRoute allowedRoles={['user', 'manager', 'staff']}>
          <VehiclesPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/wallet"
      element={
        <ProtectedRoute allowedRoles={['admin', 'manager', 'user']}>
          <WalletPage />
        </ProtectedRoute>
      }
    />
    <Route path="/cars" element={<Navigate to="/vehicles" replace />} />

    {/* Admin: tạo bãi, giao chủ bãi, ngừng / mở lại, quản lý nhân sự, quản lý tài khoản (chỉ dành riêng cho Admin) */}
    <Route
      path="/admin"
      element={
        <ProtectedRoute allowedRoles={['admin']}>
          <Navigate to="/admin/lots" replace />
        </ProtectedRoute>
      }
    />
    <Route
      path="/admin/lots"
      element={
        <ProtectedRoute allowedRoles={['admin']}>
          <AdminLotsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/admin/staff"
      element={
        <ProtectedRoute allowedRoles={['admin', 'manager']}>
          <StaffManagementPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/admin/users"
      element={
        <ProtectedRoute allowedRoles={['admin']}>
          <UserManagementPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/admin/payroll"
      element={
        <ProtectedRoute allowedRoles={['admin']}>
          <AdminPayrollPage />
        </ProtectedRoute>
      }
    />
    <Route path="/admin/audit-logs" element={<ProtectedRoute allowedRoles={['admin']}><AuditLogPage /></ProtectedRoute>} />
    <Route path="/manager/audit-logs" element={<ProtectedRoute allowedRoles={['manager']}><AuditLogPage /></ProtectedRoute>} />
    <Route
      path="/admin/*"
      element={
        <ProtectedRoute allowedRoles={['admin']}>
          <Navigate to="/admin/lots" replace />
        </ProtectedRoute>
      }
    />

    {/* Chủ bãi (Manager): dashboard, bãi của mình, sơ đồ / thông tin / bảng giá (chỉ dành riêng cho Manager) */}
    <Route
      path="/manager"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerDashboardPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/lots"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerLotPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/lots/:lotId"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <LotAdminDetailPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/staff"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerStaffPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/shifts"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerShiftsPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/pricing"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerPricingPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/policy"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <ManagerPolicyPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/layout-editor"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <LegacyLayoutEditorRedirect />
        </ProtectedRoute>
      }
    />
    <Route
      path="/manager/*"
      element={
        <ProtectedRoute allowedRoles={['manager']}>
          <Navigate to="/manager" replace />
        </ProtectedRoute>
      }
    />

    {/* Fallback */}
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

// Cấu hình Router:
// - Bên ngoài (Public): LandingPage (/, /landing)
// - Xác thực (Auth): /login, /register, /forgot-password (chỉ khi chưa đăng nhập)
// - Nhân viên (Staff): Truy cập trang Check-in / Check-out (/check-in-out)
// - Bên trong (Protected): Bắt buộc phải đăng nhập mới truy cập được (/lots, /profile, /admin, /manager)
function App() {
  const theme = useThemeStore((s) => s.theme);
  return (
    <BrowserRouter>
      <Toaster
        theme={theme}
        richColors
        position="top-right"
        closeButton
        containerAriaLabel="Thông báo"
      />
      <NotificationListener />
      <Suspense fallback={
        <div className="w-screen h-screen flex items-center justify-center bg-[var(--bg-page)] text-[var(--text-muted)]">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải SPACEIN...</span>
          </div>
        </div>
      }>
        <AppRoutes />
      </Suspense>
      <GlobalNavi />
      <BottomNavigationBar />
    </BrowserRouter>
  );
}

export default App;
