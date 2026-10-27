import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/customer/LandingPage';
import UserProfilePage from './pages/customer/UserProfilePage';
import VehiclesPage from './pages/customer/VehiclesPage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import AdminLotsPage from './pages/admin/AdminLotsPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import ManagerDashboardPage from './pages/manager/ManagerDashboardPage';
import ManagerPricingPage from './pages/manager/ManagerPricingPage';
import LotAdminDetailPage from './pages/admin/LotAdminDetailPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';
import UserManagementPage from './pages/admin/UserManagementPage';
import LoginPage from './pages/customer/LoginPage';
import RegisterPage from './pages/customer/RegisterPage';
import FindParkingPage from './pages/customer/FindParkingPage';
import BookingPage from './pages/customer/BookingPage';
import BookingHistoryPage from './pages/customer/BookingHistoryPage';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute';

import { useUserStore, homePathForRole } from './stores/useUserStore';

const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

/**
 * Route khởi động cho trang gốc (/):
 * - Admin đã đăng nhập → /admin; Manager (chủ bãi) → /manager (dashboard).
 * - Khách vãng lai hoặc khách hàng: Hiển thị LandingPage giới thiệu dịch vụ.
 */
const StartupRoute: React.FC = () => {
  const { isLoggedIn, role } = useUserStore();
  if (isLoggedIn && (role === 'admin' || role === 'manager')) {
    return <Navigate to={homePathForRole(role)} replace />;
  }
  return <LandingPage />;
};

// Cấu hình Router:
// - Bên ngoài (Public): LandingPage (/, /landing)
// - Xác thực (Auth): /login, /register, /forgot-password (chỉ khi chưa đăng nhập)
// - Bên trong (Protected): Bắt buộc phải đăng nhập mới truy cập được (/lots, /profile, /admin)
function App() {
  return (
    <BrowserRouter>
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
          <Route path="/forgot-password" element={<LoginPage initialMode="forgot" />} />

          {/* Customer & Guest Routes (Phân quyền theo vai trò) */}
          <Route
            path="/find"
            element={
              <ProtectedRoute>
                <FindParkingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lots"
            element={
              <ProtectedRoute>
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
              <ProtectedRoute>
                <BookingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <BookingHistoryPage />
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
          <Route path="/cars" element={<Navigate to="/vehicles" replace />} />

          {/* Admin: tạo bãi, giao chủ bãi, ngừng / mở lại (trang quản lý user do màn hình khác) */}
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

          {/* Chủ bãi (Manager): dashboard, bãi của mình, sơ đồ / thông tin / bảng giá */}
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
                <LotManagementPage />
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
            path="/manager/pricing"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <ManagerPricingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/layout-editor"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <LotLayoutEditorPage />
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

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
