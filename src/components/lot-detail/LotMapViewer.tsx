import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import UndergroundParkingSVGMap from '@/components/lot-detail/UndergroundParkingSVGMap';
import DiagonalParkingSVGMap from '@/components/lot-detail/DiagonalParkingSVGMap';
import { LayoutGridSpot } from '@/domain/entities';
import { normalizeBookingSlotCode } from '@/services/api/booking.service';
import { LotLayoutKind, resolveLotLayoutInfo } from '@/utils/lotLayoutKind';

const ParkingCanvas = lazy(() => import('@/three-engine/ParkingCanvas'));

interface LotMapViewerProps {
  viewMode: '2d' | '3d' | 'sky';
  lotId: string;
  lotCode?: string | null;
  lotName?: string | null;
  floorNumber?: number | null;
  floorName?: string | null;
  selectedSlotId?: string | null;
  focusSlot?: { code: string } | null;
  theme?: 'light' | 'dark';
  isStaff?: boolean;
  isEditable?: boolean;
  spots?: LayoutGridSpot[];
  batchSelectedSpotIds?: string[];
  slotStatusOverrides?: Record<string, string> | null;
  showSlotStatusColors?: boolean;
  ownParkedSlotCodes?: string[];
  onSlotSelect?: (slot: any, kind: LotLayoutKind, additive?: boolean) => void;
  onBoxSelect?: (codes: Set<string>) => void;
  onSelectionClear?: () => void;
  on3DError?: () => void;
  className?: string;
}

/**
 * Shared 2D SVG and 3D WebGL lot viewer used by both customer/staff lot overview
 * and manager layout editor screens so visuals and lot-type routing stay 100% consistent.
 */
const LotMapViewer: React.FC<LotMapViewerProps> = ({
  viewMode,
  lotId,
  lotCode,
  lotName,
  floorNumber = 0,
  floorName,
  selectedSlotId,
  focusSlot = null,
  theme = 'dark',
  isStaff = false,
  isEditable = false,
  spots,
  batchSelectedSpotIds = [],
  slotStatusOverrides = null,
  showSlotStatusColors = false,
  ownParkedSlotCodes = [],
  onSlotSelect,
  onBoxSelect,
  onSelectionClear,
  on3DError,
  className = 'w-full h-full',
}) => {
  const { kind, canonicalLotCode } = resolveLotLayoutInfo({
    lotId,
    lotCode,
    lotName,
    floorName,
  });
  const effectiveLotCode = canonicalLotCode || lotCode || lotId;
  const effectiveFloor =
    kind === 'outdoor' || kind === 'diagonal'
      ? 0
      : kind === 'underground' && typeof floorNumber === 'number' && floorNumber < 0
      ? Math.abs(floorNumber) - 1
      : floorNumber;

  const [threeError, setThreeError] = useState<string | null>(null);
  useEffect(() => {
    setThreeError(null);
  }, [viewMode, effectiveLotCode, effectiveFloor]);

  const additive = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const captureModifiers = (event: React.MouseEvent | React.PointerEvent) => {
    additive.current = event.ctrlKey || event.metaKey;
  };
  const selectSlot = (slot: any) => {
    if (onSelectionClear) onSlotSelect?.(slot, kind, additive.current);
    else onSlotSelect?.(slot, kind);
  };
  const handleEscape = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' && onSelectionClear) {
      event.stopPropagation();
      onSelectionClear();
    }
  };

  if (viewMode === '3d' || viewMode === 'sky') {
    return (
      <div className={`relative slot-status-palette ${className || ''}`.trim()}
        onPointerUpCapture={captureModifiers} onKeyDown={handleEscape}>
        {threeError ? (
          <div role="alert" className="grid h-full place-items-center p-6 bg-[var(--bg-surface)] text-center">
            <div className="max-w-sm space-y-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-5">
              <AlertTriangle size={28} className="mx-auto text-[var(--danger-text)]" aria-hidden="true" />
              <div className="text-sm font-bold text-[var(--text-main)]">Không thể hiển thị sơ đồ 3D</div>
              <p className="text-xs text-[var(--text-muted)]">{threeError}</p>
              {on3DError && (
                <button
                  type="button"
                  onClick={on3DError}
                  className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold cursor-pointer"
                >
                  Quay lại 2D
                </button>
              )}
            </div>
          </div>
        ) : (
          <Suspense fallback={
            <div role="status" className="grid h-full place-items-center text-sm text-[var(--text-muted)]">
              Đang tải sơ đồ 3D…
            </div>
          }>
            <ParkingCanvas
              focusSlot={focusSlot}
              lotId={effectiveLotCode}
              isOutdoor={kind === 'outdoor'}
              floorId={effectiveFloor}
              theme={theme}
              ui="embedded"
              isActive={true}
              className="w-full h-full"
              showSlotStatusColors={showSlotStatusColors}
              slotStatusOverrides={slotStatusOverrides}
              isEditable={isEditable}
              isStaff={isStaff}
              ownParkedSlotCodes={ownParkedSlotCodes}
              onSlotSelect={selectSlot}
              onLoadError={(reason) => setThreeError(reason || 'Không thể khởi tạo mô hình 3D.')}
              selectedSlotCodes={onSelectionClear ? spots?.filter((spot) => batchSelectedSpotIds.includes(spot.id)).map((spot) => spot.code) : undefined}
            />
          </Suspense>
        )}
      </div>
    );
  }

  return (
    <div className={`relative slot-status-palette ${className || ''}`.trim()}
      onClickCapture={(event) => {
        captureModifiers(event);
        if (suppressClick.current) {
          suppressClick.current = false;
          if (!(event.target instanceof Element && event.target.closest('[data-parking-slot="true"]'))) {
            event.stopPropagation();
          }
        }
      }}
      onKeyDownCapture={(event) => {
        additive.current = event.ctrlKey || event.metaKey;
        suppressClick.current = false;
      }}
      onKeyDown={handleEscape}
      onPointerDownCapture={(event) => {
        suppressClick.current = false;
        if (!onBoxSelect || !isEditable || event.button !== 0 || !event.shiftKey ||
            (event.target instanceof Element && event.target.closest('button'))) return;
        event.preventDefault();
        event.stopPropagation();
        start.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!start.current) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        setBox({
          left: Math.min(event.clientX, start.current.x) - bounds.left,
          top: Math.min(event.clientY, start.current.y) - bounds.top,
          width: Math.abs(event.clientX - start.current.x),
          height: Math.abs(event.clientY - start.current.y),
        });
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const { x, y } = start.current;
        start.current = null;
        suppressClick.current = true;
        setBox(null);
        if (Math.abs(event.clientX - x) < 4 && Math.abs(event.clientY - y) < 4) return;
        const codes = new Set<string>();
        event.currentTarget.querySelectorAll('[data-slot-id]').forEach((slot) => {
          const rect = slot.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          if (cx >= Math.min(x, event.clientX) && cx <= Math.max(x, event.clientX) &&
              cy >= Math.min(y, event.clientY) && cy <= Math.max(y, event.clientY)) {
            const key = normalizeBookingSlotCode(slot.getAttribute('data-slot-id') ?? '');
            if (key) codes.add(key);
          }
        });
        onBoxSelect?.(codes);
      }}
      onPointerCancel={() => { start.current = null; setBox(null); }}
    >
      {box && <div aria-hidden="true" className="pointer-events-none absolute z-20 border border-[var(--primary)] bg-[var(--primary-soft)]" style={box} />}
      {kind === 'diagonal' ? (
        <DiagonalParkingSVGMap
          lotId={effectiveLotCode}
          selectedSlotId={selectedSlotId}
          spots={spots}
          batchSelectedSpotIds={batchSelectedSpotIds}
          isEditable={isEditable}
          isStaff={isStaff}
          slotStatusOverrides={slotStatusOverrides}
          ownParkedSlotCodes={ownParkedSlotCodes}
          className="w-full h-full"
          onSlotSelect={selectSlot}
        />
      ) : kind === 'underground' ? (
        <UndergroundParkingSVGMap
          lotId={effectiveLotCode}
          floorId={effectiveFloor ?? 0}
          selectedSlotId={selectedSlotId}
          spots={spots}
          batchSelectedSpotIds={batchSelectedSpotIds}
          isEditable={isEditable}
          isStaff={isStaff}
          slotStatusOverrides={slotStatusOverrides}
          ownParkedSlotCodes={ownParkedSlotCodes}
          className="w-full h-full"
          onSlotSelect={selectSlot}
        />
      ) : kind === 'outdoor' ? (
        <OutdoorParkingSVGMap
          lotId={effectiveLotCode}
          floorId={effectiveFloor ?? 0}
          selectedSlotId={selectedSlotId}
          spots={spots}
          batchSelectedSpotIds={batchSelectedSpotIds}
          isEditable={isEditable}
          isStaff={isStaff}
          slotStatusOverrides={slotStatusOverrides}
          ownParkedSlotCodes={ownParkedSlotCodes}
          className="w-full h-full"
          onSlotSelect={selectSlot}
        />
      ) : (
        <ParkingSVGMap
          lotId={effectiveLotCode}
          floorId={effectiveFloor ?? 0}
          selectedSlotId={selectedSlotId}
          spots={spots}
          batchSelectedSpotIds={batchSelectedSpotIds}
          isEditable={isEditable}
          isStaff={isStaff}
          slotStatusOverrides={slotStatusOverrides}
          ownParkedSlotCodes={ownParkedSlotCodes}
          className="w-full h-full"
          onSlotSelect={selectSlot}
        />
      )}
    </div>
  );
};

export default LotMapViewer;
