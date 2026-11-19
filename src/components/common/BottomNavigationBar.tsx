import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  CalendarCheck,
  Car,
  User,
  History,
  Map,
  ScanLine,
  CalendarClock,
  FileText,
} from 'lucide-react';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

export type BottomNavTab = 'home' | 'find' | 'booking' | 'history' | 'vehicles' | 'profile' | 'map' | 'checkin' | 'shifts' | 'requests';

export interface BottomNavItem {
  id: BottomNavTab;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  path: string;
  badge?: string | number;
}

const HIDDEN_PREFIXES = ['/admin', '/manager', '/login', '/register', '/forgot-password', '/auth'];
const HIDDEN_ROLES = ['admin', 'manager'];

export const BottomNavigationBar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const rememberedLotPath = useParkingLotStore((s) => s.rememberedLotPath);
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : 'guest';

  // Do not render bottom nav on desktop admin/manager pages or auth pages
  if (HIDDEN_ROLES.includes(role)) return null;
  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const isStaff = role === 'staff';
  const isUser = role === 'user';

  // Determine current active tab from pathname
  const getActiveTab = (): BottomNavTab => {
    if (isStaff) {
      if (pathname === '/check-in-out' || pathname.startsWith('/staff/check-in')) return 'checkin';
      if (pathname === '/staff/history') return 'history';
      if (pathname === '/staff/map') return 'map';
      if (pathname === '/staff/shifts') return 'shifts';
      if (pathname === '/staff/requests') return 'requests';
      return 'checkin';
    }

    if (pathname === '/' || pathname === '/landing') return 'home';
    if (pathname.startsWith('/find') || pathname.startsWith('/lots')) return 'find';
    if (pathname.startsWith('/booking')) return 'booking';
    if (pathname.startsWith('/history')) return 'history';
    if (pathname.startsWith('/vehicles') || pathname.startsWith('/cars')) return 'vehicles';
    if (pathname.startsWith('/profile') || pathname.startsWith('/wallet')) return 'profile';

    return 'home';
  };

  const activeTab = getActiveTab();

  const navItems: BottomNavItem[] = isStaff
    ? [
        { id: 'checkin', label: 'Soát vé', icon: ScanLine, path: '/check-in-out' },
        { id: 'history', label: 'Lịch sử', icon: History, path: '/staff/history' },
        { id: 'map', label: 'Sơ đồ bãi', icon: Map, path: '/staff/map' },
        { id: 'shifts', label: 'Ca làm', icon: CalendarClock, path: '/staff/shifts' },
        { id: 'requests', label: 'Đơn & lương', icon: FileText, path: '/staff/requests' },
      ]
    : [
        { id: 'home', label: 'Trang chủ', icon: Home, path: '/' },
        { id: 'find', label: 'Tìm bãi', icon: Compass, path: rememberedLotPath || '/find' },
        ...(isUser
          ? [
              { id: 'booking' as const, label: 'Đặt chỗ', icon: CalendarCheck, path: '/booking' },
              { id: 'vehicles' as const, label: 'Xe', icon: Car, path: '/vehicles' },
            ]
          : []),
        { id: 'profile', label: 'Tôi', icon: User, path: '/profile' },
      ];

  const handleTabClick = (item: BottomNavItem) => {
    navigate(item.path);
  };

  return (
    <nav
      data-testid="bottom-nav"
      aria-label="Điều hướng di động"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-main)] pb-[max(0.35rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)] select-none transition-colors"
    >
      <div className="flex items-center justify-around h-15 px-2 max-w-lg mx-auto">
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
              className={`flex-1 h-full flex flex-col items-center justify-center gap-1 min-w-[48px] py-1 px-1 rounded-xl transition-all cursor-pointer relative active:scale-95 ${
                isActive
                  ? 'text-[var(--primary)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium'
              }`}
            >
              {/* Active subtle background pill */}
              <div
                className={`flex items-center justify-center w-10 h-7 rounded-full transition-all ${
                  isActive ? 'bg-[var(--primary-soft)] text-[var(--primary)]' : ''
                }`}
              >
                <Icon size={19} className="transition-transform" />
              </div>

              {/* Label */}
              <span className="text-[10px] leading-none tracking-tight font-sans truncate max-w-full">
                {item.label}
              </span>

              {/* Active top line indicator */}
              {isActive && (
                <span className="absolute top-0 w-8 h-[2px] bg-[var(--primary)] rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavigationBar;

