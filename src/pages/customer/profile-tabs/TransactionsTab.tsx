import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { FileText, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { profileService, UserData } from '../../../services/mock/profileService';
import { bookingService, getPaidCancellationRefundOutcome } from '@/services/api/booking.service';
import { paymentService, PaymentTransactionResult } from '@/services/api/payment.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';
import { VatInvoiceModal } from '@/components/payment/VatInvoiceModal';
import { isWalletTopupPaymentType } from '@/utils/vat';

interface TransactionItem {
  id: string;
  paymentId?: string;
  date: string;
  location: string;
  plate: string;
  amount: number;
  /** Peak surcharge already in amount (bookings only). */
  peakSurcharge?: number;
  status: string;
  isDebt: boolean;
  canIssueVat: boolean;
  isTopup: boolean;
}

export const TransactionsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'paid' | 'debt' | 'refunded'>('all');
  const [bookingList, setBookingList] = useState<BookingReservation[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentTransactionResult[]>([]);
  const [hasFetchedApi, setHasFetchedApi] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedVatPaymentId, setSelectedVatPaymentId] = useState<string | null>(null);

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService
        .getSectionData('transactions')
        .then((res) => {
          setData(res);
          setHasFetched(true);
        })
        .finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  const loadRealTransactions = useCallback(async () => {
    setApiError(null);
    const [bookingsRes, paymentsRes] = await Promise.allSettled([
      bookingService.getMyBookings({ pageSize: 50 }),
      paymentService.getPaymentHistory({ page: 1, pageSize: 50 }),
    ]);

    if (bookingsRes.status === 'fulfilled') {
      setBookingList(bookingsRes.value.items || []);
    } else {
      setBookingList([]);
    }

    if (paymentsRes.status === 'fulfilled') {
      setPaymentHistory(paymentsRes.value.data?.items || []);
    } else {
      setPaymentHistory([]);
    }

    if (bookingsRes.status === 'rejected' && paymentsRes.status === 'rejected') {
      setApiError('Không thể tải dữ liệu giao dịch từ máy chủ. Vui lòng thử lại.');
    }
    setHasFetchedApi(true);
  }, []);

  useEffect(() => {
    if (!isActive || hasFetchedApi) return;
    void loadRealTransactions();
  }, [isActive, hasFetchedApi, loadRealTransactions]);

  const paymentByOrderRef = useMemo(() => {
    const map = new Map<string, PaymentTransactionResult>();
    for (const p of paymentHistory) {
      if (p.orderReferenceId && (p.status === 'Completed' || p.status === 'Success')) {
        map.set(p.orderReferenceId, p);
      }
    }
    return map;
  }, [paymentHistory]);

  const realPaymentTransactions = useMemo<TransactionItem[]>(() => {
    if (!isActive) return [];
    return paymentHistory.map((p) => {
      const isCompleted = p.status === 'Completed' || p.status === 'Success';
      const isCancelled = p.status === 'Cancelled' || p.status === 'Canceled' || p.status === 'Failed' || p.status === 'Expired';
      const isTopup = isWalletTopupPaymentType(p.paymentType);
      const rawDate = p.completedAt || p.createdAt || '';
      const formattedDate = rawDate
        ? new Date(rawDate).toLocaleString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '—';

      return {
        id: p.transactionReference || p.id,
        paymentId: p.id,
        date: formattedDate,
        location: p.orderInfo || (isTopup ? 'Nạp tiền vào ví SPACEIN PAY' : 'Thanh toán dịch vụ Smart Parking'),
        plate: '—',
        amount: p.amount,
        status: isCompleted ? 'Đã thanh toán' : isCancelled ? 'Đã hủy' : 'Chờ thanh toán',
        isDebt: !isCompleted && !isCancelled,
        canIssueVat: isCompleted && !isTopup,
        isTopup,
      };
    });
  }, [isActive, paymentHistory]);

  const bookingTransactions = useMemo<TransactionItem[]>(() => {
    if (!isActive) return [];
    return bookingList.map((b) => {
      const matchedPayment = paymentByOrderRef.get(b.id);
      const isCancelled = b.status === 'canceled' || b.status === 'cancelled';
      const paidOutcome =
        isCancelled && typeof getPaidCancellationRefundOutcome === 'function'
          ? getPaidCancellationRefundOutcome(b)
          : null;
      const isRefunded = b.paymentStatus === 'refunded' || paidOutcome === 'refunded';
      const isPaid = !isCancelled && (b.status === 'confirmed' || b.status === 'active' || b.paymentStatus === 'paid');
      const statusText = isRefunded
        ? 'Đã hoàn tiền'
        : isCancelled
        ? paidOutcome === 'no_refund'
          ? 'Đã hủy (không hoàn tiền)'
          : 'Đã hủy'
        : isPaid
        ? 'Đã thanh toán'
        : 'Chờ thanh toán';
      const formattedDate = b.startDate
        ? formatToDdMmYy(b.startDate)
        : b.createdAt
        ? formatToDdMmYy(b.createdAt.split('T')[0])
        : '';

      return {
        id: b.bookingCode,
        paymentId: matchedPayment?.id,
        date: `${formattedDate} ${b.startTime || ''}`.trim(),
        location: `${b.lotName} (Ô ${b.slotCode})`,
        plate: b.licensePlate,
        amount: b.totalFee,
        peakSurcharge: b.peakSurcharge,
        status: statusText,
        isDebt: b.paymentStatus === 'unpaid' && !isCancelled,
        canIssueVat: isPaid && Boolean(matchedPayment?.id),
        isTopup: false,
      };
    });
  }, [isActive, bookingList, paymentByOrderRef]);

  const allTransactions = useMemo<TransactionItem[]>(() => {
    if (realPaymentTransactions.length > 0 || bookingTransactions.length > 0) {
      const coveredPaymentIds = new Set(
        bookingTransactions.map((b) => b.paymentId).filter((id): id is string => Boolean(id))
      );
      const unmatchedPayments = realPaymentTransactions.filter(
        (p) => !p.paymentId || !coveredPaymentIds.has(p.paymentId)
      );
      return [...bookingTransactions, ...unmatchedPayments];
    }

    return (data?.transactions || []).map((t: any) => ({
      id: t.id,
      date: t.date,
      location: t.location,
      plate: t.plate,
      amount: t.amount || 0,
      status: t.status || (t.isDebt ? 'Chưa thanh toán' : 'Thành công'),
      isDebt: Boolean(t.isDebt),
      canIssueVat: false,
      isTopup: false,
    }));
  }, [bookingTransactions, realPaymentTransactions, data?.transactions]);

  const filteredTransactions = useMemo(() => {
    if (filterTab === 'paid') {
      return allTransactions.filter(
        (t) =>
          !t.isDebt &&
          t.status !== 'Đã hủy' &&
          t.status !== 'Đã hoàn tiền' &&
          !t.status.toLowerCase().includes('không hoàn')
      );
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
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                Lịch sử thanh toán trạm đỗ, đối soát công nợ tự động và xuất hóa đơn điện tử (VAT 10%).
              </p>
            </div>
            <button
              className="px-space-md py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-sm text-body-sm flex items-center gap-1 cursor-pointer"
              onClick={() => toast.info('Vui lòng chọn từng giao dịch đã thanh toán để xem hoặc in hóa đơn VAT.')}
              type="button"
            >
              <FileText className="size-[18px]" aria-hidden="true" /> Hướng dẫn VAT
            </button>
          </div>
          {apiError && (
            <div role="alert" className="p-3.5 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center justify-between gap-3">
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => void loadRealTransactions()}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}
          {/* Outstanding Balance Banner */}
          <div className="p-space-md bg-surface-container rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-space-md">
              <div className="w-12 h-12 rounded-xl bg-error-container text-on-error flex items-center justify-center font-bold">
                <Receipt className="size-6" aria-hidden="true" />
              </div>
              <div>
                <span className="font-body-sm text-body-sm text-on-surface-variant">Tổng dư nợ chờ quyết toán:</span>
                <div className="font-label-numeric text-[24px] text-error">{(totalDebt || 0).toLocaleString('vi-VN')} ₫</div>
              </div>
            </div>
            <button
              className="px-space-lg py-2.5 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-95 shadow-md cursor-pointer"
              onClick={() => toast.info('Vui lòng chọn giao dịch cụ thể để thanh toán qua VietQR!')}
              type="button"
            >
              Tất toán ngay qua VietQR
            </button>
          </div>
          {/* Transaction Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFilterTab('all')}
              className={`px-4 py-1.5 rounded-full font-body-sm font-semibold transition-colors cursor-pointer ${
                filterTab === 'all'
                  ? 'bg-primary/20 text-primary border border-primary/30'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
              type="button"
            >
              Tất cả ({allTransactions.length})
            </button>
            <button
              onClick={() => setFilterTab('paid')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${
                filterTab === 'paid'
                  ? 'bg-primary/20 text-primary border border-primary/30 font-semibold'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
              type="button"
            >
              Đã thanh toán ({allTransactions.filter((t) => !t.isDebt && t.status !== 'Đã hủy' && t.status !== 'Đã hoàn tiền' && !t.status.toLowerCase().includes('không hoàn')).length})
            </button>
            <button
              onClick={() => setFilterTab('debt')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${
                filterTab === 'debt'
                  ? 'bg-rose-500/20 text-rose-500 border border-rose-500/30 font-semibold'
                  : 'bg-surface-container text-error hover:bg-surface-container-high'
              }`}
              type="button"
            >
              Công nợ ({allTransactions.filter((t) => t.isDebt).length})
            </button>
            <button
              onClick={() => setFilterTab('refunded')}
              className={`px-4 py-1.5 rounded-full font-body-sm transition-colors cursor-pointer ${
                filterTab === 'refunded'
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
                    <th className="p-space-md">Nội dung / Bãi đỗ</th>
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
                      <tr key={tx.paymentId || tx.id} className="hover:bg-surface-container-high/40 transition-colors">
                        <td className="p-space-md">
                          <div className="font-semibold text-on-surface">{tx.date}</div>
                          <div className="font-label-code text-[11px] text-outline">{tx.id}</div>
                        </td>
                        <td className="p-space-md text-on-surface">{tx.location}</td>
                        <td className="p-space-md font-label-code text-on-surface font-semibold">{tx.plate}</td>
                        <td className={`p-space-md text-right font-label-numeric font-bold ${tx.isDebt ? 'text-error' : 'text-on-surface'}`}>
                          {(tx.amount || 0).toLocaleString('vi-VN')} ₫
                          {(tx.peakSurcharge ?? 0) > 0 && (
                            <div data-testid="transaction-peak-surcharge" className="text-[11px] font-normal text-outline">
                              Đã gồm phụ thu giờ cao điểm {(tx.peakSurcharge ?? 0).toLocaleString('vi-VN')} ₫
                            </div>
                          )}
                        </td>
                        <td className="p-space-md text-center">
                          {tx.isDebt ? (
                            <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error font-label-badge text-[11px]">
                              {tx.status || 'Chưa thanh toán'}
                            </span>
                          ) : tx.status === 'Đã hủy' || tx.status.toLowerCase().includes('không hoàn') ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 border border-rose-500/25 font-label-badge text-[11px]">
                              {tx.status}
                            </span>
                          ) : tx.status === 'Đã hoàn tiền' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-label-badge text-[11px]">
                              {tx.status}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-badge text-[11px]">
                              {tx.status || 'Thành công'}
                            </span>
                          )}
                        </td>
                        <td className="p-space-md text-right">
                          {tx.canIssueVat && tx.paymentId ? (
                            <button
                              onClick={() => setSelectedVatPaymentId(tx.paymentId!)}
                              className="text-primary hover:underline font-medium cursor-pointer"
                              type="button"
                            >
                              Xuất / Xem VAT
                            </button>
                          ) : tx.isTopup ? (
                            <span className="text-[11px] text-outline">Không áp dụng VAT</span>
                          ) : (
                            <span className="text-[11px] text-outline">—</span>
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

      {selectedVatPaymentId && (
        <VatInvoiceModal
          paymentId={selectedVatPaymentId}
          isOpen={Boolean(selectedVatPaymentId)}
          onClose={() => setSelectedVatPaymentId(null)}
        />
      )}
    </section>
  );
};
