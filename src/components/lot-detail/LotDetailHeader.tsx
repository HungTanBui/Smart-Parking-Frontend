import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Sun, Moon, Bell, ChevronDown, LogOut, UserCheck, Shield, Building2 } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUserStore, ROLE_LABELS, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

export type HeaderTab = 'home' | 'find' | 'booking' | 'history' | 'vehicles' | 'profile';

export interface LotDetailHeaderProps {
  activeTab?: HeaderTab;
  onTabChange?: (tab: HeaderTab) => void;
}

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const LotDetailHeader: React.FC<LotDetailHeaderProps> = ({
  activeTab: propActiveTab,
  onTabChange,
}) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();
  const { userName, role: storeRole, accessToken, avatarUrl, isLoggedIn, fetchProfile, fetchAssignedLots, logout } = useUserStore();
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : 'guest';
  const [activeTab, setActiveTab] = useState<HeaderTab>(
    propActiveTab || 'booking'
  );
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);

  // Tự động đồng bộ hồ sơ và ảnh đại diện thật từ Backend khi Header xuất hiện
  useEffect(() => {
    if (isLoggedIn) {
      fetchProfile();
      if (role === 'staff' || role === 'admin') {
        fetchAssignedLots();
      }
    }
  }, [isLoggedIn, role, fetchProfile, fetchAssignedLots]);

  const currentTab = propActiveTab || activeTab;

  const isGuest = !isLoggedIn || role === 'guest';
  const isUser = role === 'user';
  const isAdmin = role === 'admin';
  const isManager = role === 'manager';
  const isStaff = role === 'staff';
  const isUserOrAdmin = isAdmin || isUser;
  const isAdminOrManager = isAdmin || isManager;

  const navItems = [
    { id: 'home' as const, label: isStaff ? 'Soát vé' : 'Trang chủ', visible: true },
    { id: 'find' as const, label: 'Tìm bãi', visible: isUserOrAdmin || isGuest },
    { id: 'booking' as const, label: 'Đặt chỗ', visible: isUserOrAdmin },
    { id: 'history' as const, label: 'Lịch sử', visible: isUserOrAdmin || isStaff },
    { id: 'vehicles' as const, label: 'Xe', visible: isUser },
    { id: 'profile' as const, label: 'Tôi', visible: !isStaff },
  ].filter((item) => item.visible);

  const handleTabClick = (itemId: HeaderTab) => {
    setActiveTab(itemId);
    if (onTabChange) {
      onTabChange(itemId);
    }
    if (itemId === 'home') {
      if (isAdminOrManager) {
        navigate(homePathForRole(role));
      } else {
        navigate(isStaff ? '/check-in-out' : '/');
      }
    } else if (itemId === 'find') {
      navigate('/find');
    } else if (itemId === 'booking') {
      navigate('/booking');
    } else if (itemId === 'history') {
      navigate(isStaff ? '/staff/history' : '/history');
    } else if (itemId === 'vehicles') {
      navigate('/vehicles');
    } else if (itemId === 'profile') {
      navigate('/profile');
    }
  };

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setIsRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-15 px-4 md:px-10 flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-surface)] select-none shrink-0 transition-colors z-40 sticky top-0">
      {/* 1. Left: SPACEIN Brand */}
      <div className="flex items-center gap-3">
        <Link to={isAdminOrManager || isStaff ? homePathForRole(role) : '/'} className="flex items-center group shrink-0">
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-3.5 sm:h-4 w-auto object-contain transition-transform"
          />
        </Link>
      </div>

      {/* 2. Center: Navigation Tabs (Trang chủ, Tìm bãi, Đặt chỗ, Lịch sử, Xe, Tôi) */}
      <nav className="flex items-center gap-5 sm:gap-7 md:gap-9">
        {navItems.map((item) => {
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleTabClick(item.id)}
              className={`relative py-1 text-xs sm:text-sm font-semibold transition-colors flex flex-col items-center cursor-pointer ${isActive
                ? 'text-[var(--text-main)] font-bold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <span className="absolute -bottom-2 w-full h-[2px] bg-[var(--primary)] rounded-full" />
              )}
            </button>
          );
        })}
      </nav>

      {/* 3. Right: Bell Notification, Profile & Theme Toggle */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* Theme Toggle Button */}
        <button
          id="btn-theme-toggle"
          onClick={toggleTheme}
          className="p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs cursor-pointer"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? (
            <Sun size={15} className="text-amber-400" />
          ) : (
            <Moon size={15} className="text-[var(--primary)]" />
          )}
        </button>

        {/* Notification Bell */}
        <button
          className="relative p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          title="Thông báo"
        >
          <Bell size={18} />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--primary)] ring-2 ring-[var(--bg-surface)]" />
        </button>

        {/* Guest Login Quick Action Button */}
        {isGuest && (
          <Link
            to="/login"
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <User size={13} />
            <span>Đăng nhập</span>
          </Link>
        )}

        {/* User Info & Avatar with User Menu */}
        <div className="relative" ref={roleMenuRef}>
          <button
            onClick={() => setIsRoleMenuOpen(!isRoleMenuOpen)}
            className="flex items-center gap-2.5 pl-1 py-1 rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer text-left"
            title="Tài khoản cá nhân"
          >
            <div className="flex flex-col text-right leading-tight hidden sm:flex">
              <span className="text-xs md:text-sm font-bold text-[var(--text-main)]">
                {isGuest ? 'Khách vãng lai' : userName}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] font-normal flex items-center justify-end gap-1">
                <span>{ROLE_LABELS[role] || 'Khách vãng lai'}</span>
                <ChevronDown size={11} className={`text-[var(--text-muted)] transition-transform ${isRoleMenuOpen ? 'rotate-180' : ''}`} />
              </span>
            </div>

            {/* Avatar container */}
            <div className={`w-8 h-8 rounded-full border border-[var(--border-main)] flex items-center justify-center font-bold shadow-xs shrink-0 overflow-hidden ${isGuest ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]' : 'bg-[var(--primary)] text-[var(--on-primary)]'
              }`}>
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName}
                  className="w-full h-full object-cover"
                />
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
          {isRoleMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-3 py-2 border-b border-[var(--border-main)] mb-1 flex items-center gap-2.5">
                <div className={`w-7 h-7 rounded-full border border-[var(--border-main)] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden ${isGuest ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]' : 'bg-[var(--primary)] text-[var(--on-primary)]'
                  }`}>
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
                    {isGuest ? 'Khách vãng lai' : userName}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {ROLE_LABELS[role] || 'Khách vãng lai'}
                  </div>
                </div>
              </div>

              {isGuest ? (
                <>
                  <button
                    onClick={() => {
                      setIsRoleMenuOpen(false);
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                  >
                    <User size={14} className="text-[var(--primary)]" />
                    <span>Đăng nhập tài khoản</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsRoleMenuOpen(false);
                      navigate('/register');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                  >
                    <UserCheck size={14} className="text-[var(--text-muted)]" />
                    <span>Đăng ký thành viên mới</span>
                  </button>
                </>
              ) : (
                <>
                  {!isStaff && (
                    <button
                      onClick={() => {
                        setIsRoleMenuOpen(false);
                        navigate('/profile');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                    >
                      <UserCheck size={14} className="text-[var(--primary)]" />
                      <span>Hồ sơ cá nhân</span>
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      onClick={() => {
                        setIsRoleMenuOpen(false);
                        navigate('/admin');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                    >
                      <Shield size={14} className="text-[var(--primary)]" />
                      <span>Quản trị hệ thống (Admin)</span>
                    </button>
                  )}

                  {isManager && (
                    <button
                      onClick={() => {
                        setIsRoleMenuOpen(false);
                        navigate('/manager');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                    >
                      <Building2 size={14} className="text-[var(--primary)]" />
                      <span>Quản lý bãi đỗ (Chủ bãi)</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-[var(--border-main)]" />

                  <button
                    onClick={() => {
                      setIsRoleMenuOpen(false);
                      logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--status-occ)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                  >
                    <LogOut size={14} className="text-[var(--status-occ)]" />
                    <span>Đăng xuất</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default LotDetailHeader;
