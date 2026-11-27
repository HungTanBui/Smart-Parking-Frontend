import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  UserCheck,
  User,
  Users,
  Menu,
  X,
} from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useUserStore, ROLE_LABELS, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

type AdminTab = 'overview' | 'lots' | 'staff' | 'shifts' | 'layout-editor' | 'pricing' | 'policy' | 'design-import' | 'users' | 'payroll' | 'profile' | 'audit-logs';

interface AdminHeaderProps {
  activeTab?: AdminTab;
}

// Admin: quản lý bãi đỗ, nhân sự & quản lý tài khoản người dùng. Manager (chủ bãi): dashboard, bãi của mình, sơ đồ, bảng giá.
const ADMIN_NAV = [
  { id: 'lots' as const, label: 'Quản lý bãi đỗ', path: '/admin/lots' },
  { id: 'staff' as const, label: 'Nhân sự', path: '/admin/staff' },
  { id: 'users' as const, label: 'Tài khoản', path: '/admin/users' },
  { id: 'payroll' as const, label: 'Lương', path: '/admin/payroll' },
  { id: 'audit-logs' as const, label: 'Nhật ký', path: '/admin/audit-logs' },
  { id: 'profile' as const, label: 'Hồ sơ của tôi', path: '/profile' },
];

const MANAGER_NAV = [
  { id: 'overview' as const, label: 'Tổng quan', path: '/manager' },
  { id: 'lots' as const, label: 'Bãi đỗ', path: '/manager/lots' },
  { id: 'layout-editor' as const, label: 'Sơ đồ', path: '/manager/layout-editor' },
  { id: 'pricing' as const, label: 'Bảng giá', path: '/manager/pricing' },
  { id: 'policy' as const, label: 'Chính sách', path: '/manager/policy' },
  { id: 'staff' as const, label: 'Nhân viên', path: '/manager/staff' },
  { id: 'shifts' as const, label: 'Ca làm', path: '/manager/shifts' },
  { id: 'audit-logs' as const, label: 'Nhật ký', path: '/manager/audit-logs' },
];

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Cache the last tab indicator rect to enable seamless transition animation across route navigations
let lastAdminTabRect: { left: number; width: number } | null = null;

export const AdminHeader: React.FC<AdminHeaderProps> = ({ activeTab: propActiveTab }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useThemeStore();
  const { userName, role: storeRole, accessToken, avatarUrl, isLoggedIn, fetchProfile, logout } = useUserStore();
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoggedIn) {
      fetchProfile();
    }
  }, [isLoggedIn, fetchProfile]);

  // Automatically determine active tab if not explicitly given
  const currentTab =
    propActiveTab === 'design-import'
      ? 'layout-editor'
      : propActiveTab !== undefined
        ? propActiveTab
        : location.pathname.includes('/audit-logs')
          ? 'audit-logs'
        : location.pathname.includes('/layout-editor') || location.pathname.includes('/design-import')
          ? 'layout-editor'
          : location.pathname.includes('/pricing')
            ? 'pricing'
            : location.pathname.includes('/manager/policy')
              ? 'policy'
            : location.pathname.includes('/admin/staff') || location.pathname.includes('/manager/staff')
              ? 'staff'
              : location.pathname.includes('/manager/shifts')
                ? 'shifts'
              : location.pathname.includes('/admin/payroll')
                ? 'payroll'
              : location.pathname.includes('/admin/users')
                ? 'users'
                : location.pathname.includes('/profile')
                  ? 'profile'
                  : location.pathname.includes('/lots')
                    ? 'lots'
                    : 'overview';

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false);
      }
      if (headerRef.current && !headerRef.current.contains(target)) {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isAdmin = role === 'admin';
  const isManager = role === 'manager';
  const navItems: { id: AdminTab; label: string; path: string }[] = isAdmin
    ? ADMIN_NAV
    : isManager
      ? MANAGER_NAV
      : [];

  const navRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    opacity: number;
  }>(() => {
    if (lastAdminTabRect) {
      return {
        left: lastAdminTabRect.left,
        width: lastAdminTabRect.width,
        opacity: 1,
      };
    }
    return { left: 0, width: 0, opacity: 0 };
  });
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    const updateIndicator = () => {
      if (!navRef.current) return;
      const activeEl = navRef.current.querySelector<HTMLElement>('[data-active="true"]');
      if (activeEl) {
        const nextRect = {
          left: activeEl.offsetLeft,
          width: activeEl.offsetWidth,
        };
        lastAdminTabRect = nextRect;
        setIndicatorStyle((prev) => {
          if (
            prev.left === nextRect.left &&
            prev.width === nextRect.width &&
            prev.opacity === 1
          ) {
            return prev;
          }
          return { ...nextRect, opacity: 1 };
        });
      } else {
        setIndicatorStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      }
    };

    updateIndicator();
    const timer = requestAnimationFrame(() => {
      setHasMounted(true);
    });

    window.addEventListener('resize', updateIndicator);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [currentTab, navItems.length]);


  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-40 h-15 px-4 flex items-center justify-between gap-4 border-b border-[var(--border-main)] bg-[var(--bg-surface)] select-none shrink-0 transition-colors font-['Be_Vietnam_Pro',sans-serif] ${isManager ? 'lg:px-6 xl:px-10' : 'md:px-10'}`}
    >
      {/* 1. Left: SPACEIN Brand (synced with LotDetailHeader) */}
      <div className="flex items-center gap-3 shrink-0">
        <Link
          to={homePathForRole(role)}
          className="flex items-center group shrink-0"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-3.5 sm:h-4 w-auto object-contain transition-transform"
          />
        </Link>
      </div>

      {/* 2. Center: Single-line Navigation Tabs matching LotDetailHeader (normal flex flow prevents wrapping) */}
      <nav
        aria-label="Điều hướng chính"
        className={`hidden flex-1 min-w-0 items-center justify-center ${isManager ? 'md:flex' : 'lg:flex'}`}
      >
        <div
          ref={navRef}
          className="relative flex items-center gap-4 xl:gap-7 max-w-full overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <Link
                key={item.id}
                data-tab-id={item.id}
                data-active={isActive ? 'true' : undefined}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                title={item.label}
                to={item.path}
                className={`relative py-1 text-xs sm:text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors flex flex-col items-center cursor-pointer ${
                  isActive
                    ? 'text-[var(--text-main)] font-bold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}

          {/* Thanh màu xanh có animation chuyển đổi mượt mà giữa các tab (đồng bộ LotDetailHeader) */}
          <span
            data-testid="admin-header-tab-indicator"
            className="absolute bottom-0 h-[2.5px] bg-[var(--primary)] rounded-full pointer-events-none"
            style={{
              transform: `translateX(${indicatorStyle.left}px)`,
              width: `${indicatorStyle.width}px`,
              opacity: indicatorStyle.opacity,
              transition: hasMounted
                ? 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1), width 300ms cubic-bezier(0.4, 0, 0.2, 1), opacity 150ms ease'
                : 'opacity 150ms ease',
            }}
          />
        </div>
      </nav>

      {/* 3. Right: Theme Toggle, Notification Bell, Profile & Mobile Toggle (synced with LotDetailHeader) */}
      <div className="flex items-center gap-3 md:gap-4 shrink-0">
        {/* Theme Toggle Button */}
        <button
          type="button"
          id="btn-admin-theme-toggle"
          onClick={toggleTheme}
          className="p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs cursor-pointer"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? (
            <Sun size={15} className="text-[var(--status-res-text)]" />
          ) : (
            <Moon size={15} className="text-[var(--primary)]" />
          )}
        </button>

        {/* Notifications */}
        <NotificationBell />

        {/* User Info & Avatar with User Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsUserMenuOpen(!isUserMenuOpen);
            }}
            className="flex items-center gap-2.5 pl-1 py-1 rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer text-left"
            title="Tài khoản quản trị"
          >
            <div className={`hidden flex-col text-right leading-tight ${isManager ? 'lg:flex' : 'sm:flex'}`}>
              <span className="text-xs md:text-sm font-bold text-[var(--text-main)] truncate max-w-[120px]">
                {userName || (isManager ? 'Chủ bãi đỗ' : 'Quản trị viên')}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] font-normal flex items-center justify-end gap-1 whitespace-nowrap">
                <span>{ROLE_LABELS[role] || 'Khách hàng'}</span>
                <ChevronDown
                  size={11}
                  className={`text-[var(--text-muted)] transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`}
                />
              </span>
            </div>

            {/* Avatar container */}
            <div className="w-8 h-8 rounded-full border border-[var(--border-main)] flex items-center justify-center font-bold shadow-xs shrink-0 overflow-hidden bg-[var(--primary)] text-[var(--on-primary)]">
              {avatarUrl ? (
                <img src={avatarUrl} alt={userName} className="w-full h-full object-cover" />
              ) : getInitials(userName) ? (
                <span className="text-xs font-bold tracking-tight">
                  {getInitials(userName)}
                </span>
              ) : (
                <User size={16} />
              )}
            </div>
          </button>

          {/* User Dropdown Menu */}
          {isUserMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[var(--bg-dropdown,var(--bg-surface))] border border-[var(--border-main)] shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-3 py-2 border-b border-[var(--border-main)] mb-1 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full border border-[var(--border-main)] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden bg-[var(--primary)] text-[var(--on-primary)]">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={userName} className="w-full h-full object-cover" />
                  ) : getInitials(userName) ? (
                    <span>{getInitials(userName)}</span>
                  ) : (
                    <User size={14} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[var(--text-main)] truncate">
                    {userName || (isManager ? 'Chủ bãi đỗ' : 'Quản trị viên')}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {ROLE_LABELS[role] || 'Khách hàng'}
                  </div>
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    navigate('/admin/users');
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold transition-colors cursor-pointer ${
                    location.pathname === '/admin/users'
                      ? 'bg-[var(--bg-surface-hover)] text-[var(--primary)] font-bold'
                      : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <Users size={14} className="text-[var(--primary)]" />
                  <span>Quản lý người dùng</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  navigate('/profile');
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold transition-colors cursor-pointer ${
                  location.pathname === '/profile'
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--primary)] font-bold'
                    : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <UserCheck size={14} className="text-[var(--primary)]" />
                <span>Hồ sơ tài khoản</span>
              </button>

              <div className="my-1 border-t border-[var(--border-main)]" />

              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  logout();
                  navigate('/login');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--status-occ)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <LogOut size={14} className="text-[var(--status-occ)]" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile / Tablet Navigation Menu Trigger */}
        {navItems.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsUserMenuOpen(false);
              setIsMobileMenuOpen((prev) => !prev);
            }}
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            className={`p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs cursor-pointer ${isManager ? 'md:hidden' : 'lg:hidden'}`}
          >
            {isMobileMenuOpen ? <X size={15} /> : <Menu size={15} />}
          </button>
        )}
      </div>

      {/* Responsive Mobile / Tablet Navigation Drawer */}
      {isMobileMenuOpen && navItems.length > 0 && (
        <nav
          aria-label="Điều hướng di động"
          data-testid="admin-header-mobile-menu"
          className={`absolute left-0 right-0 top-full border-b border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xl px-4 py-3 z-50 ${isManager ? 'md:hidden' : 'lg:hidden'}`}
        >
          <div className={`grid gap-1.5 ${isManager ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {navItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex min-h-11 items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[var(--bg-surface-hover)] text-[var(--primary)] font-bold'
                      : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] font-semibold'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
};

export default AdminHeader;
