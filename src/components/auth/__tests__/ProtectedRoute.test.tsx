import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute, resolvePostLoginPath } from '../ProtectedRoute';
import { useUserStore } from '@/stores/useUserStore';

describe('ProtectedRoute and PublicOnlyRoute', () => {
  beforeEach(() => {
    useUserStore.getState().logout();
  });

  describe('ProtectedRoute', () => {
    it('should redirect to /login when user is not logged in', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: false });

      // Act
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <div>Secret Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Login Page')).toBeInTheDocument();
      expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument();
    });

    it('should render children when user is logged in without role restrictions', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'customer' });

      // Act
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <div>Secret Dashboard</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Secret Dashboard')).toBeInTheDocument();
    });

    it('should allow unauthenticated guest to access routes when allowedRoles includes guest', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: false, role: 'guest' });

      // Act
      render(
        <MemoryRouter initialEntries={['/public-lot']}>
          <Routes>
            <Route
              path="/public-lot"
              element={
                <ProtectedRoute allowedRoles={['admin', 'user', 'guest']}>
                  <div>Public Parking Lot Overview</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Public Parking Lot Overview')).toBeInTheDocument();
      expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
    });

    it('should redirect to default lot when role is not in allowedRoles', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'customer' });

      // Act
      render(
        <MemoryRouter initialEntries={['/admin-panel']}>
          <Routes>
            <Route
              path="/admin-panel"
              element={
                <ProtectedRoute allowedRoles={['admin', 'manager']}>
                  <div>Admin Management</div>
                </ProtectedRoute>
              }
            />
            <Route path="/find" element={<div>Find Parking View</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Find Parking View')).toBeInTheDocument();
      expect(screen.queryByText('Admin Management')).not.toBeInTheDocument();
    });

    it('should render children when user role matches allowedRoles', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'admin' });

      // Act
      render(
        <MemoryRouter initialEntries={['/admin-panel']}>
          <Routes>
            <Route
              path="/admin-panel"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <div>Admin Management</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Admin Management')).toBeInTheDocument();
    });
  });

  describe('PublicOnlyRoute', () => {
    it('should render children when user is not logged in', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: false });

      // Act
      render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Public Login Form')).toBeInTheDocument();
    });

    it('should redirect away when user is already logged in', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true });

      // Act
      render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/find" element={<div>Redirected Lot</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Redirected Lot')).toBeInTheDocument();
      expect(screen.queryByText('Public Login Form')).not.toBeInTheDocument();
    });

    it('should redirect admin to /admin when admin is already logged in', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'admin' });

      // Act
      render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/admin" element={<div>Admin Home Page</div>} />
            <Route path="/find" element={<div>Redirected Lot</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Admin Home Page')).toBeInTheDocument();
      expect(screen.queryByText('Redirected Lot')).not.toBeInTheDocument();
    });

    it('should ignore root "/" in location state and redirect admin to /admin', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'admin' });

      // Act
      render(
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '/' } } }]}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/admin" element={<div>Admin Home Page</div>} />
            <Route path="/" element={<div>Landing Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert
      expect(screen.getByText('Admin Home Page')).toBeInTheDocument();
    });

    it('should redirect admin directly to /admin even if from is a staff route (/check-in-out)', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: true, role: 'admin' });

      // Act
      render(
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '/check-in-out' } } }]}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/admin" element={<div>Admin Home Page</div>} />
            <Route path="/check-in-out" element={<div>Staff Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert: Admin MUST NOT leak to staff route
      expect(screen.getByText('Admin Home Page')).toBeInTheDocument();
      expect(screen.queryByText('Staff Page')).not.toBeInTheDocument();
    });

    it('should not redirect immediately when user was unauthenticated on mount', () => {
      // Arrange
      useUserStore.setState({ isLoggedIn: false, role: 'guest' });

      // Act
      const { rerender } = render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/admin" element={<div>Admin Home Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // User submits form, store state changes during page life
      act(() => {
        useUserStore.setState({ isLoggedIn: true, role: 'admin' });
      });
      rerender(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Public Login Form</div>
                </PublicOnlyRoute>
              }
            />
            <Route path="/admin" element={<div>Admin Home Page</div>} />
          </Routes>
        </MemoryRouter>
      );

      // Assert: The login form stays intact to let the form finish animation and handle transition
      expect(screen.getByText('Public Login Form')).toBeInTheDocument();
    });
  });

  describe('additional role & post-login redirect guards', () => {
    it('redirects logged-in guest to /login when route requires a specific role', () => {
      useUserStore.setState({ isLoggedIn: true, role: 'guest' });
      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <div>Admin Only</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Page</div>} />
          </Routes>
        </MemoryRouter>
      );
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });

    it('renders children when allowedRoles is empty or guest matches customer', () => {
      useUserStore.setState({ isLoggedIn: true, role: 'user' });
      const { rerender } = render(
        <MemoryRouter initialEntries={['/open']}>
          <Routes>
            <Route
              path="/open"
              element={
                <ProtectedRoute allowedRoles={[]}>
                  <div>Open Content</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );
      expect(screen.getByText('Open Content')).toBeInTheDocument();

      useUserStore.setState({ isLoggedIn: true, role: 'customer' });
      rerender(
        <MemoryRouter initialEntries={['/open']}>
          <Routes>
            <Route
              path="/open"
              element={
                <ProtectedRoute allowedRoles={['guest']}>
                  <div>Customer Allowed As Guest</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );
      expect(screen.getByText('Customer Allowed As Guest')).toBeInTheDocument();
    });

    it('resolvePostLoginPath enforces role isolation across all roles', () => {
      expect(resolvePostLoginPath('user', '/admin/lots')).toBe('/');
      expect(resolvePostLoginPath('user', '/manager/shifts')).toBe('/');
      expect(resolvePostLoginPath('user', '/staff/map')).toBe('/');
      expect(resolvePostLoginPath('user', '/lots/lot-a')).toBe('/');
      expect(resolvePostLoginPath('user', '/check-in-out')).toBe('/');
      expect(resolvePostLoginPath('user', '/profile', '?tab=bookings')).toBe('/profile?tab=bookings');

      expect(resolvePostLoginPath('staff', '/staff/shifts')).toBe('/staff/shifts');
      expect(resolvePostLoginPath('staff', '/check-in-out')).toBe('/check-in-out');
      expect(resolvePostLoginPath('staff', '/find')).toBe('/check-in-out');

      expect(resolvePostLoginPath('manager', '/manager/shifts', '?week=1')).toBe('/manager/shifts?week=1');
      expect(resolvePostLoginPath('manager', '/profile')).toBe('/profile');
      expect(resolvePostLoginPath('manager', '/vehicles')).toBe('/vehicles');
      expect(resolvePostLoginPath('manager', '/find')).toBe('/manager');

      expect(resolvePostLoginPath('admin', '/admin/users', '?page=2')).toBe('/admin/users?page=2');
      expect(resolvePostLoginPath('admin', '/manager/payroll')).toBe('/admin');
      expect(resolvePostLoginPath('admin', '/staff/shifts')).toBe('/admin');
      expect(resolvePostLoginPath('admin', '/vehicles')).toBe('/admin');
      expect(resolvePostLoginPath('admin', '/cars')).toBe('/admin');
    });
  });
});
