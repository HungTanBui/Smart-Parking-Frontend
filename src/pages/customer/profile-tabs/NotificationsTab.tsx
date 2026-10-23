import React, { useState, useEffect } from 'react';
import { profileService, UserData } from '../../../services/mock/profileService';

export const NotificationsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('notifications').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-notifications">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <>
          <div className="bg-surface-container p-space-md rounded-xl shadow-md flex items-center justify-between">
            <div>
              <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                UNIMPLEMENTED
              </span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Trung tâm thông báo &amp; Cài đặt đẩy</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">Quản lý kênh tiếp nhận thông điệp an toàn, biến động số dư và cảnh báo vị trí đỗ.</p>
            </div>
            <button className="text-primary hover:underline text-body-sm font-medium" type="button">Đánh dấu đã đọc tất cả</button>
          </div>
          {/* Notification Toggles Card */}
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
            <h3 className="font-title-md text-title-md text-on-surface">Cài đặt kênh thông báo bắt buộc &amp; tùy chọn</h3>
            <div className="flex items-center justify-between py-2 border-b border-surface-container-highest/30">
              <div className="flex flex-col">
                <span className="font-body-md text-body-md text-on-surface font-semibold">Cảnh báo an ninh &amp; Xác thực (MFA / Đăng nhập lạ)</span>
                <span className="text-body-sm text-outline">Bắt buộc theo chuẩn hệ thống. Không thể vô hiệu hoá.</span>
              </div>
              <div className="w-12 h-6 rounded-full bg-primary/40 flex items-center px-1 cursor-not-allowed opacity-60">
                <div className="w-4 h-4 rounded-full bg-primary transform translate-x-6"></div>
              </div>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-surface-container-highest/30">
              <div className="flex flex-col">
                <span className="font-body-md text-body-md text-on-surface font-semibold">Biến động số dư &amp; Công nợ bãi xe</span>
                <span className="text-body-sm text-on-surface-variant">Nhận thông báo khi xe qua cổng check-in / check-out.</span>
              </div>
              <div className="w-12 h-6 rounded-full bg-primary flex items-center px-1 cursor-pointer">
                <div className="w-4 h-4 rounded-full bg-on-primary transform translate-x-6 transition-transform"></div>
              </div>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex flex-col">
                <span className="font-body-md text-body-md text-on-surface font-semibold">Khuyến mãi giờ vàng &amp; Điểm thưởng bãi đỗ mới</span>
                <span className="text-body-sm text-on-surface-variant">Tin tức chiết khấu 20% tại các khu trung tâm thương mại.</span>
              </div>
              <div className="w-12 h-6 rounded-full bg-surface-container-highest flex items-center px-1 cursor-pointer">
                <div className="w-4 h-4 rounded-full bg-outline transition-transform"></div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
