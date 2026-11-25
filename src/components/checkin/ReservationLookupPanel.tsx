import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown } from 'lucide-react';
import { BookingReservation, BOOKING_STATUS_CONFIG } from '@/domain/entities/booking.entity';
import { bookingService, getEffectiveBookingStatus } from '@/services/api/booking.service';
import { CashPaymentButton } from './CashPaymentButton';
import { EARLY_ENTRY_MINUTES, isTooEarlyForCheckIn } from '@/utils/bookingEntryWindow';

export interface ReservationLookupPanelProps {
  lotId?: string;
  /** Called when the staff picks a paid booking to prefill the check-in lane. */
  onUseForCheckIn: (booking: BookingReservation) => void;
}

// Reservation/subscription QR codes look like RES-..., SUB-..., or BK-...; anything else is treated as a plate.
const isReservationCode = (q: string) => /^(RES|SUB|BK)-/i.test(q.trim());

function getCheckInRejectionReason(booking: BookingReservation, currentLotId?: string): string | null {
  if (
    currentLotId &&
    booking.lotId &&
    booking.lotId.trim().toLowerCase() !== currentLotId.trim().toLowerCase()
  ) {
    return 'Vé thuộc bãi khác';
  }
  const effectiveStatus = String(getEffectiveBookingStatus(booking) ?? '').toLowerCase();
  const rawStatus = String(booking.status ?? '').toLowerCase();
  if (effectiveStatus === 'cancelled' || effectiveStatus === 'canceled' || rawStatus.startsWith('cancel')) {
    return 'Vé đã bị hủy';
  }
  if (effectiveStatus === 'expired' || rawStatus === 'expired') {
    return 'Vé đã hết hạn';
  }
  if (effectiveStatus === 'completed' || rawStatus === 'completed') {
    return 'Vé đã hoàn tất';
  }
  return null;
}

export const ReservationLookupPanel: React.FC<ReservationLookupPanelProps> = ({ lotId, onUseForCheckIn }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookingReservation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState('');
  const lotGenerationRef = useRef(0);

  // Results belong to the lot they were searched at; actions on them would send the new lot.
  useEffect(() => {
    lotGenerationRef.current += 1;
    setResults(null);
    setError(null);
    setLastQuery('');
    setLoading(false);
  }, [lotId]);

  const search = async (raw: string) => {
    const q = raw.trim();
    if (!q || !lotId) return;
    const capturedGen = lotGenerationRef.current;
    setLoading(true);
    setError(null);
    setLastQuery(q);
    try {
      const found = await bookingService.lookupReservations(
        lotId,
        isReservationCode(q) ? { code: q.toUpperCase() } : { plate: q }
      );
      if (capturedGen !== lotGenerationRef.current) return;
      setResults(found);
    } catch (err) {
      if (capturedGen !== lotGenerationRef.current) return;
      setResults(null);
      setError((err as Error)?.message || 'Không thể tra cứu vé.');
    } finally {
      if (capturedGen === lotGenerationRef.current) {
        setLoading(false);
      }
    }
  };

  return (
    <section aria-label="Tra cứu vé đặt trước" className="shrink-0 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="reservation-lookup-body"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Search className="size-3.5" aria-hidden="true" />
          Tra cứu vé
        </span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id="reservation-lookup-body" className="px-3 pb-3 flex flex-col gap-2 max-h-56 overflow-y-auto" data-lenis-prevent>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void search(query);
            }}
          >
            <input
              aria-label="Mã vé hoặc biển số"
              placeholder="Mã vé (RES-/SUB-/BK-…) hoặc biển số"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs focus:outline-none focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={loading || !query.trim() || !lotId}
              className="px-3 h-8 rounded-md bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              {loading ? 'Đang tìm...' : 'Tra cứu'}
            </button>
          </form>
          {error && (
            <p role="alert" className="text-xs text-red-500">
              {error}
            </p>
          )}
          {results && results.length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">Không tìm thấy vé nào cho "{lastQuery}".</p>
          )}
          {results && results.length > 0 && (
            <ul className="flex flex-col gap-1.5" aria-label="Kết quả tra cứu vé">
              {results.map((b) => {
                const unpaid = b.paymentStatus !== 'paid';
                const tooEarly = isTooEarlyForCheckIn(b.startTimeIso);
                const status = BOOKING_STATUS_CONFIG[getEffectiveBookingStatus(b)]?.label ?? '';
                const rejectionReason = getCheckInRejectionReason(b, lotId);
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-md border border-[var(--border-main)] text-xs">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold">
                        {b.bookingCode} · {b.licensePlate} · Ô {b.slotCode}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {b.startDate} {b.startTime} – {b.endDate} {b.endTime} · {status} ·{' '}
                        {b.totalFee.toLocaleString('vi-VN')} đ · {unpaid ? 'Chưa thanh toán' : 'Đã thanh toán'}
                      </span>
                      {(b.peakSurcharge ?? 0) > 0 && (
                        <span data-testid="lookup-peak-surcharge" className="text-[var(--text-muted)]">
                          Đã gồm phụ thu giờ cao điểm {(b.peakSurcharge ?? 0).toLocaleString('vi-VN')} ₫
                        </span>
                      )}
                    </div>
                    {rejectionReason ? (
                      <span
                        role="status"
                        data-testid="lookup-rejection-badge"
                        className="px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold"
                      >
                        {rejectionReason}
                      </span>
                    ) : unpaid ? (
                      <CashPaymentButton
                        orderReferenceId={b.id}
                        paymentType="BookingDeposit"
                        amount={b.totalFee}
                        lotId={lotId}
                        description={`vé ${b.bookingCode} – ${b.licensePlate}`}
                        onPaid={() => void search(lastQuery)}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUseForCheckIn(b)}
                        title={tooEarly ? `Xe chỉ được vào sớm tối đa ${EARLY_ENTRY_MINUTES} phút trước ${b.startTime} ${b.startDate}` : undefined}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] text-xs font-bold cursor-pointer hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                      >
                        Dùng cho check-in
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

export default ReservationLookupPanel;
