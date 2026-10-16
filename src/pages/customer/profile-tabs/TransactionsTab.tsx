import React, { useState, useEffect } from 'react';
import { profileService, UserData } from '../../../services/profileService';

export const TransactionsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('transactions').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-transactions">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <>
          <div className="bg-surface-container p-space-md rounded-xl shadow-md flex items-center justify-between">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Giao dịch &amp; Xuất hoá đơn VAT</h2>
              <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                UNIMPLEMENTED
              </span>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">Lịch sử thanh toán trạm đỗ, đối soát công nợ tự động và xuất hóa đơn điện tử.</p>
            </div>
            <button className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-sm text-body-sm flex items-center gap-1" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
              <span className="material-symbols-outlined text-[18px]">download</span> Xuất Excel
            </button>
          </div>
          {/* Outstanding Balance Banner */}
          <div className="p-space-md bg-surface-container rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-space-md">
              <div className="w-12 h-12 rounded-xl bg-error-container text-on-error flex items-center justify-center font-bold">
                <span className="material-symbols-outlined text-[24px]">receipt</span>
              </div>
              <div>
                <span className="font-body-sm text-body-sm text-on-surface-variant">Tổng dư nợ chờ quyết toán:</span>
                <div className="font-label-numeric text-[24px] text-error">{data.debtAmount.toLocaleString('vi-VN')} ₫</div>
              </div>
            </div>
            <button className="px-space-lg py-2.5 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-95 shadow-md" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">
              Tất toán ngay qua VietQR
            </button>
          </div>
          {/* Transaction Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button className="px-4 py-1.5 rounded-full bg-primary/20 text-primary font-body-sm font-semibold" type="button">Tất cả (24)</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface font-body-sm" type="button">Đã thanh toán (22)</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-error hover:bg-surface-container-high font-body-sm" type="button">Công nợ (1)</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface font-body-sm" type="button">Đã hoàn tiền (1)</button>
          </div>
          {/* Transaction Table */}
          <div className="bg-surface-container rounded-xl shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-body-sm text-body-sm">
                <thead className="bg-surface-container-high text-outline font-label-badge uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-space-md">Thời gian / Mã đơn</th>
                    <th className="p-space-md">Địa điểm bãi đỗ</th>
                    <th className="p-space-md">Biển số</th>
                    <th className="p-space-md text-right">Số tiền</th>
                    <th className="p-space-md text-center">Trạng thái</th>
                    <th className="p-space-md text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-highest/40">
                  <tr className="hover:bg-surface-container-high/40 transition-colors">
                    <td className="p-space-md">
                      <div className="font-semibold text-on-surface">{data.transactions[0].date}</div>
                      <div className="font-label-code text-[11px] text-outline">{data.transactions[0].id}</div>
                    </td>
                    <td className="p-space-md text-on-surface">{data.transactions[0].location}</td>
                    <td className="p-space-md font-label-code text-on-surface font-semibold">{data.transactions[0].plate}</td>
                    <td className="p-space-md text-right font-label-numeric text-error font-bold">{data.debtAmount.toLocaleString('vi-VN')} ₫</td>
                    <td className="p-space-md text-center">
                      <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error font-label-badge text-[11px]">Chưa thanh toán</span>
                    </td>
                    <td className="p-space-md text-right">
                      <button className="text-primary hover:underline font-medium" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">Xuất VAT</button>
                    </td>
                  </tr>
                  <tr className="hover:bg-surface-container-high/40 transition-colors">
                    <td className="p-space-md">
                      <div className="font-semibold text-on-surface">{data.transactions[1].date}</div>
                      <div className="font-label-code text-[11px] text-outline">{data.transactions[1].id}</div>
                    </td>
                    <td className="p-space-md text-on-surface">{data.transactions[1].location}</td>
                    <td className="p-space-md font-label-code text-on-surface font-semibold">{data.transactions[0].plate}</td>
                    <td className="p-space-md text-right font-label-numeric text-on-surface font-bold">{data.transactions[1].amount.toLocaleString('vi-VN')} ₫</td>
                    <td className="p-space-md text-center">
                      <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-badge text-[11px]">Thành công</span>
                    </td>
                    <td className="p-space-md text-right">
                      <span className="text-outline">Đã xuất VAT</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {/* VAT Form Accordion */}
            <div className="hidden p-space-md bg-surface-container-low border-t border-surface-container-highest/60 flex flex-col gap-space-md" id="vat-modal">
              <div className="flex items-center justify-between">
                <span className="font-title-md text-title-md text-on-surface">Yêu cầu xuất hoá đơn đỏ điện tử (e-VAT)</span>
                <span className="text-outline text-body-sm">Đơn hàng: #SPVN-994821</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
                <div>
                  <label className="block font-body-sm text-body-sm text-on-surface-variant mb-1">Mã số thuế doanh nghiệp *</label>
                  <input className="w-full h-11 px-3 rounded-lg bg-surface-container text-on-surface text-body-md focus:outline-none focus:ring-1 focus:ring-primary" placeholder="0101234567" type="text" />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-body-sm text-body-sm text-on-surface-variant mb-1">Tên tổ chức / Doanh nghiệp *</label>
                  <input className="w-full h-11 px-3 rounded-lg bg-surface-container text-on-surface text-body-md focus:outline-none focus:ring-1 focus:ring-primary" placeholder="CÔNG TY CỔ PHẦN CÔNG NGHỆ..." type="text" />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-body-sm text-body-sm text-on-surface-variant mb-1">Địa chỉ trụ sở chính đăng ký thuế *</label>
                  <input className="w-full h-11 px-3 rounded-lg bg-surface-container text-on-surface text-body-md focus:outline-none focus:ring-1 focus:ring-primary" placeholder="Số 1 Thái Hà, Phường Trung Liệt, Quận Đống Đa, Hà Nội" type="text" />
                </div>
              </div>
              <div className="flex justify-end gap-space-sm">
                <button className="px-space-md py-2 rounded-lg text-on-surface-variant hover:text-on-surface" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">Đóng</button>
                <button className="px-space-md py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold" onClick={() => alert('Chức năng này hiện chưa được triển khai!')} type="button">Gửi yêu cầu phát hành</button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
