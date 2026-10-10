import React, { useState, useEffect } from 'react';
import { PersonalInfoTab } from './profile-tabs/PersonalInfoTab';
import { TransactionsTab } from './profile-tabs/TransactionsTab';
import { NotificationsTab } from './profile-tabs/NotificationsTab';
import { PrivacyTab } from './profile-tabs/PrivacyTab';
import { SupportTab } from './profile-tabs/SupportTab';
import { profileService } from '../../services/profileService';
import { userService, UserProfileData } from '../../services/api/user.service';
import { useNavigate } from 'react-router-dom';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotDetailFooter from '@/components/lot-detail/LotDetailFooter';
import { useUserStore } from '@/stores/useUserStore';

const getInitials = (name?: string): string => {
  if (!name || !name.trim()) return '--';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const UserProfilePage: React.FC = () => {
  const [userData, setUserData] = useState(() => profileService.getMockDataSync());
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const navigate = useNavigate();
  const { logout } = useUserStore();
  const [activeSection, setActiveSection] = useState('personal-info');

  const refreshUserData = () => {
    // 1. Fetch real user profile from GET /api/user/profile
    userService.getProfile().then(res => {
      if (res.data) {
        setUserProfile(res.data);
      }
    }).catch(() => {});

    // 2. Fetch ancillary data (transactions, debt, etc.)
    profileService.getSectionData('profile').then(data => {
      setUserData({ ...data });
    });
  };

  useEffect(() => {
    refreshUserData();
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
      <LotDetailHeader activeTab="profile" />

      <main className="flex-1 w-full bg-[var(--bg-page)]">
        <div className="flex flex-col w-full">
          <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] text-xs font-semibold">{userData.appVersion}</span>
                </div>
              </div>
              {/* Quick Session Telemetry */}
              <div className="flex items-center gap-3 p-2.5 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl shadow-xs">
                <div className="flex items-center gap-2 px-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-avail)] animate-pulse"></span>
                  <span className="text-xs text-[var(--text-main)]">Đồng bộ Cloud: {userData.lastSync}</span>
                </div>
                <div className="h-4 w-px bg-[var(--border-main)]"></div>
                <div className="flex items-center gap-1.5 px-2 text-xs text-[var(--text-muted)]">
                  <span>IP: {userData.ipAddress} ({userData.location})</span>
                </div>
              </div>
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
                        {userProfile?.roleName && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] shrink-0">
                            {userProfile.roleName}
                          </span>
                        )}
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
                      <span className="material-symbols-outlined text-[15px] text-[var(--primary)]">phone_iphone</span>
                      <span>SĐT: {userProfile?.phoneNumber || 'Chưa cập nhật'}</span>
                    </span>
                  </div>
                </div>

                {/* Outstanding Debt Alert Card (Styled with warning card tokens from lot-central) */}
                <div className="p-4 rounded-2xl border relative overflow-hidden bg-[var(--warning-card-bg)] border-[var(--warning-card-border)] text-[var(--warning-card-text)]">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500 flex-shrink-0">
                      <span className="material-symbols-outlined text-[20px]">warning</span>
                    </div>
                    <div className="flex flex-col flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[var(--warning-card-title)]">Công nợ quá hạn</span>
                        <span className="font-extrabold text-[var(--warning-card-title)]">{userData.debtAmount.toLocaleString('vi-VN')} ₫</span>
                      </div>
                      <p className="text-xs opacity-90 mt-1">
                        {userData.debtLocation}. Vui lòng tất toán để giữ tính năng mở barie tự động.
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <button className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold hover:bg-[var(--primary-hover)] transition-all flex-1 shadow-xs cursor-pointer" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                          Thanh toán ngay
                        </button>
                        <button className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] text-xs font-medium transition-colors cursor-pointer" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                          Chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Main Navigation Group Lists */}
                <div className="bg-[var(--bg-surface)] rounded-2xl p-2.5 border border-[var(--border-main)] shadow-xs flex flex-col gap-3">
                  {/* Group 1: Account & Identity */}
                  <div>
                    <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Tài khoản &amp; Định danh</span>
                    <div className="mt-1 flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'personal-info' ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-personal-info"
                        onClick={() => setActiveSection('personal-info')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-[20px]">manage_accounts</span>
                          <span className="text-xs sm:text-sm">Thông tin cá nhân &amp; Bảo mật</span>
                        </div>
                        <span className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                      </button>
                    </div>
                  </div>

                  {/* Group 2: Finance & News */}
                  <div>
                    <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Tài chính &amp; Thông báo</span>
                    <div className="mt-1 flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'transactions' ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-transactions"
                        onClick={() => setActiveSection('transactions')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                          <span className="text-xs sm:text-sm">Giao dịch &amp; Hóa đơn</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 border border-red-500/20 text-[10px] font-bold">{userData.debtCount} nợ</span>
                      </button>

                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'notifications' ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-notifications"
                        onClick={() => setActiveSection('notifications')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-[20px]">notifications_active</span>
                          <span className="text-xs sm:text-sm">Trung tâm thông báo</span>
                        </div>
                        <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] flex items-center justify-center font-bold">{userData.notificationsCount}</span>
                      </button>
                    </div>
                  </div>

                  {/* Group 3: System & Support */}
                  <div>
                    <span className="px-3 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Hệ thống &amp; Hỗ trợ</span>
                    <div className="mt-1 flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'privacy' ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-privacy"
                        onClick={() => setActiveSection('privacy')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-[20px]">lock_person</span>
                          <span className="text-xs sm:text-sm">Quyền riêng tư &amp; Dữ liệu</span>
                        </div>
                        <span className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>
                      </button>

                      <button
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${activeSection === 'support' ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--border-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-transparent'}`}
                        id="nav-support"
                        onClick={() => setActiveSection('support')}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="material-symbols-outlined text-[20px]">support_agent</span>
                          <span className="text-xs sm:text-sm">Hỗ trợ 24/7</span>
                        </div>
                        <span className="w-2 h-2 rounded-full bg-[var(--secondary)]"></span>
                      </button>
                    </div>
                  </div>

                  {/* Action & System Info Footer */}
                  <div className="pt-2 border-t border-[var(--border-main)] flex flex-col gap-2">
                    <button
                      className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-red-500/15 text-red-400 hover:text-red-500 border border-[var(--border-main)] text-xs font-semibold transition-colors cursor-pointer"
                      onClick={() => {
                        logout();
                        navigate('/login');
                      }}
                      type="button"
                    >
                      <span className="material-symbols-outlined text-[18px]">logout</span>
                      <span>Đăng xuất tài khoản</span>
                    </button>
                    <div className="flex items-center justify-between px-2 text-[10px] text-[var(--text-dim)]">
                      <span>Hệ thống SpaceIn VN</span>
                      <span>Bảo mật 256-bit AES</span>
                    </div>
                  </div>
                </div>
              </aside>

              {/* RIGHT COLUMN: Dynamic Content Area */}
              <main className="lg:col-span-8 w-full flex flex-col gap-6">
                <PersonalInfoTab isActive={activeSection === 'personal-info' || activeSection === 'security'} onProfileUpdated={refreshUserData} />
                <TransactionsTab isActive={activeSection === 'transactions'} />
                <NotificationsTab isActive={activeSection === 'notifications'} />
                <PrivacyTab isActive={activeSection === 'privacy'} />
                <SupportTab isActive={activeSection === 'support'} />
              </main>
            </div>
          </div>
        </div>
      </main>

      <LotDetailFooter />
    </div>
  );
};

export default UserProfilePage;
