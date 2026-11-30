import React, { useState, useRef, useEffect } from 'react';
import { Link, matchPath, useLocation, useNavigate } from 'react-router-dom';
import { User, Sun, Moon, ChevronDown, LogOut, UserCheck, Shield, Building2, Wallet, Clock } from 'lucide-react';
import { useWalletStore } from '@/stores/useWalletStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore, ROLE_LABELS, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';
import { NotificationBell } from '@/components/notifications/NotificationBell';

export type HeaderTab = 'home' | 'find' | 'booking' | 'history' | 'reservations' | 'subscriptions' | 'vehicles' | 'profile' | 'map' | 'shifts' | 'requests';

export interface LotDetailHeaderProps {
  activeTab?: HeaderTab;
  onTabChange?: (tab: HeaderTab) => void;
  hideCenterNav?: boolean;
}

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Cache the last tab indicator rect to enable seamless transition animation across route navigations
let lastLotDetailTabRect: { left: number; width: number } | null = null;

export const LotDetailHeader: React.FC<LotDetailHeaderProps> = ({
  activeTab: propActiveTab,
  onTabChange,
  hideCenterNav = false,
}) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useThemeStore();
  const rememberedLotPath = useParkingLotStore((s) => s.rememberedLotPath);
  const { userName, role: storeRole, accessToken, avatarUrl, isLoggedIn, fetchProfile, fetchAssignedLots, logout } = useUserStore();
  const { wallet, fetchWallet } = useWalletStore();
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
      if (!useWalletStore.getState().wallet) {
        fetchWallet();
      }
    }
  }, [isLoggedIn, fetchProfile, fetchWallet]);

  useEffect(() => {
    if (isLoggedIn && (role === 'staff' || role === 'admin')) {
      fetchAssignedLots();
    }
  }, [isLoggedIn, role, fetchAssignedLots]);

  const currentTab = propActiveTab || activeTab;

  const isGuest = !isLoggedIn || role === 'guest';
  const isUser = role === 'user';
  const isAdmin = role === 'admin';
  const isManager = role === 'manager';
  const isStaff = role === 'staff';
  const isUserOrAdmin = isAdmin || isUser;
  const isAdminOrManager = isAdmin || isManager;

  const navItems = isStaff
    ? [
      { id: 'home' as const, label: 'Soát vé', visible: true },
      { id: 'history' as const, label: 'Lịch sử', visible: true },
      { id: 'reservations' as const, label: 'Đặt chỗ', visible: true },
      { id: 'map' as const, label: 'Sơ đồ bãi', visible: true },
      { id: 'shifts' as const, label: 'Ca làm', visible: true },
      { id: 'requests' as const, label: 'Đơn từ & Lương', visible: true },
    ]
    : [
      { id: 'home' as const, label: 'Trang chủ', visible: true },
      { id: 'find' as const, label: 'Tìm bãi', visible: isUserOrAdmin || isGuest },
      { id: 'subscriptions' as const, label: 'Vé tháng', visible: isUser },
      { id: 'vehicles' as const, label: 'Xe', visible: isUser },
      { id: 'profile' as const, label: 'Tôi', visible: true },
    ].filter((item) => item.visible);

  const navRef = useRef<HTMLElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    opacity: number;
  }>(() => {
    if (lastLotDetailTabRect) {
      return {
        left: lastLotDetailTabRect.left,
        width: lastLotDetailTabRect.width,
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
        lastLotDetailTabRect = nextRect;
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




  const handleTabClick = (itemId: HeaderTab) => {
    setActiveTab(itemId);
    if (onTabChange) {
      onTabChange(itemId);
    }
    if (itemId === 'map') {
      navigate('/staff/map');
    } else if (itemId === 'shifts') {
      navigate('/staff/shifts');
    } else if (itemId === 'requests') {
      navigate('/staff/requests');
    } else if (itemId === 'home') {
      if (isAdminOrManager) {
        navigate(homePathForRole(role));
      } else {
        navigate(isStaff ? '/check-in-out' : '/');
      }
    } else if (itemId === 'find') {
      navigate(matchPath('/lots/:lotId/*', pathname) ? '/find' : rememberedLotPath || '/find');
    } else if (itemId === 'booking') {
      navigate('/booking');
    } else if (itemId === 'history') {
      navigate(isStaff ? '/staff/history' : '/history');
    } else if (itemId === 'reservations') {
      navigate('/staff/reservations');
    } else if (itemId === 'subscriptions') {
      navigate('/subscriptions');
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
    <header className="relative h-15 px-4 md:px-10 flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-surface)] select-none shrink-0 transition-colors z-40 sticky top-0">
      {/* 1. Left: SPACEIN Brand */}
      <div className="flex items-center gap-3">
        <Link to={isAdminOrManager || isStaff ? homePathForRole(role) : '/'} className="flex items-center group shrink-0">
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-3.5 sm:h-4 w-auto object-contain transition-transform dark:brightness-0 dark:invert"
          />
        </Link>
      </div>

      {/* 2. Center: Navigation Tabs with Smooth Animated Sliding Indicator */}
      {!hideCenterNav && (
        <nav ref={navRef} className="hidden lg:flex items-center gap-5 sm:gap-7 md:gap-9 absolute left-1/2 -translate-x-1/2">
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                data-tab-id={item.id}
                data-active={isActive ? 'true' : undefined}
                onClick={() => handleTabClick(item.id)}
                className={`relative py-1 text-xs sm:text-sm font-semibold transition-colors flex flex-col items-center cursor-pointer ${isActive
                  ? 'text-[var(--text-main)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Thanh màu xanh có animation chuyển đổi mượt mà giữa các tab */}
          <span
            data-testid="header-tab-indicator"
            className="absolute -bottom-2 h-[2.5px] bg-[var(--primary)] rounded-full pointer-events-none"
            style={{
              transform: `translateX(${indicatorStyle.left}px)`,
              width: `${indicatorStyle.width}px`,
              opacity: indicatorStyle.opacity,
              transition: hasMounted
                ? 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1), width 300ms cubic-bezier(0.4, 0, 0.2, 1), opacity 150ms ease'
                : 'opacity 150ms ease',
            }}
          />
        </nav>
      )}

      {/* 3. Right: Bell Notification, Profile & Theme Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
        {/* Wallet Balance Pill */}
        {isLoggedIn && !isStaff && (
          <button
            type="button"
            onClick={() => navigate('/wallet')}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-all shadow-xs cursor-pointer group"
            title="SPACEIN PAY"
          >
            <div className="w-5 h-5 rounded-lg bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Wallet size={12} />
            </div>
            <div className="flex flex-col text-left leading-none">
              <span className="hidden sm:block text-[10px] text-[var(--text-muted)] font-medium">Số dư ví</span>
              <span className="text-[11px] sm:text-xs font-bold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors tabular-nums">
                {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
              </span>
            </div>
            {wallet && wallet.balance < wallet.lowBalanceThreshold && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="Số dư ví thấp" />
            )}
          </button>
        )}

        {/* Theme Toggle Button */}
        <button
          id="btn-theme-toggle"
          onClick={toggleTheme}
          className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 flex items-center justify-center p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? (
            <Sun size={15} className="text-amber-400" />
          ) : (
            <Moon size={15} className="text-[var(--primary)]" />
          )}
        </button>

        {/* Notification Bell */}
        {!isGuest && <NotificationBell />}

        {/* Guest Login Quick Action Button */}
        {isGuest && (
          <Link
            to="/login"
            className="min-h-9 flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <User size={13} />
            <span>Đăng nhập</span>
          </Link>
        )}

        {/* User Info & Avatar with User Menu */}
        <div className="relative" ref={roleMenuRef}>
          <button
            onClick={() => setIsRoleMenuOpen(!isRoleMenuOpen)}
            aria-haspopup="menu"
            aria-expanded={isRoleMenuOpen}
            className="min-h-10 flex items-center gap-2.5 pl-1 py-1 rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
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
            <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[var(--bg-dropdown,var(--bg-surface))] border border-[var(--border-main)] shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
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
                    <>
                      <button
                        onClick={() => {
                          setIsRoleMenuOpen(false);
                          navigate('/wallet');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      >
                        <Wallet size={14} className="text-[var(--primary)]" />
                        <div className="flex-1 flex items-center justify-between">
                          <span>SPACEIN PAY</span>
                          {wallet && (
                            <span className="text-[11px] font-bold text-[var(--status-avail-text)] tabular-nums">
                              {wallet.balance.toLocaleString('vi-VN')} ₫
                            </span>
                          )}
                        </div>
                      </button>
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
                      <button
                        onClick={() => {
                          setIsRoleMenuOpen(false);
                          navigate('/profile?tab=bookings');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      >
                        <Clock size={14} className="text-[var(--primary)]" />
                        <span>Lịch sử đặt chỗ</span>
                      </button>
                    </>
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
