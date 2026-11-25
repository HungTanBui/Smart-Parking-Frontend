import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import BookingHistoryView from '@/components/booking/BookingHistoryView';
import { BookingReservation } from '@/domain/entities/booking.entity';

export const BookingsPage: React.FC = () => {
  const navigate = useNavigate();

  const handleContinuePayment = (booking: BookingReservation) => {
    navigate(`/booking?resume=${encodeURIComponent(booking.id)}`);
  };

  const handleRebook = (booking: BookingReservation) => {
    const params = new URLSearchParams();
    params.set('lotId', booking.lotId);
    if (booking.lotName) params.set('lotName', booking.lotName);
    if (booking.floorNumber !== undefined) params.set('floor', String(booking.floorNumber));
    if (booking.floorName) params.set('floorName', booking.floorName);
    if (booking.slotCode) params.set('slotCode', booking.slotCode);
    if (booking.slotType) params.set('slotType', booking.slotType);
    navigate(`/booking?${params.toString()}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors font-sans">
      <LotDetailHeader activeTab="profile" />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)]">
              Đơn đặt chỗ của tôi
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Tra cứu vé đỗ xe, tiếp tục thanh toán đơn đang giữ chỗ và xem trạng thái đặt trước
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/find')}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <Compass className="size-4" />
            <span>Tìm bãi đặt chỗ</span>
          </button>
        </div>

        <BookingHistoryView
          onNewBookingClick={() => navigate('/find')}
          onContinuePayment={handleContinuePayment}
          onRebook={handleRebook}
        />
      </main>
    </div>
  );
};

export default BookingsPage;
