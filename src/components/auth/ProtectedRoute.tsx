import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useUserStore, UserRole } from '@/stores/useUserStore';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

/**
 * Route guard: Chỉ cho phép người dùng đã đăng nhập truy cập vào bên trong.
 * Nếu chưa đăng nhập, tự động chuyển hướng về trang /login và lưu lại trang đích.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { isLoggedIn, role } = useUserStore();
  const location = useLocation();

  if (!isLoggedIn) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/lots/lot-central" replace />;
  }

  return <>{children}</>;
};

interface PublicOnlyRouteProps {
  children: React.ReactNode;
}

/**
 * Route guard cho các trang đăng nhập/đăng ký:
 * Nếu đã đăng nhập rồi thì không cần vào lại form login, chuyển hướng thẳng vào bên trong.
 */
export const PublicOnlyRoute: React.FC<PublicOnlyRouteProps> = ({ children }) => {
  const { isLoggedIn } = useUserStore();
  const location = useLocation();

  if (isLoggedIn) {
    const from = (location.state as any)?.from?.pathname || '/lots/lot-central';
    return <Navigate to={from} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
