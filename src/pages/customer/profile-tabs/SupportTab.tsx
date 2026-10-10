import React, { useState, useEffect } from 'react';
import { profileService, UserData } from '../../../services/profileService';

export const SupportTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('support').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-support">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Trung tâm hỗ trợ &amp; Trợ giúp 24/7</h2>
          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
            UNIMPLEMENTED
          </span>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Liên hệ nhân viên hỗ trợ kỹ thuật hoặc tra cứu câu hỏi thường gặp về dịch vụ gửi xe thông minh.
          </p>
          <div className="flex flex-col sm:flex-row gap-space-md mt-2">
            <div className="p-space-md bg-surface-container-low rounded-xl flex-1 flex flex-col gap-1">
              <span className="font-title-md text-on-surface">Hotline hỗ trợ khẩn cấp</span>
              <span className="text-primary font-bold text-[18px]">1900 6868</span>
              <span className="text-body-sm text-outline">Hỗ trợ 24/7 kể cả ngày lễ</span>
            </div>
            <div className="p-space-md bg-surface-container-low rounded-xl flex-1 flex flex-col gap-1">
              <span className="font-title-md text-on-surface">Email chăm sóc khách hàng</span>
              <span className="text-primary font-bold text-[16px]">support@spacein.vn</span>
              <span className="text-body-sm text-outline">Phản hồi trong vòng 2 giờ làm việc</span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
