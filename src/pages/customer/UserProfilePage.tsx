import React, { useState } from 'react';
import { SecurityTab } from './profile-tabs/SecurityTab';
import { PersonalInfoTab } from './profile-tabs/PersonalInfoTab';
import { TransactionsTab } from './profile-tabs/TransactionsTab';
import { NotificationsTab } from './profile-tabs/NotificationsTab';
import { PrivacyTab } from './profile-tabs/PrivacyTab';
import { SupportTab } from './profile-tabs/SupportTab';
import { profileService } from '../../services/profileService';
import { useNavigate } from 'react-router-dom';

const UserProfilePage: React.FC = () => {
  const UserData = profileService.getMockDataSync();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('personal-info');

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="h-16 max-w-[1440px] mx-auto px-margin flex items-center justify-between gap-space-lg">
          <div className="flex items-center gap-space-sm">
            <img
              alt="Brand logo"
              className="h-8 w-auto object-contain"
              src="/logo_icon.jpg"
            />
            <img
              src="/logo_name.jpg"
              alt="SPACEIN"
              className="h-5 w-auto object-contain ml-space-xs"
            />
          </div>
          <nav className="hidden md:flex items-center gap-space-xs" data-active-classes="bg-primary-container text-on-primary-container font-title-md">
            <a className="px-space-md py-space-xs rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors font-body-md text-body-md" data-path="trang-chu" href="#">Trang chủ</a>
            <a className="px-space-md py-space-xs rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors font-body-md text-body-md" data-path="tim-bai" href="#">Tìm bãi</a>
            <a className="px-space-md py-space-xs rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors font-body-md text-body-md" data-path="dat-cho" href="#">Đặt chỗ</a>
            <a className="px-space-md py-space-xs rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors font-body-md text-body-md" data-path="xe" href="#">Xe</a>
            <a className="px-space-md py-space-xs rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors font-body-md text-body-md" data-path="toi" href="#">Tôi</a>
          </nav>
          <div className="flex items-center gap-space-md">
            <button aria-label="Thông báo hệ thống" className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors relative" type="button">
              <span className="material-symbols-outlined text-[22px]">notifications</span>
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary-container"></span>
            </button>
            <div className="flex items-center gap-space-sm pl-space-sm">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-on-primary text-[18px]">person</span>
              </div>
              <span className="hidden lg:inline-block font-title-md text-title-md text-on-surface">{UserData.name}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="w-full pt-16 bg-surface-container-lowest min-h-screen">
        <div className="flex flex-col w-full">
          <div className="w-full max-w-[1200px] mx-auto px-margin py-space-xl">
            {/* Top Metadata Header */}
            <div className="flex flex-wrap items-center justify-between gap-space-md mb-space-xl">
              <div className="flex flex-col gap-space-xs">
                <div className="flex items-center gap-space-xs font-label-code text-label-code text-on-surface-variant">
                  <span className="text-primary font-semibold">MY ACCOUNT</span>
                  <span>/</span>
                  <span className="text-on-surface" id="current-breadcrumb">{{
                    'personal-info': 'Personal Information',
                    'security': 'Account Security',
                    'transactions': 'Transactions & Billing',
                    'notifications': 'Notification Center',
                    'privacy': 'Privacy & Data',
                    'support': 'Help & Support',
                  }[activeSection] || ''}</span>
                </div>
                <div className="flex items-center gap-space-sm">
                  <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">Hồ sơ &amp; Cài đặt</h1>
                  <span className="px-space-sm py-0.5 rounded-full bg-surface-container-high text-primary font-label-code text-label-code">{UserData.appVersion}</span>
                </div>
              </div>
              {/* Quick Session Telemetry */}
              <div className="flex items-center gap-space-md p-space-sm bg-surface-container rounded-xl shadow-sm">
                <div className="flex items-center gap-space-sm px-space-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse"></span>
                  <span className="font-body-sm text-body-sm text-on-surface">Đồng bộ Cloud: {UserData.lastSync}</span>
                </div>
                <div className="h-4 w-px bg-surface-container-highest"></div>
                <div className="flex items-center gap-space-xs px-space-sm font-label-code text-label-code text-on-surface-variant">
                  <span>IP: {UserData.ipAddress} ({UserData.location})</span>
                </div>
              </div>
            </div>

            {/* Main 2-Column Responsive Desktop Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
              {/* LEFT COLUMN: Sticky Navigation Panel */}
              <aside className="lg:col-span-4 w-full flex flex-col gap-space-lg lg:sticky lg:top-20">
                {/* User Identity Card */}
                <div className="bg-surface-container p-space-md rounded-xl shadow-md relative overflow-hidden">
                  <div className="absolute -right-12 -top-12 w-32 h-32 rounded-full bg-primary/10 blur-2xl pointer-events-none"></div>
                  <div className="flex items-center gap-space-md relative z-10">
                    <div className="w-16 h-16 rounded-full bg-surface-container-highest flex items-center justify-center text-primary font-label-numeric text-label-numeric shadow-inner relative flex-shrink-0">
                      {UserData.initials}
                      <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-primary border-2 border-surface-container" title="Trạng thái trực tuyến"></span>
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-space-xs">
                        <span className="font-title-md text-title-md text-on-surface truncate">{UserData.name}</span>
                        <span className="material-symbols-outlined text-primary text-[18px]" title="Tài khoản hoạt động">verified</span>
                      </div>
                      <span className="font-body-sm text-body-sm text-on-surface-variant truncate">{UserData.emailMasked}</span>
                    </div>
                  </div>
                  <div className="mt-space-md pt-space-sm flex items-center justify-between text-on-surface-variant font-body-sm text-body-sm">
                    <span>SĐT: {UserData.phone}</span>
                    <span className="font-label-code text-label-code text-on-surface">UID: {UserData.uid}</span>
                  </div>
                </div>

                {/* Outstanding Debt Alert Card */}
                <div className="bg-surface-container p-space-md rounded-xl shadow-md relative overflow-hidden bg-gradient-to-br from-surface-container via-surface-container to-error-container/20">
                  <div className="flex items-start gap-space-sm">
                    <div className="p-2 rounded-lg bg-error-container/40 text-error flex-shrink-0">
                      <span className="material-symbols-outlined text-[20px]">warning</span>
                    </div>
                    <div className="flex flex-col flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-body-md text-body-md font-semibold text-error">Công nợ quá hạn</span>
                        <span className="font-label-numeric text-label-numeric text-error">{UserData.debtAmount.toLocaleString('vi-VN')} ₫</span>
                      </div>
                      <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                        {UserData.debtLocation}. Vui lòng tất toán để giữ tính năng mở barie tự động.
                      </p>
                      <div className="mt-space-sm flex items-center gap-space-xs">
                        <button className="px-space-md py-2 rounded-lg bg-error text-on-error font-body-md text-body-md font-semibold hover:opacity-95 transition-all text-center flex-1 shadow-sm" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                          Thanh toán ngay
                        </button>
                        <button className="px-space-sm py-2 rounded-lg bg-surface-container-high text-on-surface font-body-sm text-body-sm hover:bg-surface-container-highest transition-colors" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                          Chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Main Navigation Group Lists */}
                <div className="bg-surface-container rounded-xl p-space-sm shadow-md flex flex-col gap-space-md">
                  {/* Group 1: Account & Identity */}
                  <div>
                    <span className="px-space-sm text-[11px] font-label-badge uppercase tracking-wider text-outline font-semibold">Account &amp; Identity</span>
                    <div className="mt-space-xs flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all ${activeSection === 'personal-info' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-personal-info"
                        onClick={() => setActiveSection('personal-info')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">person</span>
                          <span className="font-body-md text-body-md">Personal Information</span>
                        </div>
                        <span className="material-symbols-outlined text-[16px] text-outline">chevron_right</span>
                      </button>

                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all shadow-sm ${activeSection === 'security' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-security"
                        onClick={() => setActiveSection('security')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">security</span>
                          <span className="font-body-md text-body-md">Account Security (MFA)</span>
                        </div>
                        <span className="w-2 h-2 rounded-full bg-primary"></span>
                      </button>
                    </div>
                  </div>

                  {/* Group 2: Finance & News */}
                  <div>
                    <span className="px-space-sm text-[11px] font-label-badge uppercase tracking-wider text-outline font-semibold">Finance &amp; News</span>
                    <div className="mt-space-xs flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all ${activeSection === 'transactions' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-transactions"
                        onClick={() => setActiveSection('transactions')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                          <span className="font-body-md text-body-md">Transactions &amp; Billing</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-badge text-label-badge font-bold">{UserData.debtCount} nợ</span>
                      </button>

                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all ${activeSection === 'notifications' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-notifications"
                        onClick={() => setActiveSection('notifications')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">notifications_active</span>
                          <span className="font-body-md text-body-md">Notification Center</span>
                        </div>
                        <span className="w-5 h-5 rounded-full bg-primary text-on-primary font-label-badge text-label-badge flex items-center justify-center font-bold">{UserData.notificationsCount}</span>
                      </button>
                    </div>
                  </div>

                  {/* Group 3: System & Support */}
                  <div>
                    <span className="px-space-sm text-[11px] font-label-badge uppercase tracking-wider text-outline font-semibold">System &amp; Support</span>
                    <div className="mt-space-xs flex flex-col gap-1">
                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all ${activeSection === 'privacy' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-privacy"
                        onClick={() => setActiveSection('privacy')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">lock_person</span>
                          <span className="font-body-md text-body-md">Privacy &amp; Data</span>
                        </div>
                        <span className="material-symbols-outlined text-[16px] text-outline">chevron_right</span>
                      </button>

                      <button
                        className={`w-full flex items-center justify-between px-space-md py-2.5 rounded-lg text-left transition-all ${activeSection === 'support' ? 'bg-surface-container-high text-primary font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'}`}
                        id="nav-support"
                        onClick={() => setActiveSection('support')}
                        type="button"
                      >
                        <div className="flex items-center gap-space-sm">
                          <span className="material-symbols-outlined text-[20px]">support_agent</span>
                          <span className="font-body-md text-body-md">Help &amp; Support 24/7</span>
                        </div>
                        <span className="w-2 h-2 rounded-full bg-secondary"></span>
                      </button>
                    </div>
                  </div>

                  {/* Action & System Info Footer */}
                  <div className="pt-space-sm border-t border-surface-container-highest/60 flex flex-col gap-space-sm">
                    <button className="w-full flex items-center justify-center gap-space-sm py-2.5 px-space-md rounded-lg bg-surface-container-high hover:bg-error-container/20 text-error font-body-md text-body-md transition-colors" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                      <span className="material-symbols-outlined text-[18px]">logout</span>
                      <span>Đăng xuất tài khoản</span>
                    </button>
                    <div className="flex items-center justify-between px-space-xs text-[11px] text-outline font-label-code">
                      <span>Hệ thống SpaceIn VN</span>
                      <span>Bảo mật 256-bit AES</span>
                    </div>
                  </div>
                </div>
              </aside>

              {/* RIGHT COLUMN: Dynamic Content Area */}
              <main className="lg:col-span-8 w-full flex flex-col gap-space-lg">
                <SecurityTab isActive={activeSection === 'security'} />
                <PersonalInfoTab isActive={activeSection === 'personal-info'} />
                <TransactionsTab isActive={activeSection === 'transactions'} />
                <NotificationsTab isActive={activeSection === 'notifications'} />
                <PrivacyTab isActive={activeSection === 'privacy'} />
                <SupportTab isActive={activeSection === 'support'} />
              </main>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full bg-surface-container-low py-space-lg mt-auto">
        <div className="max-w-[1440px] mx-auto px-margin flex flex-col md:flex-row items-center justify-between gap-space-md text-on-surface-variant font-body-sm text-body-sm">
          <span>© 2025 SpaceIn Vietnam. Quản trị hạ tầng đỗ xe đô thị thông minh.</span>
          <div className="flex items-center gap-space-lg">
            <a className="hover:text-on-surface transition-colors" href="#">Điều khoản</a>
            <a className="hover:text-on-surface transition-colors" href="#">Bảo mật</a>
            <a className="hover:text-on-surface transition-colors" href="#">Hỗ trợ kỹ thuật 24/7</a>
          </div>
        </div>
      </footer>
    </>
  );
};

export default UserProfilePage;
