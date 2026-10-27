import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/customer/LandingPage';
import UserProfilePage from './pages/customer/UserProfilePage';
import VehiclesPage from './pages/customer/VehiclesPage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import MultiLotOverviewPage from './pages/admin/MultiLotOverviewPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import LotAdminDetailPage from './pages/admin/LotAdminDetailPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';
import UserManagementPage from './pages/admin/UserManagementPage';
import LoginPage from './pages/customer/LoginPage';
import RegisterPage from './pages/customer/RegisterPage';
import FindParkingPage from './pages/customer/FindParkingPage';
import BookingPage from './pages/customer/BookingPage';
import BookingHistoryPage from './pages/customer/BookingHistoryPage';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute';

import { useUserStore } from './stores/useUserStore';

const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

/**
 * Route khởi động cho trang gốc (/):
 * - Nếu là Admin / Manager đã đăng nhập: Chuyển hướng trực tiếp vào trang chủ quản trị (/admin - Tổng quan hệ thống).
 * - Khách vãng lai hoặc khách hàng: Hiển thị LandingPage giới thiệu dịch vụ.
 */
const StartupRoute: React.FC = () => {
  const { isLoggedIn, role } = useUserStore();
  if (isLoggedIn && (role === 'admin' || role === 'manager')) {
    return <Navigate to="/admin" replace />;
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
