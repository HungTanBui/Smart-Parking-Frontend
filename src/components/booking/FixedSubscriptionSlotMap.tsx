import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, MapPin, Maximize2, Minimize2, X } from 'lucide-react';
import LotMapViewer from '@/components/lot-detail/LotMapViewer';
import {
  type BookableSlotDto,
  normalizeBookingSlotCode,
} from '@/services/api/booking.service';
import {
  normalizeSlotStatus,
  ParkingSpotService,
  type ParkingFacilityInfoDto,
  type ParkingSlotApiDto,
} from '@/services/api/parking-spot.service';
import { useThemeStore } from '@/stores/useThemeStore';
import { type LotLayoutKind, resolveLotLayoutInfo } from '@/utils/lotLayoutKind';
import { isPhysicalSlotBlocked, setSlotOverrideKeys } from '@/utils/slotTimeOverride';

interface FixedSubscriptionSlotMapProps {
  lotId: string;
  lotCode?: string | null;
  lotName?: string | null;
  availableSlots: BookableSlotDto[];
  selectedSlotId: string;
  loading: boolean;
  onSelect: (slotId: string) => void;
}

const stripFloorPrefix = (code: string): string =>
  code.replace(/^(\d+|G|F\d+|B\d+)-/i, '').trim();

const formatFloorTabLabel = (floorNumber: number, kind: LotLayoutKind): string => {
  if (kind === 'outdoor' || kind === 'diagonal') return 'Ngoài trời';
  if (kind === 'underground') {
    if (floorNumber === 0) return 'Tầng B1';
    if (floorNumber === 1) return 'Tầng B2';
    return `Tầng B${floorNumber + 1}`;
  }
  return floorNumber === 0 ? 'Tầng G' : `Tầng ${floorNumber}`;
};

export function FixedSubscriptionSlotMap({
  lotId,
  lotCode,
  lotName,
  availableSlots,
  selectedSlotId,
  loading,
  onSelect,
}: FixedSubscriptionSlotMapProps) {
  const { theme } = useThemeStore();
  const [facilityInfo, setFacilityInfo] = useState<ParkingFacilityInfoDto | null>(null);
  const [chosenFloor, setChosenFloor] = useState<number | null>(null);
  const [layout, setLayout] = useState<{ floor: number; slots: ParkingSlotApiDto[] } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [unavailableNotice, setUnavailableNotice] = useState<{
    message: string;
    floor: number;
    selectedSlotId: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void ParkingSpotService.getFacilityInfo(lotId)
      .then((facility) => {
        if (active) setFacilityInfo(facility ?? null);
      })
      .catch(() => {
        if (active) setFacilityInfo(null);
      });
    return () => {
      active = false;
    };
  }, [lotId]);

  const { kind, canonicalLotCode } = useMemo(
    () =>
      resolveLotLayoutInfo({
        lotId,
        lotCode: lotCode || facilityInfo?.code,
        lotName: lotName || facilityInfo?.name,
      }),
    [lotId, lotCode, lotName, facilityInfo?.code, facilityInfo?.name]
  );

  const effectiveLotCode = lotCode || facilityInfo?.code || canonicalLotCode;
  const effectiveLotName = lotName || facilityInfo?.name;
  const isSingleFloor = kind === 'outdoor' || kind === 'diagonal';

  const floorList = useMemo(() => {
    if (isSingleFloor) {
      return [{ floorNumber: 0, label: 'Ngoài trời' }];
    }

    if (kind === 'underground') {
      if (facilityInfo?.floors?.length) {
        const sorted = Array.from(new Set(facilityInfo.floors.map((f) => f.floorNumber))).sort(
          (a, b) => a - b
        );
        return sorted.map((floorNumber) => ({
          floorNumber,
          label: formatFloorTabLabel(floorNumber, 'underground'),
        }));
      }
      return [
        { floorNumber: 0, label: 'Tầng B1' },
        { floorNumber: 1, label: 'Tầng B2' },
      ];
    }

    if (facilityInfo?.floors?.length) {
      const sorted = Array.from(new Set(facilityInfo.floors.map((f) => f.floorNumber))).sort(
        (a, b) => a - b
      );
      return sorted.map((floorNumber) => ({
        floorNumber,
        label: formatFloorTabLabel(floorNumber, 'building'),
      }));
    }

    if (availableSlots.length > 0) {
      const sorted = Array.from(new Set(availableSlots.map((s) => s.floorNumber))).sort(
        (a, b) => a - b
      );
      return sorted.map((floorNumber) => ({
        floorNumber,
        label: formatFloorTabLabel(floorNumber, 'building'),
      }));
    }

    return [
      { floorNumber: 0, label: 'Tầng G' },
      { floorNumber: 1, label: 'Tầng 1' },
      { floorNumber: 2, label: 'Tầng 2' },
      { floorNumber: 3, label: 'Tầng 3' },
    ];
  }, [isSingleFloor, kind, facilityInfo?.floors, availableSlots]);

  const selectedSlot = useMemo(
    () => availableSlots.find((slot) => slot.id === selectedSlotId),
    [availableSlots, selectedSlotId]
  );

  const floor = isSingleFloor
    ? 0
    : chosenFloor ?? selectedSlot?.floorNumber ?? floorList[0]?.floorNumber ?? 0;

  useEffect(() => {
    let active = true;
    void ParkingSpotService.getSlots(floor, lotId)
      .then((slots) => {
        if (active) setLayout({ floor, slots: slots ?? [] });
      })
      .catch(() => {
        if (active) setLayout({ floor, slots: [] });
      });
    return () => {
      active = false;
    };
  }, [floor, lotId]);

  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded]);

  const bookableFloorSlots = useMemo(
    () => (isSingleFloor ? availableSlots : availableSlots.filter((slot) => slot.floorNumber === floor)),
    [isSingleFloor, availableSlots, floor]
  );

  const isLayoutReady = layout?.floor === floor;
  const physicalSlots = useMemo(() => (layout?.floor === floor ? layout.slots : []), [layout, floor]);

  const slotStatusOverrides = useMemo(() => {
    const overrides: Record<string, string> = {};
    const bookableIds = new Set(bookableFloorSlots.map((slot) => slot.id));
    const bookableNormCodes = new Set(
      bookableFloorSlots.map((slot) => normalizeBookingSlotCode(slot.slotCode))
    );

    for (const ps of physicalSlots) {
      const rawStatus = normalizeSlotStatus(ps.status);
      const cleanNorm = normalizeBookingSlotCode(ps.slotCode);
      const isFree = bookableIds.has(ps.id) || bookableNormCodes.has(cleanNorm);
      const mappedStatus = isPhysicalSlotBlocked(rawStatus)
        ? rawStatus
        : isFree
          ? 'available'
          : 'reserved';

      setSlotOverrideKeys(overrides, ps.slotCode, mappedStatus, floor);
      const stripped = stripFloorPrefix(ps.slotCode);
      if (stripped && stripped !== ps.slotCode) {
        setSlotOverrideKeys(overrides, stripped, mappedStatus, floor);
      }
    }

    for (const slot of bookableFloorSlots) {
      const cleanNorm = normalizeBookingSlotCode(slot.slotCode);
      const floorKey = `${floor}:${cleanNorm}`;
      if (!overrides[floorKey]) {
        const stripped = stripFloorPrefix(slot.slotCode) || cleanNorm;
        setSlotOverrideKeys(overrides, stripped, 'available', floor);
      }
    }

    return Object.keys(overrides).length > 0 ? overrides : null;
  }, [physicalSlots, bookableFloorSlots, floor]);

  const selectedSlotMapCode = useMemo(() => {
    if (!selectedSlot) return null;
    if (!isSingleFloor && selectedSlot.floorNumber !== floor) return null;
    return normalizeBookingSlotCode(selectedSlot.slotCode) || stripFloorPrefix(selectedSlot.slotCode);
  }, [selectedSlot, isSingleFloor, floor]);

  const visibleUnavailableNotice =
    unavailableNotice &&
    unavailableNotice.floor === floor &&
    unavailableNotice.selectedSlotId === selectedSlotId
      ? unavailableNotice.message
      : null;

  const floorLabelFor = useCallback(
    (floorNumber: number) =>
      floorList.find((entry) => entry.floorNumber === floorNumber)?.label ??
      formatFloorTabLabel(floorNumber, kind),
    [floorList, kind]
  );

  const handleMapSlotSelect = useCallback(
    (slot: any, mapKind: LotLayoutKind) => {
      if (!slot) {
        setUnavailableNotice(null);
        onSelect('');
        return;
      }

      const rawCode = String(slot.displayLabel || slot.id || slot.code || '').trim();
      const clickedNorm = normalizeBookingSlotCode(rawCode);
      const singleFloorMap = mapKind === 'outdoor' || mapKind === 'diagonal';
      const clickedFloor = singleFloorMap
        ? 0
        : typeof slot.floorIndex === 'number'
          ? slot.floorIndex
          : floor;

      let matched = availableSlots.find(
        (candidate) =>
          (singleFloorMap || candidate.floorNumber === clickedFloor) &&
          normalizeBookingSlotCode(candidate.slotCode) === clickedNorm
      );

      if (!matched && singleFloorMap) {
        matched = availableSlots.find(
          (candidate) => normalizeBookingSlotCode(candidate.slotCode) === clickedNorm
        );
      }

      if (matched) {
        setUnavailableNotice(null);
        if (matched.id === selectedSlotId) {
          onSelect('');
        } else {
          onSelect(matched.id);
        }
        return;
      }

      const displayCode = stripFloorPrefix(rawCode) || clickedNorm || rawCode;
      setUnavailableNotice({
        message: `Ô ${displayCode} hiện không khả dụng cho kỳ vé tháng đã chọn. Vui lòng chọn ô màu xanh (Còn trống).`,
        floor,
        selectedSlotId,
      });
    },
    [availableSlots, floor, onSelect, selectedSlotId]
  );

  const handleFloorChange = (nextFloor: number) => {
    setChosenFloor(nextFloor);
    setUnavailableNotice(null);
  };

  return (
    <section
      aria-label="Chọn ô đỗ cố định trên sơ đồ 2D"
      role={isExpanded ? 'dialog' : undefined}
      aria-modal={isExpanded ? true : undefined}
      onClick={
        isExpanded
          ? (event) => {
              if (event.target === event.currentTarget) {
                setIsExpanded(false);
              }
            }
          : undefined
      }
      className={
        isExpanded
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-xs sm:p-5'
          : 'rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-3 sm:p-4'
      }
    >
      <div
        className={
          isExpanded
            ? 'flex h-full max-h-[92vh] w-full max-w-6xl flex-col gap-3 overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-3 shadow-2xl sm:p-5'
            : 'space-y-3'
        }
      >
        {/* Header & expand action */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-main)]">
              <MapPin className="size-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              Sơ đồ 2D · Chọn ô đỗ cố định
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Chạm vào ô màu xanh (Còn trống) để chọn vị trí cố định cho kỳ vé tháng.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Thu gọn sơ đồ 2D' : 'Mở rộng sơ đồ 2D'}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-main)] transition hover:bg-[var(--bg-surface-hover)]"
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                  <span>Thu gọn</span>
                </>
              ) : (
                <>
                  <Maximize2 className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                  <span>Mở rộng</span>
                </>
              )}
            </button>
            {isExpanded && (
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Đóng sơ đồ mở rộng"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* 2D Map Viewport */}
        <div
          className={`slot-status-palette relative w-full overflow-hidden rounded-xl border border-[var(--border-main)] bg-[var(--scene-bg)] ${
            isExpanded ? 'min-h-0 flex-1' : 'h-[380px] sm:h-[460px]'
          }`}
        >
          {floorList.length > 1 && (
            <div
              role="tablist"
              aria-label="Chọn tầng sơ đồ 2D"
              className="absolute top-2.5 right-2.5 z-20 flex max-w-[calc(100%-1.25rem)] items-center gap-1 overflow-x-auto rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)]/90 p-1 shadow-lg backdrop-blur-md"
            >
              {floorList.map((entry) => {
                const isActive = floor === entry.floorNumber;
                return (
                  <button
                    key={entry.floorNumber}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleFloorChange(entry.floorNumber)}
                    className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {entry.label}
                  </button>
                );
              })}
            </div>
          )}

          <LotMapViewer
            viewMode="2d"
            lotId={lotId}
            lotCode={effectiveLotCode}
            lotName={effectiveLotName}
            floorNumber={floor}
            selectedSlotId={selectedSlotMapCode}
            theme={theme}
            slotStatusOverrides={slotStatusOverrides}
            onSlotSelect={handleMapSlotSelect}
            className="h-full w-full"
          />

          {(loading || !isLayoutReady) && (
            <div
              role="status"
              className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] shadow-md backdrop-blur-md"
            >
              <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" aria-hidden="true" />
              <span>Đang tải sơ đồ và ô đỗ khả dụng…</span>
            </div>
          )}
        </div>

        {/* Legend & availability summary */}
        <div className="slot-status-palette flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-2 text-[11px] font-medium text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--status-avail)]" />
              Còn trống
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--status-occ)]" />
              Đang đỗ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--status-res)]" />
              Đã đặt trước / Không khả dụng
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--status-maint)]" />
              Bảo trì
            </span>
          </div>
          <span className="font-semibold tabular-nums text-[var(--text-main)]">
            {loading ? 'Đang kiểm tra chỗ trống…' : `Còn ${bookableFloorSlots.length} ô khả dụng`}
          </span>
        </div>

        {/* Feedback / Empty / Selected Footer */}
        {visibleUnavailableNotice && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-[var(--status-res-text)]"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{visibleUnavailableNotice}</span>
          </p>
        )}

        {!loading && isLayoutReady && bookableFloorSlots.length === 0 && (
          <p role="status" className="text-xs text-[var(--text-muted)]">
            Tầng này chưa có ô khả dụng cho kỳ vé đã chọn.
          </p>
        )}

        {selectedSlot && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-xs font-semibold text-[var(--primary)]"
          >
            <span className="flex items-center gap-1.5 tabular-nums">
              <Check className="size-4 shrink-0" aria-hidden="true" />
              Ô {stripFloorPrefix(selectedSlot.slotCode) || selectedSlot.slotCode} ·{' '}
              {floorLabelFor(selectedSlot.floorNumber)}
            </span>
            <button
              type="button"
              onClick={() => {
                setUnavailableNotice(null);
                onSelect('');
              }}
              className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-main)]"
            >
              Bỏ chọn
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
