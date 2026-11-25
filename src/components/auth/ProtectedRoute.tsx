import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  useUserStore,
  UserRole,
  isUserRole,
  isGuestRole,
  homePathForRole,
  extractRoleFromJwt,
} from '@/stores/useUserStore';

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

const IGNORED_POST_LOGIN_PATHS = new Set([
  '/',
  '/landing',
  '/login',
  '/register',
  '/auth',
  '/forgot-password',
]);

/**
 * Xác định đường dẫn điều hướng sau khi đăng nhập thành công:
 * không bao giờ cho phép Manager bị chuyển hướng vào /admin/* hoặc Admin bị chuyển hướng vào /manager/*.
 */
export const resolvePostLoginPath = (role: UserRole, fromPathname?: string | null, search = ''): string => {
  const defaultTarget = homePathForRole(role);
  if (!fromPathname || IGNORED_POST_LOGIN_PATHS.has(fromPathname)) {
    return defaultTarget;
  }
  if (fromPathname.startsWith('/admin') && role !== 'admin') {
    return defaultTarget;
  }
  if (fromPathname.startsWith('/manager') && role !== 'manager') {
    return defaultTarget;
  }
  if (role === 'staff') {
    if (fromPathname.startsWith('/staff') || fromPathname === '/check-in-out') return fromPathname;
    return defaultTarget;
  }
  if (
    role === 'manager' &&
    !fromPathname.startsWith('/manager') &&
    fromPathname !== '/profile' &&
    fromPathname !== '/vehicles'
  ) {
    return defaultTarget;
  }
  if (role === 'admin') {
    if (
      fromPathname.startsWith('/manager') ||
      fromPathname.startsWith('/staff') ||
      fromPathname === '/check-in-out' ||
      fromPathname === '/vehicles' ||
      fromPathname === '/cars'
    ) {
      return defaultTarget;
    }
    return fromPathname + search;
  }
  if (
    role === 'user' &&
    (fromPathname.startsWith('/admin') ||
      fromPathname.startsWith('/manager') ||
      fromPathname.startsWith('/staff') ||
      fromPathname.startsWith('/lots') ||
      fromPathname === '/check-in-out')
  ) {
    return defaultTarget;
  }
  return fromPathname + search;
};

/**
 * Route guard:
 * - Nếu route cho phép 'guest', khách vãng lai (chưa đăng nhập) được truy cập các tính năng cơ bản.
 * - Nếu route bắt buộc đăng nhập và người dùng chưa đăng nhập, tự động chuyển hướng về trang /login.
 * - Nếu người dùng đã đăng nhập nhưng không đủ quyền (ưu tiên kiểm tra claim role từ JWT accessToken),
 *   điều hướng về trang chủ tương ứng của vai trò.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { isLoggedIn, role, accessToken } = useUserStore();
  const location = useLocation();

  const jwtRole = isLoggedIn ? extractRoleFromJwt(accessToken) : null;
  const effectiveRole: UserRole = isLoggedIn ? (jwtRole ?? role) : 'guest';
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
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  return <>{children}</>;
};

interface PublicOnlyRouteProps {
  children: React.ReactNode;
}

/**
 * Route guard cho các trang đăng nhập/đăng ký:
 * Nếu đã đăng nhập rồi thì không cần vào lại form login, chuyển hướng thẳng vào bên trong.
 * Admin -> /admin, Manager -> /manager, Staff -> /check-in-out, User -> /
 */
export const PublicOnlyRoute: React.FC<PublicOnlyRouteProps> = ({ children }) => {
  const { isLoggedIn, role, accessToken } = useUserStore();
  const location = useLocation();

  const wasLoggedInOnMount = React.useRef(isLoggedIn);

  if (wasLoggedInOnMount.current && isLoggedIn) {
    const effectiveRole: UserRole = extractRoleFromJwt(accessToken) ?? role;
    const from = (location.state as { from?: Pick<Location, 'pathname' | 'search'> } | null)?.from;
    const target = resolvePostLoginPath(effectiveRole, from?.pathname, from?.search);
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};
