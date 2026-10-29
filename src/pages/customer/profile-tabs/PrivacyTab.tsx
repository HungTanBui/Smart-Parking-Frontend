import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { profileService, UserData } from '../../../services/mock/profileService';

export const PrivacyTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('privacy').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-privacy">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <>
          <div className="bg-surface-container p-space-md rounded-xl shadow-md">
            <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
              UNIMPLEMENTED
            </span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">Quyền riêng tư &amp; Dữ liệu cá nhân</h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">Toàn quyền kiểm soát, trích xuất dữ liệu GPS hành trình và lịch sử đối thoại với AI trợ lý.</p>
          </div>
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-md">
            <h3 className="font-title-md text-title-md text-on-surface">Lưu trữ hành trình &amp; AI Smart Assistant</h3>
            <div className="flex items-center justify-between p-space-md bg-surface-container-low rounded-xl">
              <div>
                <span className="font-body-md text-body-md font-semibold text-on-surface">Xoá toàn bộ lịch sử trò chuyện AI Chatbot</span>
                <p className="font-body-sm text-body-sm text-on-surface-variant">Dữ liệu hỏi đường, gợi ý ô đỗ gần nhất và hội thoại CSKH tự động.</p>
              </div>
              <button className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-error-container/20 text-error text-body-sm font-semibold transition-colors" onClick={() => toast.info('Chức năng này hiện chưa được triển khai!')} type="button">
                Xóa ngay
              </button>
            </div>
            {/* Danger Zone: Account Deletion */}
            <div className="mt-space-md p-space-md bg-error-container/10 rounded-xl flex flex-col gap-space-md">
              <span className="font-title-md text-title-md text-error flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px]">delete_forever</span> Vùng nguy hiểm: Yêu cầu xoá tài khoản
              </span>
              {/* Scenario A: Blocked due to Debt */}
              <div className="p-space-sm bg-surface-container-low rounded-lg flex items-start gap-space-sm">
                <span className="material-symbols-outlined text-error text-[20px] flex-shrink-0 mt-0.5">block</span>
                <div className="flex flex-col text-body-sm">
                  <span className="font-semibold text-error">Kịch bản hiện tại: Bị khoá yêu cầu xoá</span>
                  <span className="text-on-surface-variant">Bạn đang có khoản công nợ <strong>{data.debtAmount.toLocaleString('vi-VN')} ₫</strong> chưa quyết toán. Theo điều khoản dịch vụ SpaceIn, tài khoản chỉ được phép xoá khi số dư nợ bằng 0 ₫.</span>
                </div>
              </div>
              {/* Button disabled state */}
              <button className="self-start px-space-md py-2.5 rounded-lg bg-surface-container-highest text-outline cursor-not-allowed font-body-md font-semibold" disabled type="button">
                Xoá vĩnh viễn tài khoản (Đang bị khoá)
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
