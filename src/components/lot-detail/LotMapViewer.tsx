import React, { lazy, Suspense } from 'react';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import UndergroundParkingSVGMap from '@/components/lot-detail/UndergroundParkingSVGMap';
import DiagonalParkingSVGMap from '@/components/lot-detail/DiagonalParkingSVGMap';
import { LayoutGridSpot } from '@/domain/entities';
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
  onSlotSelect?: (slot: any, kind: LotLayoutKind) => void;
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
  className = 'w-full h-full',
}) => {
  const { kind, canonicalLotCode } = resolveLotLayoutInfo({
    lotId,
    lotCode,
    lotName,
    floorName,
  });
  const effectiveLotCode = canonicalLotCode || lotCode || lotId;
  const effectiveFloor = kind === 'outdoor' || kind === 'diagonal' ? 0 : floorNumber;

  if (viewMode === '3d' || viewMode === 'sky') {
    return (
      <div className={`slot-status-palette ${className || ''}`.trim()}>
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
            onSlotSelect={(slot) => onSlotSelect?.(slot, kind)}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className={`slot-status-palette ${className || ''}`.trim()}>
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
          onSlotSelect={(slot) => onSlotSelect?.(slot, kind)}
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
          onSlotSelect={(slot) => onSlotSelect?.(slot, kind)}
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
          onSlotSelect={(slot) => onSlotSelect?.(slot, kind)}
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
          onSlotSelect={(slot) => onSlotSelect?.(slot, kind)}
        />
      )}
    </div>
  );
};

export default LotMapViewer;
