import React from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Car,
  User,
  History,
  Map,
  ScanLine,
  CalendarClock,
  CalendarCheck,
  FileText,
} from 'lucide-react';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

export type BottomNavTab = 'home' | 'find' | 'history' | 'reservations' | 'subscriptions' | 'vehicles' | 'profile' | 'map' | 'checkin' | 'shifts' | 'requests';

export interface BottomNavItem {
  id: BottomNavTab;
  label: string;
  icon: React.ComponentType<{
    size?: number;
    className?: string;
    fill?: string;
    fillOpacity?: number;
    strokeWidth?: number;
  }>;
  path: string;
  badge?: string | number;
}

const HIDDEN_PREFIXES = ['/admin', '/manager', '/login', '/register', '/forgot-password', '/auth', '/payment', '/booking', '/landing'];
const HIDDEN_ROLES = ['admin', 'manager'];

export const BottomNavigationBar: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const rememberedLotPath = useParkingLotStore((s) => s.rememberedLotPath);
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : 'guest';

  // Do not render bottom nav on desktop admin/manager pages, auth pages, or the public landing page
  if (HIDDEN_ROLES.includes(role)) return null;
  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  if (pathname === '/' && role === 'guest') return null;

  const isStaff = role === 'staff';
  const isUser = role === 'user';
  const findPath = matchPath('/lots/:lotId/*', pathname) ? '/find' : rememberedLotPath || '/find';

  // Determine current active tab from pathname
  const getActiveTab = (): BottomNavTab => {
    if (isStaff) {
      if (pathname === '/check-in-out' || pathname.startsWith('/staff/check-in')) return 'checkin';
      if (pathname === '/staff/history') return 'history';
      if (pathname === '/staff/reservations') return 'reservations';
      if (pathname === '/staff/map') return 'map';
      if (pathname === '/staff/shifts') return 'shifts';
      if (pathname === '/staff/requests') return 'requests';
      return 'checkin';
    }

    if (pathname === '/' || pathname === '/landing') return 'home';
    if (pathname.startsWith('/find') || pathname.startsWith('/lots')) return 'find';
    if (pathname.startsWith('/subscriptions')) return 'subscriptions';
    if (pathname.startsWith('/history')) return 'history';
    if (pathname.startsWith('/vehicles') || pathname.startsWith('/cars')) return 'vehicles';
    if (pathname.startsWith('/profile') || pathname.startsWith('/wallet') || pathname.startsWith('/bookings')) return 'profile';

    return 'home';
  };

  const activeTab = getActiveTab();

  const navItems: BottomNavItem[] = isStaff
    ? [
        { id: 'checkin', label: 'Soát vé', icon: ScanLine, path: '/check-in-out' },
        { id: 'history', label: 'Lịch sử', icon: History, path: '/staff/history' },
        { id: 'reservations', label: 'Đặt chỗ', icon: CalendarCheck, path: '/staff/reservations' },
        { id: 'map', label: 'Sơ đồ bãi', icon: Map, path: '/staff/map' },
        { id: 'shifts', label: 'Ca làm', icon: CalendarClock, path: '/staff/shifts' },
        { id: 'requests', label: 'Đơn & lương', icon: FileText, path: '/staff/requests' },
      ]
    : [
        { id: 'home', label: 'Trang chủ', icon: Home, path: '/' },
        { id: 'find', label: 'Tìm bãi', icon: Compass, path: findPath },
        ...(isUser
          ? [
              { id: 'subscriptions' as const, label: 'Vé tháng', icon: CalendarCheck, path: '/subscriptions' },
              { id: 'vehicles' as const, label: 'Xe', icon: Car, path: '/vehicles' },
            ]
          : []),
        { id: 'profile', label: 'Tôi', icon: User, path: '/profile' },
      ];

  const handleTabClick = (item: BottomNavItem) => {
    navigate(item.path);
  };

  const hasDenseTabs = navItems.length > 5;

  return (
    <nav
      data-bottom-navigation
      data-testid="bottom-nav"
      aria-label="Điều hướng di động"
      className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-main)] pb-[max(0.35rem,env(safe-area-inset-bottom))] shadow-[0_-4px_24px_rgba(0,0,0,0.12)] select-none transition-colors"
    >
      <div
        className={`flex items-center h-15 sm:h-16 px-2 sm:px-6 max-w-xl mx-auto ${
          hasDenseTabs ? 'overflow-x-auto filter-chip-scrollbar justify-start sm:justify-around gap-1' : 'justify-around'
        }`}
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              data-tab-id={item.id}
              data-active={isActive ? 'true' : undefined}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleTabClick(item)}
              className={`${
                hasDenseTabs ? 'min-w-[64px] shrink-0 sm:flex-1' : 'flex-1 min-w-[48px]'
              } min-h-11 h-full flex flex-col items-center justify-center gap-1 py-1 px-1.5 rounded-xl transition-all cursor-pointer relative active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                isActive
                  ? 'text-[var(--primary)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium'
              }`}
            >
              {/* Icon — fills directly with primary green on active tab, no rounded pill background */}
              <div className="flex items-center justify-center h-7 transition-colors">
                <Icon
                  size={20}
                  fill={isActive ? 'currentColor' : 'none'}
                  fillOpacity={isActive ? 0.22 : 0}
                  strokeWidth={isActive ? 2.25 : 1.9}
                  className="transition-all"
                />
              </div>

              {/* Label */}
              <span className="text-[10px] sm:text-[11px] leading-none tracking-tight font-sans truncate max-w-full">
                {item.label}
              </span>

              {/* Active top line indicator */}
              {isActive && (
                <span className="absolute top-0 w-8 sm:w-10 h-[2.5px] bg-[var(--primary)] rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavigationBar;

