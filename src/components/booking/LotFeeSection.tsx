import React, { useMemo } from 'react';
import {
  Receipt,
  Car,
  Zap,
  Moon,
  Clock,
  ShieldCheck,
  Tag,
  Info,
  Check,
} from 'lucide-react';
import { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { checkIsOvernightWindow } from '@/services/api/booking.service';

export interface LotFeeSectionProps {
  lotName?: string;
  slotType?: 'standard' | 'ev';
  pricing?: LotPricingPolicy | null;
  bookingDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  durationHours?: number;
  bookingType?: 'hourly' | 'monthly';
  onSelectSlotType?: (type: 'standard' | 'ev') => void;
  onApplyOvernightWindow?: () => void;
  className?: string;
}

export const LotFeeSection: React.FC<LotFeeSectionProps> = ({
  lotName = 'Bãi xe',
  slotType = 'standard',
  pricing,
  bookingDate,
  startTime,
  endDate,
  endTime,
  durationHours = 3,
  bookingType = 'hourly',
  onSelectSlotType,
  onApplyOvernightWindow,
  className = '',
}) => {
  // Extract dynamic pricing from backend policy with sensible defaults
  const baseHourlyPrice = pricing?.hourlyPrice && pricing.hourlyPrice > 0 ? pricing.hourlyPrice : 20000;
  const evHourlyPrice = pricing?.hourlyPrice ? Math.round(pricing.hourlyPrice * 1.5) : 30000;
  const overnightFee = pricing?.overnightFee && pricing.overnightFee > 0 ? pricing.overnightFee : 50000;
  const overnightStart = pricing?.overnightStart || '22:00';
  const overnightEnd = pricing?.overnightEnd || '06:00';
  const graceMinutes = pricing?.graceMinutes && pricing.graceMinutes > 0 ? pricing.graceMinutes : 15;
  const monthlyFee = pricing?.monthlyFee && pricing.monthlyFee > 0 ? pricing.monthlyFee : 1600000;

  // Responsiveness: check if overnight is currently active in user's selected time range
  const isOvernightActive = useMemo(() => {
    return checkIsOvernightWindow(bookingDate, startTime, endDate, endTime, overnightStart, overnightEnd);
  }, [bookingDate, startTime, endDate, endTime, overnightStart, overnightEnd]);

  // Responsiveness: check if duration falls within grace period
  const isGraceActive = useMemo(() => {
    return Math.round(durationHours * 60) <= graceMinutes;
  }, [durationHours, graceMinutes]);

  return (
    <div
      className={`p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4 ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
            <Receipt className="size-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold">4. Biểu phí bãi đỗ xe</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Bảng giá niêm yết công khai tại <strong className="text-[var(--text-main)] font-semibold">{lotName}</strong>
            </p>
          </div>
        </div>

        <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-500 select-none">
          <Check className="size-3" />
          <span>Niêm yết minh bạch</span>
        </div>
      </div>

      {/* Grid of Interactive & Responsive Fee Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* 1. Reservation Fee */}
        <div className="p-3.5 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 space-y-2 relative flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                <Tag className="size-3.5" />
                <span>Phí giữ chỗ đặt trước</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold">
                Đơn này
              </span>
            </div>
            <div className="text-lg font-sans font-bold text-[var(--primary)]">
              15.000 đ <span className="text-xs font-normal text-[var(--text-muted)]">/ lượt</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Bảo lưu vị trí ô đỗ đã chọn trước khi đến bãi. Giữ chỗ tối đa 15 phút tính từ giờ hẹn bắt đầu.
            </p>
          </div>
        </div>

        {/* 2. Standard Hourly Rate (Responsive to selected vehicle) */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 relative flex flex-col justify-between transition-colors ${
            slotType === 'standard'
              ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
              : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                <Car className="size-3.5 text-[var(--text-muted)]" />
                <span>Gửi xe tiêu chuẩn</span>
              </div>
              {slotType === 'standard' && (
                <span
                  aria-label="Đang chọn"
                  title="Đang chọn"
                  className="w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center select-none shadow-xs shrink-0"
                >
                  <Check className="size-3" />
                </span>
              )}
            </div>
            <div className="text-lg font-sans font-bold text-[var(--text-main)]">
              {baseHourlyPrice.toLocaleString('vi-VN')} đ{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">/ giờ</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Áp dụng cho xe ô tô tại các ô đỗ tiêu chuẩn. Tính theo block 15 phút linh hoạt sau giờ đầu.
            </p>
          </div>
        </div>

        {/* 3. EV Charging Rate (Responsive to selected EV vehicle) */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 relative flex flex-col justify-between transition-colors ${
            slotType === 'ev'
              ? 'bg-blue-500/10 border-blue-500 ring-1 ring-blue-500/30 shadow-xs'
              : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-500">
                <Zap className="size-3.5" />
                <span>Gửi xe sạc điện EV</span>
              </div>
              {slotType === 'ev' && (
                <span
                  aria-label="Đang chọn"
                  title="Đang chọn"
                  className="w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center select-none shadow-xs shrink-0"
                >
                  <Check className="size-3" />
                </span>
              )}
            </div>
            <div className="text-lg font-sans font-bold text-blue-500">
              {evHourlyPrice.toLocaleString('vi-VN')} đ{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">/ giờ</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Bao gồm chi phí giữ chỗ và điện năng sạc nhanh tại các ô chuyên dụng trang bị trụ sạc EV.
            </p>
          </div>
        </div>

        {/* 4. Overnight Rate (Responsive to selected time range) */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 flex flex-col justify-between transition-colors ${
            isOvernightActive
              ? 'bg-purple-500/10 border-purple-500 ring-1 ring-purple-500/30 shadow-xs'
              : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-purple-400">
                <Moon className="size-3.5" />
                <span>Gửi xe qua đêm</span>
              </div>
              {isOvernightActive ? (
                <span
                  aria-label="Đang áp dụng"
                  title="Đang áp dụng"
                  className="w-5 h-5 rounded-full bg-purple-500 text-white flex items-center justify-center select-none shadow-xs shrink-0"
                >
                  <Check className="size-3" />
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 font-medium select-none">
                  {overnightStart} – {overnightEnd}
                </span>
              )}
            </div>
            <div className="text-lg font-sans font-bold text-[var(--text-main)]">
              {overnightFee.toLocaleString('vi-VN')} đ{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">/ đêm</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Khung giờ gửi xe từ {overnightStart} đến {overnightEnd} sáng hôm sau. Camera AI và bảo vệ tuần tra 24/7.
            </p>
          </div>
        </div>

        {/* 5. Grace Period (Responsive when duration <= graceMinutes) */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 flex flex-col justify-between transition-all ${
            isGraceActive
              ? 'bg-emerald-500/10 border-emerald-500 ring-1 ring-emerald-500/30 shadow-xs'
              : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                <Clock className="size-3.5" />
                <span>Miễn phí ra vào</span>
              </div>
              {isGraceActive ? (
                <span
                  aria-label="Đang miễn phí"
                  title="Đang miễn phí"
                  className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center select-none shadow-xs shrink-0"
                >
                  <Check className="size-3" />
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold">
                  {graceMinutes} phút đầu
                </span>
              )}
            </div>
            <div className="text-lg font-sans font-bold text-emerald-500">
              {graceMinutes} phút đầu <span className="text-xs font-normal text-[var(--text-muted)]">miễn phí</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Xe vào đón/trả khách hoặc giao hàng và rời bãi trong vòng {graceMinutes} phút sẽ hoàn toàn không tính phí gửi.
            </p>
          </div>
        </div>

        {/* 6. Monthly Subscription */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 flex flex-col justify-between transition-all ${
            bookingType === 'monthly'
              ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
              : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                <ShieldCheck className="size-3.5 text-[var(--primary)]" />
                <span>Thuê bao tháng</span>
              </div>
              {bookingType === 'monthly' ? (
                <span
                  aria-label="Đang chọn gói tháng"
                  className="w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center select-none shadow-xs shrink-0"
                >
                  <Check className="size-3" />
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-bold">
                  Tiết kiệm 40%
                </span>
              )}
            </div>
            <div className="text-lg font-sans font-bold text-[var(--text-main)]">
              {monthlyFee.toLocaleString('vi-VN')} đ{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">/ tháng</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Dành cho cư dân & nhân viên văn phòng. Ra vào không giới hạn 24/7, cố định không phụ thu cao điểm.
            </p>
          </div>
        </div>
      </div>

      {/* Policy Notice Footer */}
      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-main)] flex items-start gap-2 text-xs text-[var(--text-muted)]">
        <Info className="size-4 text-[var(--primary)] shrink-0 mt-0.5" />
        <span className="leading-relaxed text-[11px]">
          <strong>Lưu ý:</strong> Chi phí tạm tính bao gồm <strong>Phí giữ chỗ bảo lưu (15.000 đ)</strong> và <strong>tiền gửi dự kiến</strong> theo khoảng thời gian bạn đã chọn. Khi lấy xe ra bãi, hệ thống barrier thông minh sẽ tự động đối soát chính xác theo thời gian thực tế.
        </span>
      </div>
    </div>
  );
};

export default LotFeeSection;
