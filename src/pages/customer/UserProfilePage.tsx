import React, { useState, useEffect } from 'react';
import { PersonalInfoTab } from './profile-tabs/PersonalInfoTab';
import { TransactionsTab } from './profile-tabs/TransactionsTab';
import { NotificationsTab } from './profile-tabs/NotificationsTab';
import { PrivacyTab } from './profile-tabs/PrivacyTab';
import { SupportTab } from './profile-tabs/SupportTab';
import { userService, UserProfileData } from '../../services/api/user.service';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import AdminHeader from '@/components/admin/AdminHeader';
import { toast } from 'sonner';
import { Wallet, ArrowRight, CalendarCheck, Clock } from 'lucide-react';
import { useWalletStore } from '@/stores/useWalletStore';
import { useUserStore, extractRoleFromJwt, resolveAuthenticatedRole } from '@/stores/useUserStore';
import { useNotificationStore } from '@/stores/useNotificationStore';

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '--';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const UserProfilePage: React.FC = () => {
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // The header bell links to ?tab=notifications; a repeat click keeps the same search, so key on the navigation itself
  const { key: locationKey } = useLocation();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const requestedTab = searchParams.get('tab') || searchParams.get('section');
  const { role: storeRole, accessToken, isLoggedIn, logout } = useUserStore();
  const { wallet, fetchWallet } = useWalletStore();
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const [activeSection, setActiveSection] = useState(() => (requestedTab === 'transactions' ? 'personal-info' : requestedTab || 'personal-info'));

  useEffect(() => {
    if (requestedTab === 'transactions') {
      navigate('/booking?tab=history', { replace: true });
    } else if (requestedTab) {
      setActiveSection(requestedTab);
    }
  }, [requestedTab, navigate, locationKey]);

  // Role permissions per user specification:
  // - profile & security: [admin, manager, staff, user]
  // - vehicle management: [user, manager, staff] (hidden for admin)
  // - transaction: [user] only
  // - notification: [manager, staff, user]
  // - privacy: [user] only
  // - support: [manager, staff, user]
  const isUser = role === 'user' || role === 'customer';
  const isAdmin = role === 'admin';
  const isManager = role === 'manager';
  const isStaff = role === 'staff';

  const canViewVehicles = isUser || isManager || isStaff;
  const canViewTransactions = isUser;
  const canViewNotifications = isUser || isManager || isStaff;
  const canViewPrivacy = isUser;
  const canViewSupport = isUser || isManager || isStaff;

  // Ensure activeSection is allowed for current role
  useEffect(() => {
    if (activeSection === 'transactions' && !canViewTransactions) {
      setActiveSection('personal-info');
    } else if (activeSection === 'privacy' && !canViewPrivacy) {
      setActiveSection('personal-info');
    } else if (activeSection === 'notifications' && !canViewNotifications) {
      setActiveSection('personal-info');
    } else if (activeSection === 'support' && !canViewSupport) {
      setActiveSection('personal-info');
    }
  }, [role, activeSection, canViewTransactions, canViewPrivacy, canViewNotifications, canViewSupport]);

  const refreshUserData = () => {
    // 1. Fetch real user profile from GET /api/user/profile
    userService.getProfile().then(res => {
      if (res.data) {
        setUserProfile(res.data);
        const state = useUserStore.getState();
        if (res.data.fullName) {
          state.setUserName(res.data.fullName);
        }
        state.setAvatarUrl(res.data.avatarUrl || null);
        if (res.data.roleName) {
          state.setRole(resolveAuthenticatedRole(res.data.roleName, state.accessToken));
        }
      }
    }).catch(() => { });
  };

  useEffect(() => {
    refreshUserData();
    fetchWallet();
  }, [fetchWallet]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      {isAdmin || isManager ? (
        <AdminHeader activeTab="profile" />
      ) : (
        <LotDetailHeader activeTab="profile" />
      )}

      <main className="flex-1 w-full bg-[var(--bg-page)]">
        <div className="flex flex-col w-full">
          <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8">
            {/* Top Metadata Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span className="text-[var(--primary)] font-semibold">TÀI KHOẢN</span>
                  <span>/</span>
                  <span className="text-[var(--text-main)]" id="current-breadcrumb">{{
                    'personal-info': 'Thông tin cá nhân & Bảo mật',
                    'security': 'Thông tin cá nhân & Bảo mật',
                    'transactions': 'Lịch sử giao dịch & Hóa đơn',
                    'notifications': 'Trung tâm thông báo',
                    'privacy': 'Quyền riêng tư & Dữ liệu',
                    'support': 'Hỗ trợ khách hàng',
                  }[activeSection] || ''}</span>
                </div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)] tracking-tight">Hồ sơ &amp; Cài đặt</h1>
                </div>
              </div>

              {/* Quick Action Button to Open Booking History */}
              {isUser && (
                <button
                  type="button"
                  onClick={() => navigate('/booking?tab=history')}
                  className="px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  <CalendarCheck size={16} />
                  <span>Lịch sử đặt chỗ</span>
                </button>
              )}
            </div>

            {/* Main 2-Column Responsive Desktop Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN: Sticky Navigation Panel */}
              <aside className="lg:col-span-4 w-full flex flex-col gap-5 lg:sticky lg:top-20">
                {/* User Identity Card */}
                <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs relative overflow-hidden">
                  <div className="absolute -right-12 -top-12 w-32 h-32 rounded-full bg-[var(--primary)]/10 blur-2xl pointer-events-none"></div>
                  <div className="flex items-center gap-4 relative z-10">
                    <div className="w-16 h-16 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--primary)] font-bold text-lg shadow-inner relative flex-shrink-0 overflow-hidden">
                      {userProfile?.avatarUrl ? (
                        <img src={userProfile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(userProfile?.fullName)
                      )}
                      <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-[var(--status-avail)] border-2 border-[var(--bg-surface)]" title="Trạng thái trực tuyến"></span>
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-bold text-[var(--text-main)] truncate">
                          {userProfile?.fullName || 'Đang tải...'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] shrink-0">
                          {userProfile?.roleName || (role === 'admin' ? 'Admin' : role === 'manager' ? 'Quản lý' : role === 'staff' ? 'Nhân viên' : 'Khách hàng')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-[var(--text-muted)] truncate">
                          {userProfile?.email || 'Chưa có email'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-[var(--primary)]">phone_iphone</span>
                      <span>SĐT: {userProfile?.phoneNumber || 'Chưa cập nhật'}</span>
                    </span>
                  </div>

                  {/* Quick Action Button to Open Booking History */}
                  {isUser && (
                    <div className="mt-3 pt-3 border-t border-[var(--border-main)]">
                      <button
                        type="button"
                        onClick={() => navigate('/booking?tab=history')}
                        className="w-full py-2.5 px-3 rounded-xl bg-[var(--primary-soft)] hover:bg-[var(--primary)]/20 text-[var(--primary)] font-bold text-xs flex items-center justify-between border border-[var(--border-accent)] transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <CalendarCheck size={14} />
                          <span>Lịch sử đặt chỗ &amp; Vé đỗ</span>
                        </div>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Ví điện tử SPACEIN PAY Card (Visible to customer/user) */}
                {isUser && (
                  <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs relative overflow-hidden">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
                          <Wallet size={16} />
                        </div>
                        <span className="font-bold text-xs text-[var(--text-main)]">SPACEIN PAY</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        {wallet?.tier || 'Gold'} Member
                      </span>
                    </div>

                    <div className="my-2">
                      <span className="text-[11px] text-[var(--text-muted)] block">Số dư khả dụng</span>
                      <div className="text-xl font-black text-[var(--text-main)] tabular-nums">
                        {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--border-main)] flex items-center justify-between text-xs">
                      <span className="text-[var(--text-muted)]">Điểm thưởng:</span>
                      <span className="font-bold text-amber-400 tabular-nums">
                        {wallet?.points.toLocaleString('vi-VN') || 0} pts
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/wallet')}
                      className="mt-3 w-full py-2 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                    >
                      <span>Quản lý ví &amp; Nạp tiền</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
                {/* Main Navigation Group Lists */}
                <div className="bg-[var(--bg-surface)] rounded-2xl p-2.5 border border-[var(--border-main)] shadow-xs flex flex-col gap-3">
                  {/* Group 1: Account & Identity */}
                  <div>
                    <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Tài khoản &amp; Định danh</span>
                    <div className="mt-1 flex flex-col gap-1">
                      {/* Profile & Security: [admin, manager, staff, user] */}
                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'personal-info' ? 'bg-[var(--primary-soft)] text-[var(--primary-hover)] dark:text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-personal-info"
                        aria-current={activeSection === 'personal-info' ? 'page' : undefined}
                        onClick={() => setActiveSection('personal-info')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">manage_accounts</span>
                          <span className="text-xs sm:text-sm">Thông tin cá nhân &amp; Bảo mật</span>
                        </div>
                        <span aria-hidden="true" className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                      </button>

                      {/* Vehicle Management: Only for user, manager, staff (hidden for admin) */}
                      {canViewVehicles && (
                        <button
                          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent"
                          id="nav-vehicles"
                          onClick={() => navigate('/vehicles')}
                          type="button"
                        >
                          <div className="flex items-center gap-2.5">
                            <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[var(--primary)]">directions_car</span>
                            <div className="flex flex-col">
                              <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
                                {isManager
                                  ? 'Quản lý xe & Duyệt eKYC'
                                  : isStaff
                                    ? 'Tra cứu xe trong bãi'
                                    : 'Quản lý xe & Đăng ký biển số'}
                              </span>
                              {(isManager || isStaff) && (
                                <span className="text-[10px] text-[var(--primary)]">
                                  {isManager ? 'Phê duyệt giấy tờ & Whitelist' : 'Kiểm soát & Xử lý ngoại lệ barie'}
                                </span>
                              )}
                            </div>
                          </div>
                          <span aria-hidden="true" className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Group 2: Finance & News */}
                  {(canViewTransactions || canViewNotifications) && (
                    <div>
                      <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Tài chính &amp; Thông báo</span>
                      <div className="mt-1 flex flex-col gap-1">
                        {/* Booking History: [user] */}
                        {canViewTransactions && (
                          <button
                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent"
                            id="nav-bookings"
                            onClick={() => navigate('/booking?tab=history')}
                            type="button"
                          >
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[var(--primary)]">calendar_month</span>
                              <div className="flex flex-col">
                                <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">Lịch sử đặt chỗ</span>
                                <span className="text-[10px] text-[var(--text-muted)]">Tra cứu vé đỗ, trạng thái xe &amp; mã QR</span>
                              </div>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                          </button>
                        )}

                        {/* Transactions: [user] - Links to booking history */}
                        {canViewTransactions && (
                          <button
                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent"
                            id="nav-transactions"
                            onClick={() => navigate('/booking?tab=history')}
                            type="button"
                          >
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[var(--primary)]">receipt_long</span>
                              <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">Giao dịch &amp; Hóa đơn</span>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                          </button>
                        )}

                        {/* Notifications: [manager, staff, user] */}
                        {canViewNotifications && (
                          <button
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'notifications' ? 'bg-[var(--primary-soft)] text-[var(--primary-hover)] dark:text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                            id="nav-notifications"
                            aria-current={activeSection === 'notifications' ? 'page' : undefined}
                            onClick={() => setActiveSection('notifications')}
                            type="button"
                          >
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">notifications_active</span>
                              <span className="text-xs sm:text-sm">Trung tâm thông báo</span>
                            </div>
                            {unreadCount > 0 && (
                              <span className="min-w-5 h-5 px-1 rounded-full bg-[var(--primary)] text-[var(--bg-surface)] text-[10px] flex items-center justify-center font-bold">
                                {unreadCount}<span className="sr-only"> chưa đọc</span>
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Group 3: System & Support */}
                  {(canViewPrivacy || canViewSupport) && (
                    <div>
                      <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Hệ thống &amp; Hỗ trợ</span>
                      <div className="mt-1 flex flex-col gap-1">
                        {/* Privacy: [user] */}
                        {canViewPrivacy && (
                          <button
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'privacy' ? 'bg-[var(--primary-soft)] text-[var(--primary-hover)] dark:text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                            id="nav-privacy"
                            aria-current={activeSection === 'privacy' ? 'page' : undefined}
                            onClick={() => setActiveSection('privacy')}
                            type="button"
                          >
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">lock_person</span>
                              <span className="text-xs sm:text-sm">Quyền riêng tư &amp; Dữ liệu</span>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                          </button>
                        )}

                        {/* Support: [manager, staff, user] */}
                        {canViewSupport && (
                          <button
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'support' ? 'bg-[var(--primary-soft)] text-[var(--primary-hover)] dark:text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                            id="nav-support"
                            aria-current={activeSection === 'support' ? 'page' : undefined}
                            onClick={() => setActiveSection('support')}
                            type="button"
                          >
                            <div className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">support_agent</span>
                              <span className="text-xs sm:text-sm">Hỗ trợ 24/7</span>
                            </div>
                            <span className="w-2 h-2 rounded-full bg-[var(--secondary)]"></span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Action & System Info Footer */}
                  <div className="pt-2 border-t border-[var(--border-main)] flex flex-col gap-2">
                    <button
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--status-occ)] text-[var(--on-primary)] hover:brightness-110 font-bold text-xs transition-all cursor-pointer shadow-xs"
                      onClick={() => {
                        logout();
                        navigate('/login');
                      }}
                      type="button"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">logout</span>
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              </aside>

              {/* RIGHT COLUMN: Dynamic Content Area */}
              <section className="lg:col-span-8 w-full flex flex-col gap-6">
                <PersonalInfoTab isActive={activeSection === 'personal-info' || activeSection === 'security'} onProfileUpdated={refreshUserData} />
                {canViewTransactions && <TransactionsTab isActive={activeSection === 'transactions'} />}
                {canViewNotifications && <NotificationsTab isActive={activeSection === 'notifications'} />}
                {canViewPrivacy && <PrivacyTab isActive={activeSection === 'privacy'} />}
                {canViewSupport && <SupportTab isActive={activeSection === 'support'} />}
              </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default UserProfilePage;
