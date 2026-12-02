import React from 'react';
import { MousePointer, RotateCw, Check, X, ShieldAlert, Eye, Car, Clock, AlertTriangle } from 'lucide-react';
import { SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import { SlotBookedInterval } from '@/services/api/booking.service';
import { formatBookedInterval } from '@/utils/bookingDuration';
import { PENALTY_SLOT_BOOKING_TOOLTIP } from './penaltyMapUtils';

export interface MapLegendProps {
  selectedSpot?: SpotInfo | null;
  onConfirmSpot?: (spotId: string) => void;
  onClearSpot?: () => void;
  isStaff?: boolean;
  onOpenStaffDetail?: () => void;
  occupiedPlate?: string | null;
  onOpenSessionDetail?: () => void;
  /** Booked schedule intervals for the selected spot on the inspected day(s). */
  selectedSpotSchedules?: SlotBookedInterval[];
  /** Human-readable date label (e.g. "16/11") shown alongside schedules. */
  scheduleDateLabel?: string;
  /** Whether slot schedule data is being fetched. */
  isLoadingSchedules?: boolean;
  /** True when user has filtered map availability by a future time range. */
  isTimeFilterActive?: boolean;
  /** True when the selected spot overlaps a booking in the active time filter. */
  isConflictingWithFilter?: boolean;
}

/**
 * Định dạng tên tầng và khu đỗ xe chuẩn hóa:
 * - Ngoài trời: "Ngoài trời - Zone A" (viết hoa chuẩn chữ đầu và Zone)
 * - Tầng toà nhà: "Tầng G - Zone A", "Tầng 1 - Zone J", "Tầng G - Zone D" (thay vì "Khu A" hay "zone A" chữ thường)
 */
export const formatZoneLocation = (floorName?: string, zone?: string): string => {
  const isOutdoor = (floorName && floorName.toLowerCase().includes('ngoài trời')) ||
    (zone && zone.toLowerCase().includes('ngoài trời'));

  // Làm sạch các phần mô tả mở ngoặc như (Hàng Chéo Khu 1)
  let sanitizedZone = (zone || '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();

  if (isOutdoor) {
    if (sanitizedZone && /ngoài trời\s*-\s*zone/i.test(sanitizedZone)) {
      return sanitizedZone.replace(/ngoài trời\s*-\s*zone/gi, 'Ngoài trời - Zone');
    }
    const cleanZone = sanitizedZone
      .replace(/^ngoài trời/i, '')
      .replace(/^[\s•\-]+/, '')
      .replace(/^khu\s+/i, '')
      .replace(/^zone\s+/i, '')
      .trim();
    return cleanZone ? `Ngoài trời - Zone ${cleanZone}` : 'Ngoài trời';
  }

  // Bãi trong nhà / nhiều tầng: loại bỏ hậu tố mô tả nếu có
  sanitizedZone = sanitizedZone.replace(/\s*[-–—].*$/, '').trim();

  // Bãi trong nhà / nhiều tầng
  let fName = (floorName || 'Tầng G').trim();
  fName = fName.replace(/\s*\([^)]*\)/g, '').trim();
  if (fName.toLowerCase().includes('trệt') || fName.toLowerCase().includes('ground') || fName.toLowerCase() === 'floor g' || fName.toLowerCase() === 'g') {
    fName = 'Tầng G';
  }

  const cleanZone = sanitizedZone
    .replace(/^khu\s+/i, '')
    .replace(/^zone\s+/i, '')
    .trim();
  const zLabel = cleanZone ? `Zone ${cleanZone}` : '';

  if (fName && zLabel) {
    return `${fName} - ${zLabel}`;
  }
  return fName || zLabel;
};

export const MapLegend: React.FC<MapLegendProps> = ({
  selectedSpot,
  onConfirmSpot,
  onClearSpot,
  isStaff = false,
  onOpenStaffDetail,
  occupiedPlate,
  onOpenSessionDetail,
  selectedSpotSchedules,
  scheduleDateLabel,
  isLoadingSchedules = false,
  isTimeFilterActive = false,
  isConflictingWithFilter = false,
}) => {
  const isAvailable = !selectedSpot?.status || selectedSpot.status === 'available';
  const isOccupied = selectedSpot?.status === 'occupied';
  const isReserved = selectedSpot?.status === 'reserved';
  const isMaintenance = selectedSpot?.status === 'maintenance';
  const isUnavailable = selectedSpot?.status === 'unavailable';
  const isPenalty = Boolean(selectedSpot?.isPenaltySlot || selectedSpot?.isPenaltyZone);
  const isBlockedForTimeFilter = Boolean(isTimeFilterActive && (isReserved || isConflictingWithFilter));

  return (
    <div className="slot-status-palette flex flex-col border-t border-[var(--border-main)] shrink-0 select-none transition-all z-10">
      {/* 1. Dòng chú thích trạng thái & hướng dẫn tương tác (Màu nền: bg-surface-2) */}
      <div className="h-10 px-4 md:px-6 flex items-center justify-between text-[11px] overflow-x-auto gap-4 transition-colors bg-[var(--bg-surface-2)]">
        {/* Trái: Chú thích màu sắc */}
        <div className="flex items-center gap-4 shrink-0 text-[var(--text-muted)] font-medium">
          <span className="font-bold text-[var(--text-main)]">Chú thích:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-avail)] shadow-xs shadow-[var(--primary-glow)]" />
            Còn trống
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-occ)]" />
            Đang đỗ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-res)]" />
            Đã đặt trước
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-maint)]" />
            Bảo trì
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-unavail)] border border-slate-500/40" />
            Vô hiệu
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-penalty)]" />
            Khu phạt
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0284c7]/20 border border-[#0284c7]" />
            Khu vực xe điện
          </span>
        </div>

        {/* Phải: Hướng dẫn thao tác */}
        <div className="hidden md:flex items-center gap-4 text-[var(--text-dim)] shrink-0 font-medium">
          <span className="flex items-center gap-1.5">
            <MousePointer size={12} className="text-[var(--primary)]" />
            Chạm vào ô đỗ để chọn & đặt chỗ
          </span>
          <span className="flex items-center gap-1.5">
            <RotateCw size={12} className="text-[var(--primary)]" />
            Kéo chuột để xoay 3D • Cuộn để phóng to/thu nhỏ
          </span>
        </div>
      </div>

      {/* 2. Dòng thông tin slot đã chọn & Nút xác nhận đặt / Thông tin xe */}
      {selectedSpot && (
        <div className="border-t border-[var(--border-main)] bg-[var(--bg-surface)] px-4 md:px-6 py-3.5 md:py-4 min-h-[58px] md:min-h-[62px] flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
          {/* Thông tin ô đỗ đã chọn */}
          <div className="flex items-center gap-3.5 flex-wrap">
            <div className="flex items-baseline gap-2">
              <span className="text-xs uppercase font-bold text-[var(--text-muted)] tracking-wider">
                Ô đã chọn:
              </span>
              <span className="text-base md:text-lg font-black text-[var(--text-main)] tracking-tight">
                {selectedSpot.id}
              </span>
            </div>

            {/* Vị trí tầng & khu */}
            {(selectedSpot.floorName || selectedSpot.zone) && (
              <span className="text-xs text-[var(--text-muted)] font-medium">
                ({formatZoneLocation(selectedSpot.floorName, selectedSpot.zone)})
              </span>
            )}

            {/* Trạng thái slot */}
            {isPenalty && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--bg-surface-2)] text-[var(--status-penalty-text)] border border-[var(--status-penalty)] inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-penalty)]" />
                Khu phạt
              </span>
            )}
            {isAvailable && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
                Còn trống
              </span>
            )}
            {isOccupied && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-occ)]/15 text-[var(--status-occ)] border border-[var(--status-occ)]/30 inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-occ)]" />
                Đang có xe đỗ
              </span>
            )}
            {isReserved && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-res)]/15 text-[var(--status-res-text)] border border-[var(--status-res)]/30 inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-res)]" />
                Đã đặt trước
              </span>
            )}
            {isMaintenance && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-maint)]/15 text-[var(--status-maint)] border border-[var(--status-maint)]/30 inline-flex items-center gap-1">
                <ShieldAlert size={12} />
                Đang bảo trì
              </span>
            )}
            {isUnavailable && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black text-white border border-neutral-600 inline-flex items-center gap-1">
                <ShieldAlert size={12} />
                Tạm khóa
              </span>
            )}
            {isUnavailable && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30 inline-flex items-center gap-1">
                <ShieldAlert size={12} />
                Vô hiệu hóa
              </span>
            )}

            {/* Khi có xe đỗ: Chỉ hiển thị biển số và nút Chi tiết mở modal cho Nhân viên (Staff). User bình thường không được xem biển số */}
            {isStaff && isOccupied && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs text-[var(--text-main)] shadow-xs">
                  <Car size={13} className="text-[var(--primary)]" />
                  <span className="text-[11px] text-[var(--text-muted)] font-normal">Biển số:</span>
                  <span className="font-bold tracking-wide uppercase">
                    {occupiedPlate || selectedSpot.vehicle?.plate || 'Đang cập nhật'}
                  </span>
                </div>

                {(onOpenSessionDetail || onOpenStaffDetail) && (
                  <button
                    type="button"
                    onClick={onOpenSessionDetail || onOpenStaffDetail}
                    className="px-3 py-1 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-[var(--primary-glow)] cursor-pointer transition-transform hover:scale-[1.02] active:scale-[0.98]"
                    title="Xem chi tiết phiên gửi xe"
                  >
                    <Eye size={13} />
                    <span>Chi tiết</span>
                  </button>
                )}
              </div>
            )}

            {/* Khoảng cách / Tiện ích */}
            {selectedSpot.distanceToLift && (
              <span className="hidden lg:inline text-xs text-[var(--text-dim)]">
                • {selectedSpot.distanceToLift}
              </span>
            )}

            {/* Lịch đã đặt trong ngày của ô đang chọn */}
            {(!isStaff || (selectedSpotSchedules && selectedSpotSchedules.length > 0)) && (
              <div className="flex items-center gap-1.5 flex-wrap" data-testid="selected-spot-schedules">
                {isLoadingSchedules ? (
                  <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                    <Clock size={12} className="animate-pulse" />
                    Đang tải lịch đặt...
                  </span>
                ) : selectedSpotSchedules && selectedSpotSchedules.length > 0 ? (
                  <>
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                      <Clock size={12} />
                      <span>Lịch đã đặt{scheduleDateLabel ? ` (${scheduleDateLabel})` : ''}:</span>
                    </span>
                    {selectedSpotSchedules.slice(0, 4).map((interval, idx) => (
                      <span
                        key={`${interval.startTime}-${idx}`}
                        className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 tabular-nums"
                      >
                        {formatBookedInterval(interval)}
                      </span>
                    ))}
                    {selectedSpotSchedules.length > 4 && (
                      <span className="text-[11px] text-[var(--text-muted)] font-semibold">
                        +{selectedSpotSchedules.length - 4} khung giờ khác
                      </span>
                    )}
                  </>
                ) : selectedSpotSchedules ? (
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                    <Clock size={12} />
                    <span>Trống suốt {scheduleDateLabel ? `ngày ${scheduleDateLabel}` : 'hôm nay'}</span>
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {/* Cảnh báo trùng lịch khi người dùng đang lọc theo khung giờ */}
          {!isStaff && isBlockedForTimeFilter && (
            <div
              role="alert"
              className="w-full order-last flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium"
            >
              <AlertTriangle size={14} className="shrink-0" />
              <span>Ô này đã có lịch đặt trong khung giờ bạn chọn. Vui lòng đổi khung giờ hoặc chọn ô màu xanh khác.</span>
            </div>
          )}

          {/* Nhóm nút hành động: Hủy & (nếu user) Xác nhận đặt */}
          <div className="w-full sm:w-auto flex items-center justify-end gap-2">
            <button
              onClick={onClearSpot}
              className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Bỏ chọn ô này"
            >
              <X size={14} />
              <span>Hủy</span>
            </button>

            {!isStaff && (
              <button
                onClick={() => onConfirmSpot?.(selectedSpot.id)}
                disabled={isOccupied || isMaintenance || isUnavailable || isBlockedForTimeFilter || isPenalty}
                aria-disabled={isOccupied || isMaintenance || isUnavailable || isBlockedForTimeFilter || isPenalty ? 'true' : undefined}
                title={isPenalty ? PENALTY_SLOT_BOOKING_TOOLTIP : undefined}
                className={`flex-1 sm:flex-initial justify-center px-4.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                  isOccupied || isMaintenance || isUnavailable || isBlockedForTimeFilter || isPenalty
                    ? 'bg-[var(--bg-surface-2)] text-[var(--text-dim)] border border-[var(--border-main)] cursor-not-allowed opacity-60'
                    : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] cursor-pointer shadow-[var(--primary-glow)] hover:scale-[1.02] active:scale-[0.98]'
                }`}
              >
                <Check size={14} className="stroke-[2.5]" />
                <span>Xác nhận đặt</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MapLegend;
