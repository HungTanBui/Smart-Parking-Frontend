import React, { useState } from 'react';
import { Box, Layers, Eye, EyeOff, Palette, Sparkles, Layers2, Maximize2 } from 'lucide-react';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface MapToolbarProps {
  currentFloor: number | null; // 0 = G, 1 = F1, 2 = F2, 3 = Rooftop, null = all
  onFloorChange: (floorIndex: number | null) => void;
  viewMode: '3d' | '2d';
  onViewModeChange: (mode: '3d' | '2d') => void;
  onSelectOptimalSpot?: () => void;
}

export const MapToolbar: React.FC<MapToolbarProps> = ({
  currentFloor = null,
  onFloorChange,
  viewMode,
  onViewModeChange,
  onSelectOptimalSpot,
}) => {
  const [showVehicles, setShowVehicles] = useState(true);
  const [showStatusColors, setShowStatusColors] = useState(true);
  const [isExploded, setIsExploded] = useState(false);

  // Exact floor structure matching BUILDING_CONFIG (G, F1, F2, Rooftop)
  const floors = [
    { index: 0, label: 'Tầng G' },
    { index: 1, label: 'Tầng F1' },
    { index: 2, label: 'Tầng F2' },
    { index: 3, label: 'Rooftop' },
  ];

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

  return (
    <div className="p-3 md:px-5 md:py-3 flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface)] border-b border-[var(--border-main)] shrink-0 select-none z-10 transition-colors">
      {/* Left: View Mode (3D/2D) & Feature Toggles (Xe 3D, Màu Status, Tầng bung) */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* 3D / 2D Switcher */}
        <div className="flex items-center bg-[var(--bg-surface-2)] p-1 rounded-xl border border-[var(--border-main)]">
          <button
            onClick={() => {
              onViewModeChange('3d');
              bus.emit('camera:preset', 'isometric');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              viewMode === '3d'
                ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Box size={14} />
            3D Isometric
          </button>
          <button
            onClick={() => {
              onViewModeChange('2d');
              bus.emit('camera:preset', 'topdown');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              viewMode === '2d'
                ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Layers size={14} />
            2D Mặt bằng
          </button>
        </div>

        {/* Nút Ẩn/Hiện xe 3D */}
        <button
          onClick={handleToggleVehicles}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
            showVehicles
              ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
              : 'bg-[var(--bg-surface-3)] text-[var(--text-muted)] border-dashed border-[var(--border-main)]'
          }`}
          title="Bật/Tắt hiển thị mô hình xe ô tô trên các tầng"
        >
          {showVehicles ? <Eye size={14} className="text-[var(--primary)]" /> : <EyeOff size={14} />}
          <span>{showVehicles ? 'Hiện xe' : 'Ẩn xe'}</span>
        </button>

        {/* Nút Bật/Tắt màu trạng thái ô đỗ */}
        <button
          onClick={handleToggleStatusColors}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
            showStatusColors
              ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
              : 'bg-[var(--bg-surface-3)] text-[var(--text-muted)] border-dashed border-[var(--border-main)]'
          }`}
          title="Bật/Tắt viền đèn màu trạng thái (Xanh trống / Đỏ bận)"
        >
          <Palette size={14} className={showStatusColors ? 'text-[var(--primary)]' : ''} />
          <span>Màu trạng thái</span>
        </button>

        {/* Nút Bung tầng (Explode) */}
        <button
          onClick={handleToggleExplode}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
            isExploded
              ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)] font-bold'
              : 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
          }`}
          title="Bung các tầng lên cao để quan sát không gian bên trong"
        >
          <Layers2 size={14} className={isExploded ? 'text-[var(--primary)]' : ''} />
          <span>{isExploded ? 'Gộp tầng' : 'Bung tầng'}</span>
        </button>

        {/* Chỗ tối ưu AI */}
        <button
          onClick={onSelectOptimalSpot}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] hover:bg-[var(--primary)] hover:text-black dark:hover:text-[#0b140e] transition-all"
        >
          <Sparkles size={14} />
          Chỗ tối ưu (AI)
        </button>

        {/* Reset góc nhìn overview */}
        <button
          onClick={() => bus.emit('camera:preset', 'overview')}
          className="p-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          title="Đặt lại toàn cảnh góc nhìn"
        >
          <Maximize2 size={15} />
        </button>
      </div>

      {/* Right: Floor Selector Pills [Tất cả] [Tầng G] [Tầng F1] [Tầng F2] [Rooftop] */}
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <button
          onClick={() => onFloorChange(null)}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap border ${
            currentFloor === null
              ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] border-transparent shadow-xs'
              : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)]'
          }`}
        >
          Tất cả tầng
        </button>
        {floors.map((fl) => {
          const isActive = currentFloor === fl.index;
          return (
            <button
              key={fl.index}
              onClick={() => onFloorChange(fl.index)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap border ${
                isActive
                  ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] border-transparent shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)]'
              }`}
            >
              {fl.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default MapToolbar;
