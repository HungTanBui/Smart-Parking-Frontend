import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { profileService, UserData } from '../../../services/mock/profileService';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';

interface TransactionItem {
  id: string;
  date: string;
  location: string;
  plate: string;
  amount: number;
  status: string;
  isDebt: boolean;
  hasVat: boolean;
}

export const TransactionsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'paid' | 'debt' | 'refunded'>('all');

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('transactions').then(res => {
        setData(res);
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  const [bookingList, setBookingList] = useState<BookingReservation[]>([]);

  useEffect(() => {
    if (isActive) {
      bookingService.getMyBookings({ pageSize: 50 }).then((res) => {
        setBookingList(res.items || []);
      }).catch(() => {
        setBookingList([]);
      });
    }
  }, [isActive]);

  // Synchronize bookings from booking service into user transactions
  const bookingTransactions = useMemo<TransactionItem[]>(() => {
    if (!isActive) return [];
      return bookingList.map((b) => {
        const isPaid = b.status === 'confirmed' || b.paymentStatus === 'paid';
        const isCancelled = b.status === 'canceled' || b.status === 'cancelled';
        const statusText = isPaid ? 'Đã thanh toán' : isCancelled ? 'Đã hủy' : 'Chờ thanh toán';
        const formattedDate = b.startDate ? formatToDdMmYy(b.startDate) : (b.createdAt ? formatToDdMmYy(b.createdAt.split('T')[0]) : '');

        return {
          id: b.bookingCode,
          date: `${formattedDate} ${b.startTime || ''}`.trim(),
          location: `${b.lotName} (Ô ${b.slotCode})`,
          plate: b.licensePlate,
          amount: b.totalFee,
          status: statusText,
          isDebt: b.paymentStatus === 'unpaid' && !isCancelled,
          hasVat: isPaid,
        };
      });
  }, [isActive, bookingList]);

  const allTransactions = useMemo<TransactionItem[]>(() => {
    const baseTxs: TransactionItem[] = (data?.transactions || []).map((t: any) => ({
      id: t.id,
      date: t.date,
      location: t.location,
      plate: t.plate,
      amount: t.amount || 0,
      status: t.status || (t.isDebt ? 'Chưa thanh toán' : 'Thành công'),
      isDebt: Boolean(t.isDebt),
      hasVat: Boolean(t.hasVat),
    }));
    return [...bookingTransactions, ...baseTxs];
  }, [bookingTransactions, data?.transactions]);

  const filteredTransactions = useMemo(() => {
    if (filterTab === 'paid') {
      return allTransactions.filter((t) => !t.isDebt && t.status !== 'Đã hủy');
    }
    if (filterTab === 'debt') {
      return allTransactions.filter((t) => t.isDebt);
    }
    if (filterTab === 'refunded') {
      return allTransactions.filter((t) => t.status === 'Đã hủy' || t.status.toLowerCase().includes('hoàn'));
    }
    return allTransactions;
  }, [allTransactions, filterTab]);

  const totalDebt = useMemo(() => {
    const debtSum = allTransactions
      .filter((t) => t.isDebt)
      .reduce((sum, t) => sum + (t.amount || 0), 0);
    return Math.max(debtSum, data?.debtAmount || 0);
  }, [allTransactions, data?.debtAmount]);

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
                <div className="font-label-numeric text-[24px] text-error">{(totalDebt || 0).toLocaleString('vi-VN')} ₫</div>
              </div>
            </div>
            <button className="px-space-lg py-2.5 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-95 shadow-md cursor-pointer" onClick={() => toast.info('Vui lòng chọn giao dịch cụ thể để thanh toán qua VietQR!')} type="button">
              Tất toán ngay qua VietQR
            </button>
          </div>
          {/* Transaction Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFilterTab('all')}
              className={`px-4 py-1.5 rounded-full font-body-sm font-semibold transition-colors cursor-pointer ${filterTab === 'all'
                  ? 'bg-primary/20 text-primary border border-primary/30'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              type="button"
            >
              Tất cả ({allTransactions.length})
            </button>
            <button
              onClick={() => setFilterTab('paid')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${filterTab === 'paid'
                  ? 'bg-primary/20 text-primary border border-primary/30 font-semibold'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              type="button"
            >
              Đã thanh toán ({allTransactions.filter((t) => !t.isDebt && t.status !== 'Đã hủy').length})
            </button>
            <button
              onClick={() => setFilterTab('debt')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${filterTab === 'debt'
                  ? 'bg-rose-500/20 text-rose-500 border border-rose-500/30 font-semibold'
                  : 'bg-surface-container text-error hover:bg-surface-container-high'
                }`}
              type="button"
            >
              Công nợ ({allTransactions.filter((t) => t.isDebt).length})
            </button>
            <button
              onClick={() => setFilterTab('refunded')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${filterTab === 'refunded'
                  ? 'bg-slate-500/20 text-[var(--text-main)] border border-slate-500/30 font-semibold'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              type="button"
            >
              Đã hủy ({allTransactions.filter((t) => t.status === 'Đã hủy' || t.status.toLowerCase().includes('hoàn')).length})
            </button>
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
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-space-md text-center text-outline">
                        Chưa có giao dịch nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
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
                          ) : tx.status === 'Đã hủy' ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 border border-rose-500/25 font-label-badge text-[11px]">{tx.status}</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-badge text-[11px]">{tx.status || 'Thành công'}</span>
                          )}
                        </td>
                        <td className="p-space-md text-right">
                          {tx.hasVat ? (
                            <button
                              onClick={() => toast.success(`Hóa đơn điện tử VAT cho đơn ${tx.id} đã được gửi về email của bạn.`)}
                              className="text-primary hover:underline font-medium cursor-pointer"
                              type="button"
                            >
                              Xem VAT
                            </button>
                          ) : (
                            <button className="text-primary hover:underline font-medium cursor-pointer" onClick={() => toast.info('Chức năng này hiện chưa được triển khai!')} type="button">Xuất VAT</button>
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
