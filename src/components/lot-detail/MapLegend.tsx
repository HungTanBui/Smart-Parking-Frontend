import React from 'react';
import { MousePointer, RotateCw, Check, X, ShieldAlert } from 'lucide-react';
import { SpotInfo } from '@/components/lot-detail/SelectedSpotCard';

export interface MapLegendProps {
  selectedSpot?: SpotInfo | null;
  onConfirmSpot?: (spotId: string) => void;
  onClearSpot?: () => void;
}

export const MapLegend: React.FC<MapLegendProps> = ({
  selectedSpot,
  onConfirmSpot,
  onClearSpot,
}) => {
  const isAvailable = !selectedSpot?.status || selectedSpot.status === 'available';
  const isOccupied = selectedSpot?.status === 'occupied';
  const isReserved = selectedSpot?.status === 'reserved';
  const isMaintenance = selectedSpot?.status === 'maintenance';

  return (
    <div className="flex flex-col border-t border-[var(--border-main)] shrink-0 select-none transition-all z-10">
      {/* 1. Dòng chú thích trạng thái & hướng dẫn tương tác (Màu nền mới: bg-surface-2) */}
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

      {/* 2. Dòng thông tin slot đã chọn & Nút xác nhận đặt (Màu nền mới: bg-surface, chiều cao tăng thêm) */}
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
                ({selectedSpot.floorName}
                {selectedSpot.zone ? ` • ${selectedSpot.zone}` : ''})
              </span>
            )}

            {/* Trạng thái slot */}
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-res)]/15 text-[var(--status-res)] border border-[var(--status-res)]/30 inline-flex items-center gap-1">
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

            {/* Khoảng cách / Tiện ích */}
            {selectedSpot.distanceToLift && (
              <span className="hidden lg:inline text-xs text-[var(--text-dim)]">
                • {selectedSpot.distanceToLift}
              </span>
            )}
          </div>

          {/* Nhóm nút hành động: Hủy & Xác nhận đặt */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClearSpot}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Bỏ chọn ô này"
            >
              <X size={14} />
              <span>Hủy</span>
            </button>

            <button
              onClick={() => onConfirmSpot?.(selectedSpot.id)}
              disabled={isOccupied || isMaintenance}
              className={`px-4.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                isOccupied || isMaintenance
                  ? 'bg-[var(--bg-surface-2)] text-[var(--text-dim)] border border-[var(--border-main)] cursor-not-allowed opacity-60'
                  : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] cursor-pointer shadow-[var(--primary-glow)] hover:scale-[1.02] active:scale-[0.98]'
              }`}
            >
              <Check size={14} className="stroke-[2.5]" />
              <span>Xác nhận đặt</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MapLegend;
