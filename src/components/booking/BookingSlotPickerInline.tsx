import React, { useState, useRef, useEffect } from 'react';
import { Eye, MapPin } from 'lucide-react';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import ParkingCanvas from '@/three-engine/ParkingCanvas';

export interface BookingSlotPickerInlineProps {
  lotId: string;
  lotName: string;
  floorNumber: number;
  floorName: string;
  selectedSlotCode: string;
  selectedSlotFloorNumber?: number;
  selectedSlotFloorName?: string;
  onSelectSlot: (slot: {
    slotCode: string;
    slotType: 'standard' | 'ev';
    floorNumber: number;
    floorName: string;
  }) => void;
  onFloorChange?: (floorNumber: number, floorName: string) => void;
  className?: string;
}

export const BookingSlotPickerInline: React.FC<BookingSlotPickerInlineProps> = ({
  lotId,
  lotName,
  floorNumber,
  floorName,
  selectedSlotCode,
  selectedSlotFloorNumber,
  selectedSlotFloorName,
  onSelectSlot,
  onFloorChange,
  className = '',
}) => {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const mapContainerRef = useRef<HTMLDivElement>(null);

  // Prevent mouse wheel inside model/map area from scrolling the outer webpage
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const isOutdoor =
    lotId === 'lot-outdoor' ||
    lotId === 'lot-b' ||
    lotId.toLowerCase().includes('outdoor');

  const floors = isOutdoor
    ? [{ index: 0, label: 'Ngoài trời' }]
    : [
        { index: 0, label: 'Tầng G' },
        { index: 1, label: 'Tầng 1' },
        { index: 2, label: 'Tầng 2' },
        { index: 3, label: 'Tầng 3' },
      ];

  const handleSlotSelect = (slot: any) => {
    if (!slot) return;
    const rawId = slot.id || slot.code || '';
    const clean = rawId.replace(/^(\d+|G|F\d+)-/i, '').trim();
    const slotFloorNum = slot.floorIndex ?? slot.floorNumber ?? floorNumber;
    const currentFloorLabel = isOutdoor
      ? 'Ngoài trời'
      : slot.floorName || (slotFloorNum === 0 ? 'Tầng G' : `Tầng ${slotFloorNum}`);

    onSelectSlot({
      slotCode: clean || rawId,
      slotType: slot.isEV || slot.type === 'ev' ? 'ev' : 'standard',
      floorNumber: isOutdoor ? 0 : slotFloorNum,
      floorName: currentFloorLabel,
    });
  };

  const isSlotOnCurrentFloor =
    !selectedSlotCode ||
    selectedSlotFloorNumber === undefined ||
    selectedSlotFloorNumber === floorNumber;

  const activeSlotIdForMap = isSlotOnCurrentFloor ? selectedSlotCode : undefined;

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Toolbar & Filters (Floors & 2D/3D Mode Switch) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        {/* Floor selector (if multi-level lot) */}
        {!isOutdoor ? (
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto">
            <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">Tầng:</span>
            {floors.map((fl) => (
              <button
                key={fl.index}
                type="button"
                onClick={() => onFloorChange?.(fl.index, fl.label)}
                className={`px-3 py-1 rounded-xl text-xs font-bold font-mono transition-colors cursor-pointer ${
                  floorNumber === fl.index
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
                }`}
              >
                {fl.label}
              </button>
            ))}

            {/* Hint if selected slot belongs to another floor */}
            {!isSlotOnCurrentFloor && selectedSlotCode && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-500 font-medium ml-1">
                <MapPin className="size-3" />
                <span>Ô <strong>{selectedSlotCode}</strong> ở {selectedSlotFloorName || 'tầng khác'}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedSlotFloorNumber !== undefined) {
                      onFloorChange?.(selectedSlotFloorNumber, selectedSlotFloorName || `Tầng ${selectedSlotFloorNumber}`);
                    }
                  }}
                  className="underline font-bold hover:text-amber-400 cursor-pointer"
                >
                  (Về tầng của ô)
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Khu vực:</span>
            <span className="text-xs font-bold px-3 py-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)]">
              Khu ngoài trời
            </span>
          </div>
        )}

        {/* 2D / 3D Switch */}
        <div className="inline-flex rounded-xl p-1 bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              viewMode === '2d'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Bản đồ 2D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
              viewMode === '3d'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Mô hình 3D
          </button>
        </div>
      </div>

      {/* Interactive Map Area */}
      <div
        ref={mapContainerRef}
        className="relative w-full h-[320px] sm:h-[380px] rounded-2xl overflow-hidden bg-[var(--bg-page)] border border-[var(--border-main)] shadow-inner"
      >
        {viewMode === '3d' ? (
          <div className="w-full h-full relative">
            <ParkingCanvas
              focusSlot={activeSlotIdForMap ? { code: activeSlotIdForMap } : null}
              lotId={lotId}
              floorId={floorNumber}
              onSlotSelect={handleSlotSelect}
              isOutdoor={isOutdoor}
              className="w-full h-full"
              showSlotStatusColors={true}
            />
            <div className="absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] text-xs text-[var(--text-muted)] shadow-md flex items-center gap-2 pointer-events-none">
              <Eye className="size-4 text-[var(--primary)]" />
              <span>Kéo chuột để xoay 3D • Cuộn để phóng to</span>
            </div>
          </div>
        ) : isOutdoor ? (
          <OutdoorParkingSVGMap
            lotId={lotId}
            floorId={0}
            selectedSlotId={activeSlotIdForMap}
            className="w-full h-full"
            onSlotSelect={handleSlotSelect}
          />
        ) : (
          <ParkingSVGMap
            lotId={lotId}
            floorId={floorNumber}
            selectedSlotId={activeSlotIdForMap}
            className="w-full h-full"
            onSlotSelect={handleSlotSelect}
          />
        )}

        {/* Legend Overlay */}
        <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] text-[11px] shadow-sm pointer-events-none">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Trống</span>
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span>Đang đỗ</span>
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>Đã đặt trước</span>
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span>Sạc EV</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default BookingSlotPickerInline;
