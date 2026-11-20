import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarCheck2, CarFront, Clock3, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService, getBookingTimeRangeMs } from '@/services/api/booking.service';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';
import PendingBookingBanner from '@/components/booking/PendingBookingBanner';
import { timeLabel } from './ParkingTimePicker';

export function HomeReservations() {
  const [upcoming, setUpcoming] = useState<BookingReservation[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const pending = usePendingBookingStore(s => s.pendingBooking);
  useEffect(() => {
    let active = true;
    async function load() {
      const found: BookingReservation[] = [];
      try {
        let page = 1;
        do {
          const result = await bookingService.getMyBookings({ status: 'confirmed', pageSize: 50, page });
          if (!active) return;
          found.push(...result.items.filter(item => item.status === 'confirmed' && getBookingTimeRangeMs(item).endMs > Date.now()));
          if (page >= result.totalPages || !result.items.length) break;
          page++;
        } while (active);
        setUpcoming(found.sort((a, b) => getBookingTimeRangeMs(a).startMs - getBookingTimeRangeMs(b).startMs).slice(0, 2));
        setState('ready');
      } catch {
        if (active) setState('error');
      }
    }
    void load();
    return () => { active = false; };
  }, []);
  return <section className="home-section">
    <div className="home-section-head"><h2>Lượt đặt sắp tới</h2>
      <Link className="home-link" to="/bookings">Tất cả lượt đặt <ArrowUpRight size={16} /></Link>
    </div>
    <div className="reservation-list">
      <PendingBookingBanner />
      {upcoming.map(item => <article key={item.id} className="home-ticket">
        <span className="ticket-icon"><CalendarCheck2 /></span>
        <div><span className="ticket-status">Đã xác nhận</span><h3>{item.lotName || item.bookingCode}</h3>
          <p><Clock3 size={14} /> {timeLabel(item.startDate + 'T' + item.startTime)} – {timeLabel((item.endDate || item.startDate) + 'T' + item.endTime)}</p>
          <p><CarFront size={14} /> {item.licensePlate}{item.slotCode && ' · Ô ' + item.slotCode}</p></div>
      </article>)}
      {!upcoming.length && (!pending || state !== 'ready') && <div className="home-ticket empty-ticket">
        <span className="ticket-icon"><Ticket /></span><div><h3>{state === 'loading' ? 'Đang tải lượt đặt…' : state === 'error' ? 'Chưa tải được lượt đặt' : 'Bạn chưa có lượt đặt sắp tới'}</h3>
        <p>{state === 'error' ? 'Mở danh sách lượt đặt để kiểm tra lại.' : state === 'ready' ? 'Lượt đặt đã xác nhận sẽ xuất hiện tại đây.' : ''}</p></div>
      </div>}
    </div>
  </section>;
}
