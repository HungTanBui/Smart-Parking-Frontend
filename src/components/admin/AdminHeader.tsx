import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Sun,
  Moon,
  Bell,
  ChevronDown,
  LogOut,
  UserCheck,
  User,
  Building2,
  LayoutDashboard,
  Grid3X3,
  Users,
  BadgeDollarSign,
} from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUserStore, ROLE_LABELS, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

type AdminTab = 'overview' | 'lots' | 'staff' | 'layout-editor' | 'pricing' | 'design-import' | 'users' | 'profile';

interface AdminHeaderProps {
  activeTab?: AdminTab;
}

// Admin: quản lý bãi đỗ, nhân sự & quản lý tài khoản người dùng. Manager (chủ bãi): dashboard, bãi của mình, sơ đồ, bảng giá.
const ADMIN_NAV = [
  { id: 'lots' as const, label: 'Quản lý bãi đỗ', path: '/admin/lots', icon: Building2 },
  { id: 'staff' as const, label: 'Nhân sự', path: '/admin/staff', icon: UserCheck },
  { id: 'users' as const, label: 'Tài khoản', path: '/admin/users', icon: Users },
];

const MANAGER_NAV = [
  { id: 'overview' as const, label: 'Tổng quan', path: '/manager', icon: LayoutDashboard },
  { id: 'lots' as const, label: 'Bãi của tôi', path: '/manager/lots', icon: Building2 },
  { id: 'staff' as const, label: 'Nhân viên', path: '/manager/staff', icon: UserCheck },
  { id: 'layout-editor' as const, label: 'Xem & Chỉnh sửa', path: '/manager/layout-editor', icon: Grid3X3 },
  { id: 'pricing' as const, label: 'Bảng giá', path: '/manager/pricing', icon: BadgeDollarSign },
];

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const AdminHeader: React.FC<AdminHeaderProps> = ({ activeTab: propActiveTab }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useThemeStore();
  const { userName, role: storeRole, accessToken, avatarUrl, isLoggedIn, fetchProfile, logout } = useUserStore();
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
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
        : location.pathname.includes('/layout-editor') || location.pathname.includes('/design-import')
          ? 'layout-editor'
          : location.pathname.includes('/pricing')
            ? 'pricing'
            : location.pathname.includes('/admin/staff') || location.pathname.includes('/manager/staff')
              ? 'staff'
              : location.pathname.includes('/admin/users')
                ? 'users'
                : location.pathname.includes('/profile')
                  ? 'profile'
                  : location.pathname.includes('/lots')
                    ? 'lots'
                    : 'overview';

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isAdmin = role === 'admin';
  const isManager = role === 'manager';
  const navItems: { id: AdminTab; label: string; path: string; icon: typeof Building2 }[] = isAdmin
    ? ADMIN_NAV
    : isManager
      ? MANAGER_NAV
      : [];

  return (
    <header className="h-15 px-4 md:px-10 flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-surface)] select-none shrink-0 transition-colors z-40 sticky top-0 font-['Be_Vietnam_Pro',sans-serif]">
      {/* 1. Left: Brand + Role Console Badge (shrink-0: the icon-only menu must not slide over the logo on phones) */}
      <div className="flex items-center gap-3 shrink-0">
        <Link to={homePathForRole(role)} className="flex items-center gap-2 group shrink-0">
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-3.5 sm:h-4 w-auto object-contain transition-transform"
          />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] animate-pulse" />
            {isManager ? 'CHỦ BÃI' : isAdmin ? 'ADMIN' : ROLE_LABELS[role]}
          </span>
        </Link>
      </div>

      {/* 2. Center: Navigation Tabs (Synced underline style with customer pages) */}
      <nav className="flex items-center gap-3 sm:gap-7 md:gap-9">
        {navItems.map((item) => {
          const isActive = currentTab === item.id;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              aria-label={item.label}
              title={item.label}
              to={item.path}
              className={`relative py-1 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer ${
                isActive
                  ? 'text-[var(--text-main)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Icon size={15} className={isActive ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'} />
              {/* Khổ hẹp chỉ hiện icon để menu không đè lên logo */}
              <span className={navItems.length > 2 ? 'hidden md:inline' : ''}>{item.label}</span>
              {isActive && (
                <span className="absolute -bottom-2 w-full h-[2px] bg-[var(--primary)] rounded-full" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* 3. Right: Theme Toggle, Notification Bell & User Menu */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* Theme Toggle Button */}
        <button
          id="btn-admin-theme-toggle"
          onClick={toggleTheme}
          className="p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs cursor-pointer"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? (
            <Sun size={15} className="text-[var(--status-res)]" />
          ) : (
            <Moon size={15} className="text-[var(--primary)]" />
          )}
        </button>

        {/* Notifications */}
        <button
          className="relative p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          title="Cảnh báo hệ thống"
        >
          <Bell size={18} />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--primary)] ring-2 ring-[var(--bg-surface)]" />
        </button>

        {/* User Info & Avatar with User Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2.5 pl-1 py-1 rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer text-left"
            title="Tài khoản quản trị"
          >
            <div className="flex flex-col text-right leading-tight hidden sm:flex">
              <span className="text-xs md:text-sm font-bold text-[var(--text-main)]">
                {userName || (isManager ? 'Chủ bãi đỗ' : 'Quản trị viên')}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] font-normal flex items-center justify-end gap-1">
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
            <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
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
      </div>
    </header>
  );
};

export default AdminHeader;
