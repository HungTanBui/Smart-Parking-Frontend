import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, MapPin, Navigation, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import type { ActiveParkingSession } from '@/domain/entities/vehicle.entity';
import { checkinService, type MyVehicleParkingHistory } from '@/services/api/checkin.service';
import { formatPenaltySurchargeLabel } from '@/services/api/pricing.types';
import { formatVnDateTime, formatVnd } from '@/utils/dateTime';
import './vehicle-parking-sessions.css';

interface VehicleParkingSessionsProps {
  plate: string;
  active?: ActiveParkingSession;
}

interface ParkingSessionDetails {
  id: string;
  lotId?: string;
  lot: string;
  slot: string;
  entry: string;
  exit: string;
  duration: string;
  fee: string;
  status: string;
  penaltySurchargeVnd?: number;
  penaltyStartUtc?: string | null;
}

const cell = 'min-w-0 break-words text-left xl:px-3 xl:py-3 xl:whitespace-nowrap';
const mobileLabel = 'vehicle-session-label mb-0.5 block text-[11px] text-[var(--text-muted)] xl:hidden';
const activeCell = `${cell} xl:border-y xl:border-[var(--status-avail)]`;

export function VehicleParkingSessions({ plate, active }: VehicleParkingSessionsProps) {
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<MyVehicleParkingHistory | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectedSession, setSelectedSession] = useState<ParkingSessionDetails | null>(null);
  const isParked = Boolean(active);
  const activeSession: ParkingSessionDetails | null = active ? {
    id: 'active',
    lotId: active.lotId,
    lot: active.lotName,
    slot: active.slotCode || 'Chưa gán ô',
    entry: active.entryTime,
    exit: '—',
    duration: active.durationFormatted,
    fee: active.currentFee == null ? '—' : formatVnd(active.currentFee, '₫'),
    status: active.slotCode ? 'Đang đỗ' : 'Đang đỗ · Bị phạt',
  } : null;
  const completed = history?.items.map(session => ({
    id: session.id,
    lotId: session.lotId,
    lot: session.lotName || 'Bãi đỗ',
    slot: session.slotCode || 'Chưa gán ô',
    entry: formatVnDateTime(session.entryTimeUtc, { showSeconds: false }),
    exit: formatVnDateTime(session.exitTimeUtc, { showSeconds: false }),
    duration: session.duration,
    fee: session.feeVnd == null ? '—' : formatVnd(session.feeVnd, '₫'),
    status: 'Đã ra bãi',
    penaltySurchargeVnd: typeof session.penaltySurchargeVnd === 'number' && session.penaltySurchargeVnd > 0
      ? session.penaltySurchargeVnd
      : undefined,
    penaltyStartUtc: session.penaltyStartUtc ?? null,
  } satisfies ParkingSessionDetails)) ?? [];
  const rows = activeSession && page === 1 ? [activeSession, ...completed] : completed;

  useEffect(() => {
    const controller = new AbortController();
    checkinService.getMyVehicleParkingHistory(plate, page, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setHistory(result);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [plate, page, isParked, retry]);

  const changePage = (nextPage: number) => {
    setHistory(null);
    setError(false);
    setPage(nextPage);
  };

  return (
    <section className="min-w-0 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-3.5 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold text-[var(--text-main)] sm:text-base">Phiên đỗ xe</h3>
      {rows.length > 0 && (
        <div className="xl:overflow-x-auto">
          <table role="table" aria-label={`Phiên đỗ xe ${plate}`} className="block w-full border-separate border-spacing-0 text-xs xl:table">
            <thead className="hidden text-[var(--text-muted)] xl:table-header-group">
              <tr>
                {['Bãi đỗ', 'Ô đỗ', 'Giờ vào', 'Giờ ra', 'Thời lượng', 'Phí', 'Trạng thái'].map(label => (
                  <th key={label} scope="col" className={`${cell} font-medium`}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup" className="grid gap-2.5 text-[var(--text-main)] tabular-nums xl:table-row-group">
              {rows.map(session => {
                const parked = session.id === 'active';
                const rowCell = parked ? activeCell : `${cell} xl:border-b xl:border-[var(--border-main)]`;
                return (
                  <tr role="row" key={session.id} onClick={() => setSelectedSession(session)}
                    className={`grid cursor-pointer grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl border p-3 hover:bg-[var(--bg-surface-hover)] focus-within:bg-[var(--bg-surface-hover)] xl:table-row xl:border-0 xl:p-0 ${parked ? 'vehicle-active-session border-[var(--status-avail)]' : 'border-[var(--border-main)]'}`}>
                    <td role="cell" data-field="lot" className={`${rowCell} col-span-2 ${parked ? 'xl:rounded-l-lg xl:border-l' : ''}`}>
                      <button type="button" aria-label={`Chi tiết phiên đỗ tại ${session.lot}, ${session.entry}`}
                        className="w-full rounded-sm text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] xl:w-auto xl:text-xs xl:font-medium">
                        {parked && <MapPin aria-hidden="true" className="size-4 shrink-0 md:hidden" />}
                        <span>{session.lot}</span>
                        {parked && <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 md:hidden" />}
                      </button>
                    </td>
                    <td role="cell" data-field="slot" className={rowCell}><span className={mobileLabel}>Ô đỗ</span>{session.slot}</td>
                    <td role="cell" data-field="entry" className={rowCell}><span className={mobileLabel}>Giờ vào</span>{session.entry}</td>
                    <td role="cell" data-field="exit" className={rowCell}><span className={mobileLabel}>Giờ ra</span>{session.exit}</td>
                    <td role="cell" data-field="duration" className={rowCell}><span className={mobileLabel}>Thời lượng</span>{session.duration}</td>
                    <td role="cell" data-field="fee" data-empty={session.fee === '—'} className={rowCell}>
                      <span className={mobileLabel}>Phí</span>{session.fee}
                    </td>
                    <td role="cell" data-field="status" className={`${rowCell} ${parked ? 'font-medium text-[var(--status-avail-text)] xl:rounded-r-lg xl:border-r' : 'text-[var(--text-muted)]'}`}>
                      <span className={mobileLabel}>Trạng thái</span>
                      {session.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {error ? (
        <div className="mt-3 flex items-center gap-3 text-xs">
          <p role="status" className="text-[var(--text-muted)]">Chưa tải được lịch sử phiên đỗ.</p>
          <button type="button" className="font-medium text-[var(--primary)] hover:underline" onClick={() => setRetry(value => value + 1)}>Thử lại</button>
        </div>
      ) : !history ? (
        <p role="status" className="mt-3 text-xs text-[var(--text-muted)]">Đang tải phiên đỗ…</p>
      ) : !active && history.items.length === 0 && (
        <p className="mt-3 text-xs text-[var(--text-muted)]">Chưa có phiên đỗ xe.</p>
      )}
      {(rows.length > 0 || page > 1) && (
        <nav aria-label="Trang lịch sử phiên đỗ" className="mt-3 flex items-center justify-end gap-3 text-xs">
          <button type="button" aria-label="Trang trước" disabled={page <= 1} onClick={() => changePage(page - 1)}
            className="grid size-11 place-items-center rounded-lg border border-[var(--border-main)] text-[var(--primary)] enabled:hover:bg-[var(--bg-surface-hover)] disabled:text-[var(--text-muted)] disabled:opacity-50 sm:size-9">
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span aria-current="page" aria-live="polite" className="text-[var(--text-muted)]">Trang {page}</span>
          <button type="button" aria-label="Trang sau" disabled={!history?.hasMore} onClick={() => changePage(page + 1)}
            className="grid size-11 place-items-center rounded-lg border border-[var(--border-main)] text-[var(--primary)] enabled:hover:bg-[var(--bg-surface-hover)] disabled:text-[var(--text-muted)] disabled:opacity-50 sm:size-9">
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </nav>
      )}
      {selectedSession && createPortal(
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <AccessibleDialog label="Chi tiết phiên đỗ" onClose={() => setSelectedSession(null)}
            className="max-h-[calc(100dvh-1rem)] w-full overflow-auto rounded-t-3xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[var(--text-main)] shadow-xl sm:max-w-sm sm:rounded-2xl sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold">Chi tiết phiên đỗ</h3>
                <p className="mt-1 break-words text-sm">{selectedSession.lot}</p>
              </div>
              <button type="button" aria-label="Đóng" onClick={() => setSelectedSession(null)}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] sm:size-8">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
              {[
                ['Ô đỗ', selectedSession.slot],
                ['Trạng thái', selectedSession.status],
                ['Giờ vào', selectedSession.entry],
                ['Giờ ra', selectedSession.exit],
                ['Thời lượng', selectedSession.duration],
                ['Phí', selectedSession.fee],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[var(--text-muted)]">{label}</dt>
                  <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
              {(selectedSession.penaltySurchargeVnd ?? 0) > 0 && (
                <div className="col-span-2" data-testid="vehicle-session-penalty-surcharge">
                  <dt className="text-[var(--danger-text)] font-medium">
                    {formatPenaltySurchargeLabel(selectedSession.penaltyStartUtc)}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--danger-text)] tabular-nums">
                    {formatVnd(selectedSession.penaltySurchargeVnd, '₫')}
                  </dd>
                </div>
              )}
            </dl>
            <Link to={`/find?${new URLSearchParams(selectedSession.lotId ? { lotId: selectedSession.lotId } : { q: selectedSession.lot })}`} className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--on-primary)] hover:bg-[var(--primary-hover)]">
              <Navigation aria-hidden="true" className="size-4" />
              Tìm bãi đỗ
            </Link>
          </AccessibleDialog>
        </div>,
        document.body
      )}
    </section>
  );
}
