import React, { useState, useEffect } from 'react';
import { profileService, UserData } from '../../../services/profileService';

export const SecurityTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('security').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-security">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <>
          {/* Banner Section Description */}
          <div className="bg-surface-container p-space-md rounded-xl shadow-md flex items-center justify-between">
            <div className="flex flex-col">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Bảo mật tài khoản &amp; Xác thực (MFA)</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                Quản lý các cấp độ an toàn, thiết bị đã xác thực và khoá bảo mật sinh trắc học theo chuẩn FIDO2.
              </p>
            </div>
            <div className="p-3 bg-surface-container-high rounded-xl text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">shield</span>
            </div>
          </div>
          {/* Card 1: Password Management */}
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
              <div className="flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-[22px]">key</span>
                </div>
                <div>
                  <h3 className="font-title-md text-title-md text-on-surface">Mật khẩu đăng nhập</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Lần đổi mật khẩu gần nhất: <span className="text-on-surface font-semibold">{data.passwordLastChanged}</span></p>
                </div>
              </div>
              <button className="px-space-md py-2.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-md text-body-md font-medium transition-colors flex items-center gap-space-xs self-start sm:self-auto" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                <span className="material-symbols-outlined text-[18px]">edit</span>
                <span>Đổi mật khẩu</span>
              </button>
            </div>
            {/* In-line Password Change Dropdown Mock */}
            <div className="hidden p-space-md bg-surface-container-low rounded-xl flex flex-col gap-space-md transition-all" id="pwd-modal">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                <div>
                  <label className="block font-body-sm text-body-sm text-on-surface-variant mb-1">Mật khẩu hiện tại</label>
                  <input className="w-full h-11 px-4 rounded-lg bg-surface-container-high text-on-surface text-body-md focus:outline-none focus:ring-1 focus:ring-primary" type="password" value="••••••••••••" />
                </div>
                <div>
                  <label className="block font-body-sm text-body-sm text-on-surface-variant mb-1">Mật khẩu mới</label>
                  <input className="w-full h-11 px-4 rounded-lg bg-surface-container-high text-on-surface text-body-md focus:outline-none focus:ring-1 focus:ring-primary" placeholder="Nhập ít nhất 8 ký tự" type="password" />
                </div>
              </div>
              {/* 4 Quality Check Criteria */}
              <div>
                <span className="font-body-sm text-body-sm text-on-surface-variant block mb-2">Độ mạnh mật khẩu: <strong className="text-primary font-label-code">TỐT (85%)</strong></span>
                <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden flex gap-1">
                  <div className="h-full w-1/4 bg-primary rounded-full"></div>
                  <div className="h-full w-1/4 bg-primary rounded-full"></div>
                  <div className="h-full w-1/4 bg-primary rounded-full"></div>
                  <div className="h-full w-1/4 bg-surface-container-highest rounded-full"></div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-body-sm">
                  <span className="flex items-center gap-1 text-primary"><span className="material-symbols-outlined text-[16px]">check_circle</span> Ít nhất 8 ký tự</span>
                  <span className="flex items-center gap-1 text-primary"><span className="material-symbols-outlined text-[16px]">check_circle</span> Ký tự viết hoa &amp; thường</span>
                  <span className="flex items-center gap-1 text-primary"><span className="material-symbols-outlined text-[16px]">check_circle</span> Chữ số (0-9)</span>
                  <span className="flex items-center gap-1 text-on-surface-variant"><span className="material-symbols-outlined text-[16px]">radio_button_unchecked</span> Ký tự đặc biệt (!@#$)</span>
                </div>
              </div>
              <div className="flex justify-end gap-space-sm pt-2">
                <button className="px-space-md py-2 rounded-lg text-on-surface-variant hover:text-on-surface font-body-md text-body-md" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">Hủy</button>
                <button className="px-space-md py-2 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-90" type="button">Lưu thay đổi</button>
              </div>
            </div>
          </div>
          {/* Card 2: 2-Factor Authentication (MFA) */}
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm pb-space-sm border-b border-surface-container-highest/40">
              <div className="flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined text-[22px]">phonelink_lock</span>
                </div>
                <div>
                  <div className="flex items-center gap-space-xs">
                    <h3 className="font-title-md text-title-md text-on-surface">Xác thực hai yếu tố (2FA / MFA)</h3>
                    <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-badge text-label-badge font-bold">ĐANG BẬT</span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Bảo vệ tài khoản bằng mã TOTP từ Google Authenticator hoặc Apple Keychain.</p>
                </div>
              </div>
              <button className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-md text-body-md transition-colors flex items-center gap-space-xs" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                <span>Xem 10 mã khôi phục</span>
              </button>
            </div>
            {/* Expandable Backup Codes Panel */}
            <div className="hidden p-space-md bg-surface-container-low rounded-xl" id="backup-codes">
              <div className="flex items-center justify-between mb-space-sm">
                <span className="font-body-md text-body-md text-on-surface font-semibold">10 Mã dự phòng dùng một lần:</span>
                <button className="text-primary text-body-sm hover:underline flex items-center gap-1" type="button">
                  <span className="material-symbols-outlined text-[16px]">content_copy</span> Sao chép tất cả
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-label-code text-label-code">
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">8392-1029</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">4410-9281</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">1928-3012</span>
                <span className="p-2 bg-surface-container rounded text-center text-outline line-through" title="Đã sử dụng">7721-0091</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">5829-4100</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">9012-3341</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">2201-9984</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">4310-8812</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">6719-2210</span>
                <span className="p-2 bg-surface-container rounded text-center text-on-surface">8841-5520</span>
              </div>
              <p className="mt-2 text-[12px] text-outline">Lưu giữ mã ở nơi an toàn. Mỗi mã chỉ dùng để đăng nhập được 01 lần duy nhất khi mất điện thoại.</p>
            </div>
            {/* Interactive Authenticator Device Mockup */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-space-md items-center bg-surface-container-low p-space-md rounded-xl">
              <div className="md:col-span-4 flex flex-col items-center justify-center p-space-sm bg-surface-container rounded-lg">
                {/* Inline SVG QR Code Visual */}
                <svg className="w-32 h-32 text-on-surface p-1 bg-surface-container-highest rounded-lg" fill="currentColor" viewBox="0 0 100 100">
                  <rect fill="none" height="24" stroke="currentColor" strokeWidth="4" width="24" x="10" y="10"></rect>
                  <rect height="12" width="12" x="16" y="16"></rect>
                  <rect fill="none" height="24" stroke="currentColor" strokeWidth="4" width="24" x="66" y="10"></rect>
                  <rect height="12" width="12" x="72" y="16"></rect>
                  <rect fill="none" height="24" stroke="currentColor" strokeWidth="4" width="24" x="10" y="66"></rect>
                  <rect height="12" width="12" x="16" y="72"></rect>
                  <rect height="8" width="8" x="42" y="14"></rect>
                  <rect height="8" width="8" x="42" y="30"></rect>
                  <rect height="8" width="8" x="14" y="44"></rect>
                  <rect height="8" width="8" x="30" y="44"></rect>
                  <rect height="14" width="14" x="44" y="44"></rect>
                  <rect height="8" width="8" x="66" y="44"></rect>
                  <rect height="8" width="8" x="80" y="44"></rect>
                  <rect height="8" width="8" x="44" y="70"></rect>
                  <rect height="8" width="8" x="70" y="70"></rect>
                  <rect height="8" width="8" x="80" y="80"></rect>
                  <rect height="8" width="8" x="60" y="80"></rect>
                </svg>
                <span className="mt-2 font-label-code text-label-code text-primary font-bold">KHOÁ: SPVN-4482-XA</span>
              </div>
              <div className="md:col-span-8 flex flex-col gap-space-sm">
                <span className="font-title-md text-title-md text-on-surface">Kiểm tra đồng bộ khoá số</span>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Nhập mã 6 chữ số từ ứng dụng để kiểm tra độ trễ xác thực thời gian thực (Time-drift sync).
                </p>
                <div className="flex items-center gap-space-xs mt-1">
                  <input className="w-40 h-11 px-3 text-center tracking-widest font-label-numeric text-label-numeric bg-surface-container-high rounded-lg text-primary focus:outline-none focus:ring-1 focus:ring-primary" maxLength={6} placeholder="000 000" type="text" />
                  <button className="px-space-md py-2.5 h-11 bg-primary text-on-primary font-body-md text-body-md font-semibold rounded-lg hover:opacity-90 transition-opacity" type="button">
                    Xác nhận mã
                  </button>
                </div>
                <span className="text-body-sm text-outline">Chu kỳ đổi mã 30s. Lần làm mới tiếp theo sau 14 giây.</span>
              </div>
            </div>
          </div>
          {/* Card 3: Active Device Management */}
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-title-md text-title-md text-on-surface">Thiết bị đang đăng nhập</h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant">Đang có {data.activeDevicesCount} thiết bị duy trì phiên truy cập mã hoá an toàn.</p>
              </div>
              <button className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-error-container/20 text-error font-body-sm text-body-sm font-semibold transition-colors" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
                Đăng xuất tất cả thiết bị khác
              </button>
            </div>
            <div className="flex flex-col gap-space-sm">
              {/* Device 1: Current Desktop */}
              <div className="flex items-center justify-between p-space-md bg-surface-container-low rounded-xl">
                <div className="flex items-center gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-[24px]">laptop_mac</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-space-xs">
                      <span className="font-body-md text-body-md font-semibold text-on-surface">{data.devices[0].name}</span>
                      <span className="px-2 py-0.5 rounded bg-primary/20 text-primary font-label-badge text-label-badge font-bold">THIẾT BỊ NÀY</span>
                    </div>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">{data.devices[0].details}</span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-primary text-[20px]" title="Phiên chính chủ">lock</span>
              </div>
              {/* Device 2: Mobile iPhone */}
              <div className="flex items-center justify-between p-space-md bg-surface-container-low rounded-xl">
                <div className="flex items-center gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-surface-container-high text-on-surface-variant flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-[24px]">phone_iphone</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-space-xs">
                      <span className="font-body-md text-body-md font-semibold text-on-surface">{data.devices[1].name}</span>
                    </div>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">{data.devices[1].details}</span>
                  </div>
                </div>
                <button className="px-space-md py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-error text-body-sm transition-colors" type="button">
                  Đăng xuất
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
