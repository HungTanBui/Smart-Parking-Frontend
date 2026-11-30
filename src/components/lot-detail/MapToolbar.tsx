import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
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
  Cpu,
} from 'lucide-react';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface MapToolbarProps {
  viewMode: '3d' | '2d' | 'sky';
  onViewModeChange: (mode: '3d' | '2d' | 'sky') => void;
  onBack?: () => void;
  onSelectOptimalSpot?: () => void;
  isStaff?: boolean;
  canSimulateIoT?: boolean;
  isIoTSimulatorOpen?: boolean;
  onToggleIoTSimulator?: () => void;
}

export const MapToolbar: React.FC<MapToolbarProps> = ({
  viewMode,
  onViewModeChange,
  onBack,
  onSelectOptimalSpot,
  isStaff = false,
  canSimulateIoT = false,
  isIoTSimulatorOpen = false,
  onToggleIoTSimulator,
}) => {
  const is3D = viewMode === '3d' || viewMode === 'sky';
  const [showVehicles, setShowVehicles] = useState(true);

  // Khi chuyển sang chế độ 3D, luôn mặc định là có xe
  useEffect(() => {
    if (viewMode === '3d') {
      setShowVehicles(true);
      bus.emit('ui:toggle-vehicles', true);
      setShowStatusColors(true);
      bus.emit('ui:toggle-status-colors', true);
    }
  }, [viewMode]);
  const [showStatusColors, setShowStatusColors] = useState(true);
  const [isExploded, setIsExploded] = useState(false);
  const [isTouring, setIsTouring] = useState(false);
  const [isToolsExpanded, setIsToolsExpanded] = useState(true);

  useEffect(() => {
    const unsubStart = bus.on('tour:started', () => {
      setIsTouring(true);
    });
    const unsubStop = bus.on('tour:stopped', () => {
      setIsTouring(false);
    });
    const unsubComplete = bus.on('tour:completed', () => {
      setIsTouring(false);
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
      onViewModeChange('3d');
      bus.emit('ui:isolate-floor', null);
      bus.emit('tour:request-start');
      setIsTouring(true);
    }
  };

  return (
    <div className="px-3 md:px-5 py-2 flex items-center justify-between gap-2 bg-[var(--bg-surface)] border-b border-[var(--border-main)] shrink-0 select-none z-10 transition-colors">
      {/* Left: Back button + View Mode (2D/3D) & 3D Interactive Tools */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại"
            title="Quay lại trang tìm bãi"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-main)] hover:text-[var(--primary)] transition-colors shrink-0 cursor-pointer px-1 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Quay lại</span>
          </button>
        )}

        {/* 2D / 3D Switcher Capsule */}
        <div className="flex items-center h-9 bg-[var(--bg-surface-2)] p-1 rounded-xl border border-[var(--border-main)] shrink-0">
          <button
            type="button"
            onClick={() => {
              onViewModeChange('2d');
            }}
            className={`flex items-center gap-1.5 h-7 px-2.5 sm:px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === '2d'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            <Layers size={14} />
            2D
          </button>
          <button
            type="button"
            onClick={() => {
              onViewModeChange('3d');
            }}
            className={`flex items-center gap-1.5 h-7 px-2.5 sm:px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${is3D
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            <Box size={14} />
            3D
          </button>
        </div>

        {/* Chỉ hiển thị bộ công cụ 3D khi đang ở chế độ 3D */}
        {is3D && (
          <>
            <button
              type="button"
              onClick={() => setIsToolsExpanded(!isToolsExpanded)}
              className={`size-9 rounded-xl border transition-colors flex items-center justify-center shrink-0 cursor-pointer ${isToolsExpanded
                ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                : 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] shadow-xs'
                }`}
              title={isToolsExpanded ? "Thu gọn danh sách công cụ" : "Mở rộng danh sách công cụ"}
              aria-label={isToolsExpanded ? "Thu gọn danh sách công cụ" : "Mở rộng danh sách công cụ"}
            >
              <ChevronRight
                size={16}
                className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${isToolsExpanded ? 'rotate-180' : 'rotate-0'
                  }`}
              />
            </button>

            <div
              className={`min-w-0 transition-[max-width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${isToolsExpanded
                ? 'max-w-[52vw] sm:max-w-[420px] md:max-w-[560px] overflow-x-auto filter-chip-scrollbar opacity-100'
                : 'max-w-0 overflow-hidden opacity-0 pointer-events-none'
                }`}
            >
              <div className="flex items-center gap-1.5 w-max">
                <button
                  type="button"
                  onClick={() => {
                    onViewModeChange('sky');
                    bus.emit('camera:preset', 'sky');
                  }}
                  className={`size-9 rounded-xl border transition-all flex items-center justify-center shrink-0 cursor-pointer ${viewMode === 'sky'
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                    }`}
                  title="Nhìn từ trên trời xuống bao quát toàn bãi"
                  aria-label="Nhìn từ trên trời xuống"
                >
                  <Cloud size={15} />
                </button>

                <button
                  type="button"
                  onClick={handleToggleTour}
                  className={`size-9 rounded-xl border transition-all flex items-center justify-center relative shrink-0 cursor-pointer ${isTouring
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold animate-pulse'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                    }`}
                  title={isTouring ? "Tạm dừng Auto Play" : "Auto Play"}
                  aria-label={isTouring ? "Tạm dừng Auto Play" : "Auto Play"}
                >
                  {isTouring ? (
                    <Pause size={16} />
                  ) : (
                    <Play size={16} className="translate-x-[1px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleToggleVehicles}
                  className={`size-9 rounded-xl border transition-all flex items-center justify-center shrink-0 cursor-pointer ${showVehicles
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                    }`}
                  title={showVehicles ? 'Đang hiện xe 3D (Bấm để ẩn)' : 'Đang ẩn xe 3D (Bấm để hiện)'}
                  aria-label="Bật tắt hiển thị xe 3D"
                >
                  <Car size={15} />
                </button>

                <button
                  type="button"
                  onClick={handleToggleStatusColors}
                  className={`size-9 rounded-xl border transition-all flex items-center justify-center shrink-0 cursor-pointer ${showStatusColors
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs shadow-[var(--primary-glow)] font-bold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                    }`}
                  title={showStatusColors ? 'Đang bật dải màu trạng thái (Bấm để tắt)' : 'Đang tắt dải màu trạng thái (Bấm để bật)'}
                  aria-label="Bật tắt màu trạng thái ô đỗ"
                >
                  <Palette size={15} />
                </button>

                <button
                  type="button"
                  onClick={handleToggleExplode}
                  className={`size-9 rounded-xl border transition-all flex items-center justify-center shrink-0 cursor-pointer ${isExploded
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent font-bold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)]'
                    }`}
                  title="Bung các tầng lên cao để quan sát không gian bên trong"
                  aria-label="Bung tầng"
                >
                  <Layers2 size={15} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onViewModeChange('3d');
                    bus.emit('camera:preset', 'overview');
                  }}
                  className="size-9 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)] transition-all flex items-center justify-center shrink-0 cursor-pointer"
                  title="Đặt lại toàn cảnh góc nhìn"
                  aria-label="Đặt lại toàn cảnh góc nhìn"
                >
                  <Maximize2 size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Right: Primary quick actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {!isStaff && onSelectOptimalSpot && (
          <button
            type="button"
            onClick={onSelectOptimalSpot}
            aria-label="Chỗ tối ưu (AI)"
            className="group h-9 inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-xl text-xs font-bold bg-gradient-to-r from-[var(--primary)] via-emerald-600 to-teal-600 dark:from-emerald-600 dark:via-emerald-500 dark:to-teal-500 text-white ring-1 ring-inset ring-white/20 shadow-sm shadow-emerald-950/15 hover:brightness-110 hover:shadow-md hover:shadow-[var(--primary)]/25 active:scale-[0.98] transition-all shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2"
          >
            <Sparkles size={14} className="shrink-0 text-amber-200 transition-transform duration-200 group-hover:rotate-12" aria-hidden="true" />
            <span className="tracking-tight">Chỗ tối ưu</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold tracking-wider uppercase leading-none">
              AI
            </span>
          </button>
        )}

        {canSimulateIoT && onToggleIoTSimulator && (
          <button
            type="button"
            aria-pressed={Boolean(isIoTSimulatorOpen)}
            onClick={onToggleIoTSimulator}
            className={`h-9 flex items-center gap-1 px-2.5 sm:px-3 rounded-xl text-xs font-bold border transition-all shrink-0 whitespace-nowrap cursor-pointer ${
              isIoTSimulatorOpen
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-transparent shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
            }`}
            title="Mở bảng điều khiển giả lập cảm biến IoT"
          >
            <Cpu size={14} className="shrink-0" />
            <span>Giả lập IoT</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default MapToolbar;
