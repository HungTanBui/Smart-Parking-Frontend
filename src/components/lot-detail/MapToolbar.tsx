import React, { useState, useEffect } from 'react';
import {
  Box,
  Layers,
  Cloud,
  Car,
  Palette,
  Sparkles,
  Layers2,
  Maximize2,
  Play,
  Pause,
  ChevronRight,
} from 'lucide-react';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface MapToolbarProps {
  viewMode: '3d' | '2d' | 'sky';
  onViewModeChange: (mode: '3d' | '2d' | 'sky') => void;
  onSelectOptimalSpot?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const MapToolbar: React.FC<MapToolbarProps> = ({
  viewMode,
  onViewModeChange,
  onSelectOptimalSpot,
  isSidebarCollapsed: _isSidebarCollapsed = false,
  onToggleSidebar: _onToggleSidebar,
}) => {
  // Mặc định luôn KHÔNG hiển thị xe để tối ưu hiệu năng
  const [showVehicles, setShowVehicles] = useState(false);
  const [showStatusColors, setShowStatusColors] = useState(true);
  const [isExploded, setIsExploded] = useState(false);
  const [isTouring, setIsTouring] = useState(false);
  const [tourCompleted, setTourCompleted] = useState(false);
  const [isToolsExpanded, setIsToolsExpanded] = useState(true);

  useEffect(() => {
    const unsubStart = bus.on('tour:started', () => {
      setIsTouring(true);
      setTourCompleted(false);
    });
    const unsubStop = bus.on('tour:stopped', () => {
      setIsTouring(false);
    });
    const unsubComplete = bus.on('tour:completed', () => {
      setIsTouring(false);
      setTourCompleted(true);
    });

    return () => {
      unsubStart?.();
      unsubStop?.();
      unsubComplete?.();
    };
  }, []);

  const handleToggleVehicles = () => {
    const next = !showVehicles;
    setShowVehicles(next);
    bus.emit('ui:toggle-vehicles', next);
  };

  const handleToggleStatusColors = () => {
    const next = !showStatusColors;
    setShowStatusColors(next);
    bus.emit('ui:toggle-status-colors', next);
  };

  const handleToggleExplode = () => {
    const next = !isExploded;
    setIsExploded(next);
    bus.emit('ui:toggle-explode', next);
  };

  const handleToggleTour = () => {
    if (isTouring) {
      bus.emit('tour:request-stop');
      setIsTouring(false);
    } else {
      setTourCompleted(false);
      onViewModeChange('3d');
      bus.emit('ui:isolate-floor', null);
      bus.emit('tour:request-start');
      setIsTouring(true);
    }
  };

  return (
    <div className="p-3 md:px-5 md:py-3 flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface)] border-b border-[var(--border-main)] shrink-0 select-none z-10 transition-colors">
      {/* Left: View Mode (3D/2D) & Interactive Tools */}
      <div className="flex items-center gap-2 flex-wrap">


        {/* 3D / 2D Switcher Capsule (Chỉ có 3D và 2D) */}
        <div className="flex items-center bg-[var(--bg-surface-2)] p-1 rounded-xl border border-[var(--border-main)] shrink-0">
          <button
            onClick={() => {
              onViewModeChange('3d');
              bus.emit('ui:isolate-floor', null);
              bus.emit('camera:preset', 'isometric');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === '3d'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            <Box size={14} />
            3D
          </button>
          <button
            onClick={() => {
              onViewModeChange('2d');
              bus.emit('camera:preset', 'topdown');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === '2d'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            <Layers size={14} />
            2D
          </button>
        </div>

        {/* Nút mũi tên thu vào / đưa ra danh sách công cụ */}
        <button
          onClick={() => setIsToolsExpanded(!isToolsExpanded)}
          className={`p-2 rounded-xl border transition-colors flex items-center justify-center shrink-0 ${isToolsExpanded
            ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
            : 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] shadow-xs'
            }`}
          title={isToolsExpanded ? "Thu gọn danh sách công cụ" : "Mở rộng danh sách công cụ"}
          aria-label={isToolsExpanded ? "Thu gọn danh sách công cụ" : "Mở rộng danh sách công cụ"}
        >
          <ChevronRight
            size={16}
            className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isToolsExpanded ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        {/* Danh sách công cụ (Có hiệu ứng trượt đưa ra / thu vào mượt mà 60fps) */}
        <div
          className={`overflow-hidden transition-[max-width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[max-width,opacity] ${isToolsExpanded
            ? 'max-w-[800px] opacity-100'
            : 'max-w-0 opacity-0 pointer-events-none'
            }`}
        >
          <div className="flex items-center gap-1.5 w-max py-0.5">
            {/* Nút Nhìn từ trên trời */}
            <button
              onClick={() => {
                onViewModeChange('sky');
                bus.emit('camera:preset', 'sky');
              }}
              className={`w-9 h-9 p-2 rounded-xl border transition-all flex items-center justify-center shrink-0 ${viewMode === 'sky'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                }`}
              title="Nhìn từ trên trời xuống bao quát toàn bãi"
              aria-label="Nhìn từ trên trời xuống"
            >
              <Cloud size={15} />
            </button>

            {/* Nút Auto Play */}
            <button
              onClick={handleToggleTour}
              className={`w-9 h-9 p-2 rounded-xl border transition-all flex items-center justify-center relative shrink-0 ${isTouring
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold animate-pulse'
                : tourCompleted
                  ? 'bg-[var(--bg-surface-2)] text-[var(--primary)] border-[var(--primary)]/60 hover:border-[var(--primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                }`}
              title={isTouring ? "Tạm dừng Auto Play" : tourCompleted ? "Đã xem xong - Bấm để xem lại" : "Auto Play"}
              aria-label={isTouring ? "Tạm dừng Auto Play" : tourCompleted ? "Đã xem xong - Bấm để xem lại" : "Auto Play"}
            >
              {isTouring ? (
                <Pause size={16} />
              ) : (
                <Play size={16} className={tourCompleted ? "translate-x-[1px]" : "translate-x-[1px]"} />
              )}
              {tourCompleted && !isTouring && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--primary)] border-2 border-[var(--bg-surface)] animate-ping" />
              )}
              {tourCompleted && !isTouring && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--primary)] border-2 border-[var(--bg-surface)]" />
              )}
            </button>

            {/* Nút Xe 3D */}
            <button
              onClick={handleToggleVehicles}
              className={`w-9 h-9 p-2 rounded-xl border transition-all flex items-center justify-center shrink-0 ${showVehicles
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                }`}
              title={showVehicles ? 'Đang hiện xe 3D (Bấm để ẩn)' : 'Đang ẩn xe 3D (Bấm để hiện)'}
              aria-label="Bật tắt hiển thị xe 3D"
            >
              <Car size={15} />
            </button>

            {/* Nút Bật/Tắt màu trạng thái ô đỗ */}
            <button
              onClick={handleToggleStatusColors}
              className={`w-9 h-9 p-2 rounded-xl border transition-all flex items-center justify-center shrink-0 ${showStatusColors
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                }`}
              title={showStatusColors ? 'Đang bật dải màu trạng thái (Bấm để tắt)' : 'Đang tắt dải màu trạng thái (Bấm để bật)'}
              aria-label="Bật tắt màu trạng thái ô đỗ"
            >
              <Palette size={15} />
            </button>

            {/* Nút Bung tầng (Explode) */}
            <button
              onClick={handleToggleExplode}
              className={`w-9 h-9 p-2 rounded-xl border transition-all flex items-center justify-center shrink-0 ${isExploded
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent font-bold'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                }`}
              title="Bung các tầng lên cao để quan sát không gian bên trong"
              aria-label="Bung tầng"
            >
              <Layers2 size={15} />
            </button>

            {/* Reset góc nhìn overview - Thiết kế và hover hoàn toàn đồng bộ với các icon công cụ */}
            <button
              onClick={() => {
                onViewModeChange('3d');
                bus.emit('camera:preset', 'overview');
              }}
              className="w-9 h-9 p-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)] transition-all flex items-center justify-center shrink-0"
              title="Đặt lại toàn cảnh góc nhìn"
              aria-label="Đặt lại toàn cảnh góc nhìn"
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        {/* Chỗ tối ưu AI */}
        <button
          onClick={onSelectOptimalSpot}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] transition-all shrink-0"
        >
          <Sparkles size={14} />
          Chỗ tối ưu (AI)
        </button>
      </div>
    </div>
  );
};

export default MapToolbar;
