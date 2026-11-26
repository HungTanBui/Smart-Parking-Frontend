import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { BookingDetailModal } from '@/components/booking/BookingDetailModal';
import { BOOKING_STATUS_CONFIG } from '@/domain/entities/booking.entity';
import { ApiError } from '@/services/api/apiClient';
import { BackendReservationDto, bookingService, toBooking } from '@/services/api/booking.service';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});

const statuses: Record<string, { label: string; style: string }> = {
  pending: { label: 'Chờ thanh toán', style: BOOKING_STATUS_CONFIG.pending_payment.badgeClass },
  confirmed: { label: 'Chờ gửi xe', style: BOOKING_STATUS_CONFIG.confirmed.badgeClass },
  parking_pending: { label: 'Chờ gửi xe', style: BOOKING_STATUS_CONFIG.confirmed.badgeClass },
  active: { label: 'Đang hoạt động', style: BOOKING_STATUS_CONFIG.active.badgeClass },
  completed: { label: 'Đã vào bãi', style: BOOKING_STATUS_CONFIG.active.badgeClass },
  cancelled: { label: 'Đã hủy', style: BOOKING_STATUS_CONFIG.cancelled.badgeClass },
  canceled: { label: 'Đã hủy', style: BOOKING_STATUS_CONFIG.canceled.badgeClass },
  expired: { label: 'Hết hạn', style: BOOKING_STATUS_CONFIG.expired.badgeClass },
  failed: { label: 'Thất bại', style: BOOKING_STATUS_CONFIG.canceled.badgeClass },
};

const columns = ['Mã đặt chỗ', 'Biển số', 'Ô đỗ', 'Bắt đầu', 'Kết thúc', 'Trạng thái'];
const controlClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-xs font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40';
type ReservationPage = Awaited<ReturnType<typeof bookingService.getStaffReservations>>;

function ReservationsTable({ lotId, lotName }: { lotId: string; lotName: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<ReservationPage>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedReservation, setSelectedReservation] = useState<BackendReservationDto | null>(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(trimmed);
      setError('');
    }, 250);
    return () => clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    const controller = new AbortController();
    bookingService.getStaffReservations(lotId, page, query, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(cause instanceof ApiError && cause.status === 403
          ? 'Bạn chỉ có thể xem đặt chỗ tại bãi đang trực.'
          : 'Không thể tải danh sách đặt chỗ. Vui lòng thử lại.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [lotId, page, query, revision]);

  const totalPages = data?.totalPages || 1;

  return (
    <>
      <form
        className="flex items-center gap-2 sm:gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setQuery(search.trim());
          setError('');
          setLoading(true);
          setRevision((value) => value + 1);
        }}
      >
        <label className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            aria-label="Tìm đặt chỗ"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Mã đặt chỗ, biển số hoặc ô đỗ..."
            className="h-9.5 w-full rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] pr-9 pl-9 text-xs sm:text-sm font-medium text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-main)] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </label>
        <button
          type="button"
          className={`${controlClass} h-9.5 shrink-0`}
          disabled={loading}
          onClick={() => {
            setError('');
            setLoading(true);
            setRevision((value) => value + 1);
          }}
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Làm mới
        </button>
      </form>

      <div className="rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm" aria-label="Danh sách đặt chỗ" aria-busy={loading}>
            <thead className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]">
              <tr>{columns.map((column) => (
                <th key={column} scope="col" className="px-4 py-3 text-xs font-semibold whitespace-nowrap">{column}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {loading || error || !data?.items.length ? (
                <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-[var(--text-muted)]">
                  <span role={error ? 'alert' : 'status'}>
                    {loading ? 'Đang tải đặt chỗ…' : error || 'Không tìm thấy lượt đặt chỗ.'}
                  </span>
                </td></tr>
              ) : data.items.map((item) => {
                const status = statuses[item.status.toLowerCase() === 'pending' && item.remainingHoldSeconds === 0
                  ? 'expired' : item.status.toLowerCase()];
                return (
                  <tr
                    key={item.id}
                    tabIndex={0}
                    onClick={() => setSelectedReservation(item)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedReservation(item);
                      }
                    }}
                    className="whitespace-nowrap hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                  >
                    <th scope="row" className="px-4 py-3 font-semibold">{item.reservationCode}</th>
                    <td className="px-4 py-3 font-semibold">{item.plateNumber}</td>
                    <td className="px-4 py-3">{item.slotCode}</td>
                    <td className="px-4 py-3 tabular-nums">{dateTime.format(new Date(item.startTime))}</td>
                    <td className="px-4 py-3 tabular-nums">{dateTime.format(new Date(item.endTime))}</td>
                    <td className="px-4 py-3"><span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${status?.style || ''}`}>
                      {status?.label || 'Chưa xác định'}
                    </span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data && !loading && !error && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] px-4 py-3 text-xs text-[var(--text-muted)]">
            <span>{data.totalCount} lượt · Trang {page}/{totalPages}</span>
            <div className="flex gap-2">
              <button type="button" className={controlClass} disabled={page <= 1} onClick={() => { setLoading(true); setPage(page - 1); }}>
                <ChevronLeft className="size-3.5" aria-hidden="true" /> Trước
              </button>
              <button type="button" className={controlClass} disabled={page >= totalPages} onClick={() => { setLoading(true); setPage(page + 1); }}>
                Sau <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
      <BookingDetailModal
        isOpen={Boolean(selectedReservation)}
        viewerRole="staff"
        booking={useMemo(
          () =>
            selectedReservation
              ? toBooking({ ...selectedReservation, parkingLotName: selectedReservation.parkingLotName || lotName })
              : null,
          [selectedReservation, lotName]
        )}
        bookingId={selectedReservation?.id}
        onClose={() => setSelectedReservation(null)}
      />
    </>
  );
}

export default function StaffReservationsPage() {
  const assignedLots = useUserStore((state) => state.assignedLots);
  const activeLotId = useParkingLotStore((state) => state.activeLotId);
  const lot = assignedLots.find(({ id }) => id === activeLotId) ?? assignedLots[0];

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
      <LotDetailHeader activeTab="reservations" />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-lg font-semibold tracking-tight sm:text-xl">Danh sách đặt chỗ</h1>
          {lot && (
            <span className="inline-flex items-center rounded-xl border border-[var(--text-muted)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-main)]">
              {lot.name}
            </span>
          )}
        </div>
        {lot ? <ReservationsTable key={lot.id} lotId={lot.id} lotName={lot.name} /> : (
          <div className="grid justify-items-center gap-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-12 text-center text-sm text-[var(--text-muted)]">
            <CalendarCheck className="size-6" aria-hidden="true" />
            Chưa có bãi trực được phân công.
          </div>
        )}
      </main>
    </div>
  );
}
