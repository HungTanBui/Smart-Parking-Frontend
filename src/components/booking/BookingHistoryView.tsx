import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  XCircle,
  CreditCard,
} from 'lucide-react';
import {
  BookingReservation,
  BookingStatus,
  BOOKING_STATUS_CONFIG,
} from '@/domain/entities/booking.entity';
import {
  bookingService,
  getCancelRefundRule,
  getEffectiveBookingStatus,
  isPaidBookingCancellable,
} from '@/services/api/booking.service';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';
import { formatToDdMmYy } from './DateTimeCombinedBlockPicker';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { useUserStore } from '@/stores/useUserStore';

export interface BookingHistoryViewProps {
  onNewBookingClick?: () => void;
  onContinuePayment: (booking: BookingReservation) => void;
}

export const BookingHistoryView: React.FC<BookingHistoryViewProps> = ({
  onNewBookingClick,
  onContinuePayment,
}) => {
  const isLoggedIn = useUserStore((st) => st.isLoggedIn);
  const [items, setItems] = useState<BookingReservation[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<BookingReservation | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  // Debounce search
  useEffect(() => {
    if (searchTerm.trim() === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, debouncedSearch]);

  const loadData = useCallback(async () => {
    // A guest has no history: skip the call that would 401 and toast an error.
    if (!isLoggedIn) return;
    setIsLoading(true);
    try {
      const res = await bookingService.getMyBookings({
        search: debouncedSearch,
        status: statusFilter,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotalCount(res.totalCount);
      setTotalPages(res.totalPages);
    } catch (err: any) {
      toast.error('Không thể tải lịch sử đặt chỗ.');
    } finally {
      setIsLoading(false);
    }
  }, [isLoggedIn, debouncedSearch, statusFilter, page, pageSize]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCancel = async (booking: BookingReservation) => {
    if (!window.confirm(`Bạn có chắc chắn muốn hủy đặt chỗ ${booking.bookingCode} tại ô ${booking.slotCode}?`)) {
      return;
    }
    try {
      await bookingService.cancelBooking(booking.id);
      if (usePendingBookingStore.getState().pendingBooking?.id === booking.id) {
        usePendingBookingStore.getState().clearPendingBooking();
      }
      toast.success(`Đã hủy đặt chỗ ${booking.bookingCode}`);
      loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể hủy đặt chỗ.');
    }
  };

  // Paid booking: refund is 100% more than 1 hour before start, else 0% (cancel still succeeds).
  const handleCancelPaid = async () => {
    if (!cancelTarget) return;
    const { refundPercent } = getCancelRefundRule(cancelTarget);
    setCancelBusy(true);
    setCancelError(null);
    try {
      await bookingService.cancelBooking(cancelTarget.id);
      const note =
        refundPercent === 100
          ? `Đã huỷ vé ${cancelTarget.bookingCode}. ${cancelTarget.totalFee.toLocaleString('vi-VN')} đ sẽ được hoàn vào ví trong vài giây (nếu bạn trả tiền mặt, nhận lại tại quầy).`
          : `Đã huỷ vé ${cancelTarget.bookingCode}. Huỷ trong vòng 1 giờ trước giờ bắt đầu nên không được hoàn tiền.`;
      setCancelNotice(note);
      toast.success(note);
      setCancelTarget(null);
      loadData();
    } catch (err: any) {
      setCancelError(err?.message || 'Không thể hủy vé.');
      loadData();
    } finally {
      setCancelBusy(false);
    }
  };

  const getStatusBadge = (item: BookingReservation) => {
    const effectiveStatus = getEffectiveBookingStatus(item);
    const cfg = BOOKING_STATUS_CONFIG[effectiveStatus] || BOOKING_STATUS_CONFIG.pending_payment;
    return (
      <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap ${cfg.badgeClass}`}>
        {cfg.label}
      </span>
    );
  };

  const startItem = totalCount > 0 ? (page - 1) * pageSize + 1 : 0;
  const endItem = Math.min(page * pageSize, totalCount);
  const firstVisiblePage = Math.max(1, Math.min(page - 2, totalPages - 4));

  if (!isLoggedIn) {
    return (
      <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-center space-y-3">
        <p className="text-sm text-[var(--text-muted)]">Đăng nhập để xem lịch sử đặt chỗ của bạn.</p>
        <Link
          to="/login"
          className="inline-block px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <div className="@container/booking-history min-w-0 space-y-4">
      {/* Search and Filters Bar */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="relative w-full sm:flex-1 sm:min-w-[240px] sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã đặt chỗ, ô đỗ, biển số xe..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm focus:outline-none focus:border-[var(--primary)] transition-colors placeholder:text-[var(--text-muted)]"
          />
        </div>

        {/* Status filter tabs */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            onClick={() => {
              setStatusFilter('all');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'all'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'active'}
            onClick={() => {
              setStatusFilter('active');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'active'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Đang hoạt động
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'confirmed'}
            onClick={() => {
              setStatusFilter('confirmed');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'confirmed'
              ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Chờ gửi xe
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'expired'}
            onClick={() => {
              setStatusFilter('expired');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'expired'
                ? 'bg-slate-600 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Hết hạn
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'canceled'}
            onClick={() => {
              setStatusFilter('canceled');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'canceled' || statusFilter === 'cancelled'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Đã hủy
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'pending_payment'}
            onClick={() => {
              setStatusFilter('pending_payment');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${statusFilter === 'pending_payment'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
          >
            Chờ thanh toán
          </button>
          <button
            type="button"
            onClick={() => loadData()}
            className="shrink-0 p-2 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer ml-1"
            title="Tải lại"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
          </button>
        </div>
      </div>

      {cancelNotice && (
        <p role="status" className="px-4 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-600">
          {cancelNotice}
        </p>
      )}

      {/* Bookings Table / List */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl overflow-hidden shadow-xs">
        {items.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)]">
              <Calendar className="size-6" />
            </div>
            <h4 className="text-base font-bold">Chưa có lượt đặt chỗ nào</h4>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
              {statusFilter !== 'all' || debouncedSearch
                ? 'Không tìm thấy kết quả phù hợp với bộ lọc hiện tại.'
                : 'Bạn chưa có yêu cầu đặt chỗ đỗ xe nào trên hệ thống.'}
            </p>
            {onNewBookingClick && (
              <button
                type="button"
                onClick={onNewBookingClick}
                className="mt-2 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                Đặt chỗ ngay
              </button>
            )}
          </div>
        ) : (
          <div className="@4xl/booking-history:overflow-x-auto">
            <table className="block w-full text-left text-xs sm:text-sm @4xl/booking-history:table">
              <thead className="hidden @4xl/booking-history:table-header-group bg-[var(--bg-surface-2)]/50 text-[var(--text-muted)] text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap border-b border-[var(--border-main)]">
                <tr>
                  <th className="px-3 py-3.5">Mã đặt chỗ</th>
                  <th className="px-3 py-3.5">Bãi & Vị trí</th>
                  <th className="px-3 py-3.5">Phương tiện</th>
                  <th className="px-3 py-3.5">Thời gian đặt</th>
                  <th className="px-3 py-3.5 text-right">Tổng phí</th>
                  <th className="px-3 py-3.5 text-center">Trạng thái</th>
                  <th className="px-3 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="block @4xl/booking-history:table-row-group divide-y-0 @4xl/booking-history:divide-y divide-[var(--border-main)] p-3 @4xl/booking-history:p-0 space-y-3 @4xl/booking-history:space-y-0">
                {items.map((b) => {
                  const effectiveStatus = getEffectiveBookingStatus(b);
                  const isUnpaid = effectiveStatus === 'pending_payment';
                  const isEv = Boolean(
                    b.isEvVehicle ||
                    b.slotType === 'ev' ||
                    b.vehicleModel?.toLowerCase().includes('vf') ||
                    b.vehicleModel?.toLowerCase().includes('vinfast') ||
                    b.vehicleModel?.toLowerCase().includes('ev')
                  );

                  return (
                    <tr
                      key={b.id}
                      className="block @4xl/booking-history:table-row rounded-2xl @4xl/booking-history:rounded-none border border-[var(--border-main)] @4xl/booking-history:border-0 bg-[var(--bg-surface-2)]/30 @4xl/booking-history:bg-transparent p-3.5 @4xl/booking-history:p-0 space-y-2 @xl/booking-history:grid @xl/booking-history:grid-cols-2 @xl/booking-history:gap-x-5 @xl/booking-history:gap-y-2 @xl/booking-history:space-y-0 hover:bg-[var(--bg-surface-2)]/30 transition-colors"
                    >
                      {/* Booking Code */}
                      <td
                        data-label="Mã đặt chỗ"
                        className="flex items-center justify-between gap-3 @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 font-bold text-[var(--text-main)] before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] @4xl/booking-history:before:content-none"
                      >
                        <span className="min-w-0 text-right [overflow-wrap:anywhere] @4xl/booking-history:whitespace-nowrap">{b.bookingCode}</span>
                      </td>

                      {/* Lot & Slot */}
                      <td
                        data-label="Bãi & Vị trí"
                        className="flex items-start justify-between gap-3 text-right @4xl/booking-history:text-left @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] before:shrink-0 @4xl/booking-history:before:content-none"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-main)] [overflow-wrap:anywhere]">{b.lotName}</div>
                          <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center justify-end @4xl/booking-history:justify-start gap-1.5 mt-0.5">
                            <span className="font-bold text-[var(--primary)]">{b.slotCode}</span>
                            <span>•</span>
                            <span>{b.floorName}</span>
                            {b.slotType === 'ev' && (
                              <span className="text-[10px] px-1 py-0.2 rounded bg-blue-500/10 text-blue-500 font-semibold border border-blue-500/20">
                                EV
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Vehicle with EV Tag (blue) */}
                      <td
                        data-label="Phương tiện"
                        className="flex items-start justify-between gap-3 text-right @4xl/booking-history:text-left @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] before:shrink-0 @4xl/booking-history:before:content-none"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center justify-end @4xl/booking-history:justify-start gap-1.5">
                            <span className="min-w-0 font-bold [overflow-wrap:anywhere] @4xl/booking-history:whitespace-nowrap">{b.licensePlate}</span>
                            {isEv && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25">
                                EV
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate max-w-[160px] @4xl/booking-history:max-w-[140px] ml-auto @4xl/booking-history:ml-0">
                            {b.vehicleModel}
                          </div>
                        </div>
                      </td>

                      {/* Date & Time (Showing both Start and End date) */}
                      <td
                        data-label="Thời gian đặt"
                        className="flex items-start justify-between gap-3 text-right @4xl/booking-history:text-left @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] before:shrink-0 @4xl/booking-history:before:content-none"
                      >
                        <div>
                          <div className="font-medium tabular-nums @4xl/booking-history:whitespace-nowrap">
                            {formatToDdMmYy(b.startDate || (b as any).date)} – {formatToDdMmYy(b.endDate || b.startDate || (b as any).date)}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {b.startTime} – {b.endTime} ({((b.durationHours ?? 0) >= 720) ? '1 tháng' : `${b.durationHours ?? 0}h`})
                          </div>
                        </div>
                      </td>

                      {/* Total Fee */}
                      <td
                        data-label="Tổng phí"
                        className="flex items-center justify-between gap-3 @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 text-right font-bold text-[var(--text-main)] before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] @4xl/booking-history:before:content-none"
                      >
                        <span className="whitespace-nowrap tabular-nums">{b.totalFee.toLocaleString('vi-VN')} đ</span>
                      </td>

                      {/* Status */}
                      <td
                        data-label="Trạng thái"
                        className="flex items-center justify-between gap-3 @4xl/booking-history:table-cell px-1 py-1 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 @4xl/booking-history:text-center before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] @4xl/booking-history:before:content-none"
                      >
                        {getStatusBadge(b)}
                      </td>

                      {/* Actions */}
                      <td
                        data-label="Thao tác"
                        className="flex items-center justify-between gap-3 @xl/booking-history:col-span-2 @4xl/booking-history:table-cell px-1 pt-2 pb-0.5 @4xl/booking-history:px-3 @4xl/booking-history:py-3.5 border-t border-[var(--border-main)] @4xl/booking-history:border-0 text-right before:content-[attr(data-label)] before:text-[11px] before:font-semibold before:text-[var(--text-muted)] @4xl/booking-history:before:content-none"
                      >
                        <div className="inline-flex min-w-0 max-w-36 items-center justify-end gap-1.5">
                          {isUnpaid && (
                            <button
                              type="button"
                              onClick={() => onContinuePayment(b)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                              title="Tiếp tục thanh toán"
                            >
                              <CreditCard className="size-3.5 shrink-0" />
                              <span className="text-left leading-tight">Tiếp tục thanh toán</span>
                            </button>
                          )}

                          {isUnpaid && (
                            <button
                              type="button"
                              onClick={() => handleCancel(b)}
                              className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 transition-colors cursor-pointer"
                              title="Hủy đặt chỗ"
                            >
                              <XCircle className="size-4" />
                            </button>
                          )}

                          {isPaidBookingCancellable(b) && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelError(null);
                                setCancelTarget(b);
                              }}
                              className="px-2.5 py-1.5 rounded-lg whitespace-nowrap bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                              aria-label={`Huỷ vé ${b.bookingCode}`}
                            >
                              Huỷ vé
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Standard Pagination Bar */}
        {totalCount > 0 && (
          <div className="px-4 py-3 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <div>
              Hiển thị <strong className="text-[var(--text-main)]">{startItem}–{endItem}</strong> trên tổng số{' '}
              <strong className="text-[var(--text-main)]">{totalCount}</strong> lượt đặt chỗ
            </div>

            <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5" role="navigation" aria-label="Phân trang lịch sử">
              <button
                type="button"
                onClick={() => setPage(1)}
                disabled={page <= 1}
                className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang đầu"
              >
                <ChevronsLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang trước"
              >
                <ChevronLeft className="size-3.5" />
                <span className="hidden sm:inline">Trước</span>
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => firstVisiblePage + i).map((num) => {
                  const isActive = num === page;
                  return (
                    <button
                      key={num}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => setPage(num)}
                      className={`min-w-7 h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${isActive
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                          : 'border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                        }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang sau"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage(totalPages)}
                disabled={page >= totalPages}
                className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang cuối"
              >
                <ChevronsRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {cancelTarget && (
        <ConfirmDialog
          title={`Huỷ vé ${cancelTarget.bookingCode}`}
          confirmLabel="Xác nhận huỷ vé"
          danger
          busy={cancelBusy}
          error={cancelError}
          onConfirm={handleCancelPaid}
          onClose={() => setCancelTarget(null)}
          message={
            <>
              <p>
                {getCancelRefundRule(cancelTarget).refundPercent === 100
                  ? 'Huỷ trước giờ bắt đầu hơn 1 giờ: bạn được hoàn 100% vào ví.'
                  : 'Huỷ trong vòng 1 giờ trước giờ bắt đầu: bạn không được hoàn tiền (0%).'}
              </p>
              {/* The reservation data does not say how it was paid, so the line is shown for every paid ticket. */}
              <p className="mt-2 text-[var(--text-muted)]">Tiền mặt được hoàn tại quầy.</p>
            </>
          }
        />
      )}
    </div>
  );
};

export default BookingHistoryView;
