import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useUserStore, UserRole, isUserRole, isGuestRole, getRoleHome } from '@/stores/useUserStore';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const isRoleAllowed = (currentRole: UserRole, allowedRoles?: UserRole[]): boolean => {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.some((r) => {
    if (r === currentRole) return true;
    if (isUserRole(r) && isUserRole(currentRole)) return true;
    if (isGuestRole(r) && isGuestRole(currentRole)) return true;
    return false;
  });
};

/**
 * Route guard:
 * - Nếu route cho phép 'guest', khách vãng lai (chưa đăng nhập) được truy cập các tính năng cơ bản.
 * - Nếu route bắt buộc đăng nhập và người dùng chưa đăng nhập, tự động chuyển hướng về trang /login.
 * - Nếu người dùng đã đăng nhập nhưng không đủ quyền, điều hướng về trang chủ tương ứng của vai trò.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { isLoggedIn, role } = useUserStore();
  const location = useLocation();

  const effectiveRole: UserRole = isLoggedIn ? role : 'guest';
  const allowsGuest = allowedRoles?.some((r) => isGuestRole(r)) ?? false;

  // Nếu route KHÔNG cho phép guest và người dùng chưa đăng nhập -> chuyển hướng về /login
  if (!isLoggedIn && !allowsGuest) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Ràng buộc vai trò cụ thể
  if (allowedRoles && !isRoleAllowed(effectiveRole, allowedRoles)) {
    if (effectiveRole === 'guest') {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }
    const fallback = getRoleHome(effectiveRole);
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};

interface PublicOnlyRouteProps {
  children: React.ReactNode;
}

/**
 * Route guard cho các trang đăng nhập/đăng ký:
 * Nếu đã đăng nhập rồi thì không cần vào lại form login, chuyển hướng thẳng vào bên trong.
 * Admin/Manager -> /admin, Staff -> /check-in-out, User -> /lots/lot-central
 */
export const PublicOnlyRoute: React.FC<PublicOnlyRouteProps> = ({ children }) => {
  const { isLoggedIn, role } = useUserStore();
  const location = useLocation();

  // Kiểm tra xem người dùng đã đăng nhập trước khi vào trang này hay chưa.
  // Nếu đã đăng nhập từ trước -> chuyển hướng ngay.
  // Nếu chưa đăng nhập (đang thực hiện đăng nhập trong form) -> không cướp quyền điều hướng để tránh flash giao diện.
  const wasLoggedInOnMount = React.useRef(isLoggedIn);

  if (wasLoggedInOnMount.current && isLoggedIn) {
    const from = (location.state as any)?.from?.pathname;
    const target = getRoleHome(role, from);
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
