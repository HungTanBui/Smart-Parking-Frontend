import React from 'react';
import {
  ScanLine,
  CalendarCheck,
  MapPin,
  Tag,
  Gift,
} from 'lucide-react';

interface WalletUtilitiesGridProps {
  onOpenScanQr: () => void;
  onOpenMonthlyPass: () => void;
  onNavigateBooking: () => void;
  onOpenVouchers: () => void;
  onOpenRedeem?: () => void;
}

export const WalletUtilitiesGrid: React.FC<WalletUtilitiesGridProps> = ({
  onOpenScanQr,
  onOpenMonthlyPass,
  onNavigateBooking,
  onOpenVouchers,
  onOpenRedeem,
}) => {
  const utilities = [
    {
      id: 'scan-qr',
      title: 'Quét mã QR thanh toán',
      badge: 'Tại trạm',
      badgeColor: 'text-[var(--primary)] bg-[var(--primary)]/10 border-[var(--primary)]/20',
      icon: ScanLine,
      onClick: onOpenScanQr,
    },
    {
      id: 'monthly-pass',
      title: 'Vé tháng',
      badge: 'Giảm 30%',
      badgeColor: 'text-[var(--primary)] bg-[var(--primary)]/10 border-[var(--primary)]/20',
      icon: CalendarCheck,
      onClick: onOpenMonthlyPass,
    },
    {
      id: 'booking',
      title: 'Đặt chỗ',
      badge: 'Giữ ô trước',
      badgeColor: 'text-[var(--primary)] bg-[var(--primary)]/10 border-[var(--primary)]/20',
      icon: MapPin,
      onClick: onNavigateBooking,
    },
    {
      id: 'voucher',
      title: 'Voucher',
      badge: 'Kho ưu đãi',
      badgeColor: 'text-[var(--primary)] bg-[var(--primary)]/10 border-[var(--primary)]/20',
      icon: Tag,
      onClick: onOpenVouchers,
    },
    {
      id: 'redeem-points',
      title: 'Đổi điểm',
      badge: 'Ưu đãi',
      badgeColor: 'text-[var(--primary)] bg-[var(--primary)]/10 border-[var(--primary)]/20',
      icon: Gift,
      onClick: onOpenRedeem,
    },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Tiêu đề Tiện ích để bên ngoài thẻ giống bên Loyalty */}
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm sm:text-base text-[var(--text-main)]">
            Các tiện ích
          </span>
        </div>

      </div>

      {/* Thẻ Tiện ích: Chiều cao bằng với bên Loyalty */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-sm flex flex-col justify-center min-h-[260px] sm:min-h-[280px]">
        {/* Grid: Tiện ích - Đồng bộ 1 dạng: bg xanh lá, icon màu trắng */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 content-center py-1">
          {utilities.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="flex flex-col items-center text-center p-2 sm:p-2.5 rounded-2xl hover:bg-[var(--bg-surface-2)] transition-all duration-200 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[var(--primary)] border border-transparent hover:border-[var(--border-main)]"
              >
                {/* Icon Squircle: Đồng bộ 1 dạng, nền xanh lá, icon trắng */}
                <div className="relative mb-2">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center bg-[var(--primary)] text-white shadow-xs group-hover:scale-105 group-hover:bg-[var(--primary-hover)] group-active:scale-95 transition-all duration-200 shrink-0">
                    <Icon size={21} className="text-white" />
                  </div>
                </div>

                {/* Title */}
                <span className="text-xs sm:text-[13px] text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors leading-tight line-clamp-2 px-1">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
