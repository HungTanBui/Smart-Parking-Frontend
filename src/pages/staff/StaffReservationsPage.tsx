import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  RefreshCw,
  ScanFace,
  Search,
  SkipForward,
  X,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { Card, SecondaryButton } from '@/components/admin/AdminUi';
import { BookingDetailModal } from '@/components/booking/BookingDetailModal';
import { BOOKING_STATUS_CONFIG } from '@/domain/entities/booking.entity';
import { ApiError } from '@/services/api/apiClient';
import { BackendReservationDto, bookingService, toBooking } from '@/services/api/booking.service';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';
import { isStaffDemoBypassEnabled, setStaffDemoBypassEnabled } from '@/utils/staffDemoBypass';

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
type ReservationPage = Awaited<ReturnType<typeof bookingService.getStaffReservations>>;

function ReservationsTable({
  lotId,
  lotName,
  isStaff,
  demoBypassed,
  onEnableDemoBypass,
}: {
  lotId: string;
  lotName: string;
  isStaff: boolean;
  demoBypassed: boolean;
  onEnableDemoBypass: () => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<ReservationPage>(null);
  const [error, setError] = useState('');
  const [isForbiddenError, setIsForbiddenError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedReservation, setSelectedReservation] = useState<BackendReservationDto | null>(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(trimmed);
      setError('');
      setIsForbiddenError(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    const controller = new AbortController();
    bookingService.getStaffReservations(lotId, page, query, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setError('');
          setIsForbiddenError(false);
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        const forbidden = cause instanceof ApiError && cause.status === 403;
        setIsForbiddenError(forbidden);
        setError(forbidden
          ? (cause.message || 'Bạn chỉ có thể xem đặt chỗ tại bãi đang trực.')
          : 'Không thể tải danh sách đặt chỗ. Vui lòng thử lại.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [lotId, page, query, revision, demoBypassed]);

  const totalPages = data?.totalPages || 1;

  return (
    <>
      <Card className="p-4">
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
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              aria-label="Tìm đặt chỗ"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Mã đặt chỗ, biển số hoặc ô đỗ..."
              className="h-10 w-full rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] pr-9 pl-10 text-xs sm:text-sm font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa tìm kiếm"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </label>
          <SecondaryButton
            className="h-10 w-10 !px-0 justify-center shrink-0"
            disabled={loading}
            aria-label="Làm mới danh sách đặt chỗ"
            title="Làm mới"
            onClick={() => {
              setError('');
              setLoading(true);
              setRevision((value) => value + 1);
            }}
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </SecondaryButton>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm" aria-label="Danh sách đặt chỗ" aria-busy={loading}>
            <thead className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]">
              <tr>{columns.map((column) => (
                <th key={column} scope="col" className="px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">{column}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {loading || error || !data?.items.length ? (
                <tr><td colSpan={columns.length} className="px-4 py-12 text-center text-[var(--text-muted)]">
                  <div className="flex flex-col items-center gap-3">
                    <span role={error ? 'alert' : 'status'} className={error ? 'text-[var(--danger-text)] font-medium' : ''}>
                      {loading ? 'Đang tải đặt chỗ…' : error || 'Không tìm thấy lượt đặt chỗ.'}
                    </span>
                    {!loading && error && isForbiddenError && isStaff && !demoBypassed && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          to="/staff/shifts"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                        >
                          <ScanFace className="size-3.5" aria-hidden="true" />
                          Check-in
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setIsForbiddenError(false);
                            setLoading(true);
                            onEnableDemoBypass();
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3.5 py-2 text-xs font-bold text-[var(--status-res-text)] transition-colors hover:brightness-95"
                        >
                          <SkipForward className="size-3.5" aria-hidden="true" />
                          Bỏ qua (Demo)
                        </button>
                      </div>
                    )}
                  </div>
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
                    <th scope="row" className="px-4 py-3.5 font-semibold tabular-nums">{item.reservationCode}</th>
                    <td className="px-4 py-3.5 font-semibold tabular-nums">{item.plateNumber}</td>
                    <td className="px-4 py-3.5 tabular-nums">{item.slotCode}</td>
                    <td className="px-4 py-3.5 tabular-nums">{dateTime.format(new Date(item.startTime))}</td>
                    <td className="px-4 py-3.5 tabular-nums">{dateTime.format(new Date(item.endTime))}</td>
                    <td className="px-4 py-3.5"><span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${status?.style || ''}`}>
                      {status?.label || 'Chưa xác định'}
                    </span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data && !loading && !error && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 px-4 py-3 text-xs text-[var(--text-muted)] tabular-nums">
            <span>{data.totalCount} lượt · Trang {page}/{totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                className="inline-flex min-h-8 items-center justify-center gap-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                disabled={page <= 1}
                onClick={() => { setLoading(true); setPage(page - 1); }}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" /> Trước
              </button>
              <button
                type="button"
                className="inline-flex min-h-8 items-center justify-center gap-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                disabled={page >= totalPages}
                onClick={() => { setLoading(true); setPage(page + 1); }}
              >
                Sau <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </Card>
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
  const role = useUserStore((state) => state.role);
  const assignedLots = useUserStore((state) => state.assignedLots);
  const activeLotId = useParkingLotStore((state) => state.activeLotId);
  const lot = assignedLots.find(({ id }) => id === activeLotId) ?? assignedLots[0];
  const isStaff = role === 'staff';
  const [demoBypassed, setDemoBypassed] = useState<boolean>(() => isStaffDemoBypassEnabled());

  const handleEnableDemoBypass = () => {
    setStaffDemoBypassEnabled(true);
    setDemoBypassed(true);
  };

  const handleDisableDemoBypass = () => {
    setStaffDemoBypassEnabled(false);
    setDemoBypassed(false);
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
      <LotDetailHeader activeTab="reservations" />
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-6">
        <div className="flex items-start sm:items-center gap-3 pb-4 border-b border-[var(--border-main)]">
          <div
            className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <CalendarCheck size={20} />
          </div>
          <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">Danh sách đặt chỗ</h1>
              {lot && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-main)] shadow-2xs">
                  <Building2 size={14} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                  <span>{lot.name}</span>
                </span>
              )}
              <p className="basis-full text-xs sm:text-sm text-[var(--text-muted)]">
                Tra cứu và kiểm tra các lượt đặt chỗ trước tại bãi trực.
              </p>
            </div>
          </div>
        </div>
        {isStaff && lot && demoBypassed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2 text-[var(--text-main)]">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--status-res-text)]">
                <FlaskConical className="size-3" aria-hidden="true" />
                DEMO
              </span>
              <span>
                Đang xem danh sách đặt chỗ ở chế độ Demo (bỏ qua kiểm tra ca làm).
              </span>
            </div>
            <button
              type="button"
              onClick={handleDisableDemoBypass}
              className="cursor-pointer rounded-xl border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--status-res-text)] transition-colors hover:bg-[var(--bg-surface-2)]"
            >
              Bật lại kiểm tra ca
            </button>
          </div>
        )}
        {lot ? (
          <ReservationsTable
            key={lot.id}
            lotId={lot.id}
            lotName={lot.name}
            isStaff={isStaff}
            demoBypassed={demoBypassed}
            onEnableDemoBypass={handleEnableDemoBypass}
          />
        ) : (
          <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-12 text-center text-sm text-[var(--text-muted)] shadow-xs">
            <CalendarCheck className="size-6 opacity-60" aria-hidden="true" />
            Chưa có bãi trực được phân công.
          </div>
        )}
      </main>
    </div>
  );
}
