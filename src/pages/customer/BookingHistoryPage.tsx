import React from 'react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';

export const BookingHistoryPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      <LotDetailHeader activeTab="history" />

      <main className="flex-1 flex items-center justify-center p-6 pb-24 md:pb-6">
        <div className="text-center space-y-2">
          <h1 className="text-xl font-bold">Lịch sử</h1>
          <p className="text-sm text-[var(--text-muted)]">Chưa làm</p>
        </div>
      </main>
    </div>
  );
};

export default BookingHistoryPage;
