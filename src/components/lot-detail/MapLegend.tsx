import React from 'react';
import { MousePointer, RotateCw } from 'lucide-react';

export const MapLegend: React.FC = () => {
  return (
    <div className="h-10 px-4 md:px-6 flex items-center justify-between border-t border-[var(--border-main)] bg-[var(--bg-surface)] text-[11px] select-none shrink-0 overflow-x-auto gap-4 transition-colors z-10">
      {/* Left: Status indicators */}
      <div className="flex items-center gap-4 shrink-0 text-[var(--text-muted)] font-medium">
        <span className="font-bold text-[var(--text-main)]">Chú giải ô đỗ:</span>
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

      {/* Right: Interaction hints */}
      <div className="hidden md:flex items-center gap-4 text-[var(--text-dim)] shrink-0 font-medium">
        <span className="flex items-center gap-1.5">
          <MousePointer size={12} className="text-[var(--primary)]" />
          Chạm vào ô đỗ để xem chi tiết & đặt chỗ
        </span>
        <span className="flex items-center gap-1.5">
          <RotateCw size={12} className="text-[var(--primary)]" />
          Kéo chuột để xoay 3D • Cuộn để phóng to/thu nhỏ
        </span>
      </div>
    </div>
  );
};

export default MapLegend;
