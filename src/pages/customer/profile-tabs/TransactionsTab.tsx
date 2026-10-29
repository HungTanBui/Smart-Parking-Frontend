import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { profileService, UserData } from '../../../services/mock/profileService';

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
            <button className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-sm text-body-sm flex items-center gap-1" onClick={() => toast.info('Chức năng này hiện chưa được triển khai!')} type="button">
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
                <div className="font-label-numeric text-[24px] text-error">{(data.debtAmount || 0).toLocaleString('vi-VN')} ₫</div>
              </div>
            </div>
            <button className="px-space-lg py-2.5 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-95 shadow-md" onClick={() => toast.info('Chức năng này hiện chưa được triển khai!')} type="button">
              Tất toán ngay qua VietQR
            </button>
          </div>
          {/* Transaction Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button className="px-4 py-1.5 rounded-full bg-primary/20 text-primary font-body-sm font-semibold" type="button">Tất cả ({data.transactions?.length || 0})</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface font-body-sm" type="button">Đã thanh toán ({data.transactions?.filter((t: any) => !t.isDebt).length || 0})</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-error hover:bg-surface-container-high font-body-sm" type="button">Công nợ ({data.transactions?.filter((t: any) => t.isDebt).length || 0})</button>
            <button className="px-4 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface font-body-sm" type="button">Đã hoàn tiền (0)</button>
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
                  {(!data.transactions || data.transactions.length === 0) ? (
                    <tr>
                      <td colSpan={6} className="p-space-md text-center text-outline">
                        Chưa có giao dịch nào.
                      </td>
                    </tr>
                  ) : (
                    data.transactions.map((tx: any) => (
                      <tr key={tx.id} className="hover:bg-surface-container-high/40 transition-colors">
                        <td className="p-space-md">
                          <div className="font-semibold text-on-surface">{tx.date}</div>
                          <div className="font-label-code text-[11px] text-outline">{tx.id}</div>
                        </td>
                        <td className="p-space-md text-on-surface">{tx.location}</td>
                        <td className="p-space-md font-label-code text-on-surface font-semibold">{tx.plate}</td>
                        <td className={`p-space-md text-right font-label-numeric font-bold ${tx.isDebt ? 'text-error' : 'text-on-surface'}`}>
                          {(tx.amount || 0).toLocaleString('vi-VN')} ₫
                        </td>
                        <td className="p-space-md text-center">
                          {tx.isDebt ? (
                            <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error font-label-badge text-[11px]">{tx.status || 'Chưa thanh toán'}</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-badge text-[11px]">{tx.status || 'Thành công'}</span>
                          )}
                        </td>
                        <td className="p-space-md text-right">
                          {tx.hasVat ? (
                            <span className="text-outline">Đã xuất VAT</span>
                          ) : (
                            <button className="text-primary hover:underline font-medium" onClick={() => toast.info('Chức năng này hiện chưa được triển khai!')} type="button">Xuất VAT</button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
