import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/customer/LandingPage';
import UserProfilePage from './pages/customer/UserProfilePage';
import VehiclesPage from './pages/customer/VehiclesPage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import MultiLotOverviewPage from './pages/admin/MultiLotOverviewPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import StaffManagementPage from './pages/admin/StaffManagementPage';
import LotAdminDetailPage from './pages/admin/LotAdminDetailPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';
import LoginPage from './pages/customer/LoginPage';
import RegisterPage from './pages/customer/RegisterPage';
import FindParkingPage from './pages/customer/FindParkingPage';
import BookingPage from './pages/customer/BookingPage';
import BookingHistoryPage from './pages/customer/BookingHistoryPage';
import StaffCheckInOutPage from './pages/staff/StaffCheckInOutPage';
import StaffSessionHistoryPage from './pages/staff/StaffSessionHistoryPage';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute';

import { useUserStore } from './stores/useUserStore';
import { Toaster } from 'sonner';

const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

/**
 * Điều hướng trang Lịch sử:
 * - Nếu là Staff: Hiển thị trang lịch sử xe vào ra (StaffSessionHistoryPage).
 * - Nếu là Khách hàng / Admin: Hiển thị lịch sử đặt chỗ cá nhân (BookingHistoryPage).
 */
const HistoryRoute: React.FC = () => {
  const { role } = useUserStore();
  if (role === 'staff') {
    return <StaffSessionHistoryPage />;
  }
  return <BookingHistoryPage />;
};

/**
 * Route khởi động cho trang gốc (/):
 * - Nếu là Admin / Manager đã đăng nhập: Chuyển hướng trực tiếp vào trang chủ quản trị (/admin - Tổng quan hệ thống).
 * - Nếu là Staff đã đăng nhập: Chuyển hướng trực tiếp vào trang Check-in / Check-out (/check-in-out).
 * - Khách vãng lai hoặc khách hàng: Hiển thị LandingPage giới thiệu dịch vụ.
 */
const StartupRoute: React.FC = () => {
  const { isLoggedIn, role } = useUserStore();
  if (isLoggedIn && (role === 'admin' || role === 'manager')) {
    return <Navigate to="/admin" replace />;
  }
  if (isLoggedIn && role === 'staff') {
    return <Navigate to="/check-in-out" replace />;
  }
  return <LandingPage />;
};

// Cấu hình Router:
// - Bên ngoài (Public): LandingPage (/, /landing)
// - Xác thực (Auth): /login, /register, /forgot-password (chỉ khi chưa đăng nhập)
// - Nhân viên (Staff): Chỉ truy cập trang Check-in / Check-out (/check-in-out)
// - Bên trong (Protected): Bắt buộc phải đăng nhập mới truy cập được (/lots, /profile, /admin)
function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" closeButton />
      <Suspense fallback={
        <div className="w-screen h-screen flex items-center justify-center bg-[#080d0c] text-slate-300">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-[#00E676] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải SPACEIN...</span>
          </div>
        </div>
      }>
        <Routes>
          {/* Public Landing Pages (Bên ngoài) */}
          <Route path="/" element={<StartupRoute />} />
          <Route path="/landing" element={<StartupRoute />} />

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
          <Route path="/forgot-password" element={<LoginPage initialMode="forgot" />} />

          {/* Trang dành cho Staff: Check-in / Check-out & Lịch sử */}
          <Route
            path="/check-in-out"
            element={
              <ProtectedRoute allowedRoles={['staff', 'manager', 'admin']}>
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

          {/* Customer & Guest Routes (Staff bị chặn và tự động điều hướng về /check-in-out) */}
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
                <Navigate to="/find" replace />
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
              <ProtectedRoute allowedRoles={['admin', 'user']}>
                <BookingPage />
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
              <ProtectedRoute allowedRoles={['admin', 'manager', 'user']}>
                <UserProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vehicles"
            element={
              <ProtectedRoute allowedRoles={['user', 'manager']}>
                <VehiclesPage />
              </ProtectedRoute>
            }
          />
          <Route path="/cars" element={<Navigate to="/vehicles" replace />} />

          {/* Protected Admin Routes (Bắt buộc đăng nhập & yêu cầu quyền quản trị) */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager']}>
                <MultiLotOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/lots"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager']}>
                <LotManagementPage />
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
            path="/admin/lots/:lotId"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager']}>
                <LotAdminDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/layout-editor"
            element={
              <ProtectedRoute allowedRoles={['admin', 'manager']}>
                <LotLayoutEditorPage />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
