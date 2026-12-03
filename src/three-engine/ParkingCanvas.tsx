import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Cuboid, Sparkles } from 'lucide-react';
// @ts-ignore
import { bus } from './building/core/EventBus.js';
import { ParkingSpotService, normalizeSlotStatus, normalizeSlotType } from '@/services/api/parking-spot.service';
import { normalizeBookingSlotCode } from '@/services/api/booking.service';
import { resolveEffectiveSlotData } from '@/utils/slotTimeOverride';

interface ParkingCanvasProps {
  lotId?: string;
  floorId?: number | null;
  theme?: 'dark' | 'light';
  ui?: 'standalone' | 'embedded';
  className?: string;
  configUrl?: string;
  isActive?: boolean;
  onLoadError?: (reason?: string) => void;
  selectedSlotCodes?: string[];
  onSlotSelect?: (slot: any) => void;
  isOutdoor?: boolean;
  /** A slot to select and fly to once the scene is ready (Navi's suggestion); a new object re-focuses the same slot. */
  focusSlot?: { code: string } | null;
  /** In reservation mode, show slot status colors (available, occupied, reserved, EV) */
  showSlotStatusColors?: boolean;
  /** Optional status overrides (e.g. when filtering slots by time range). */
  slotStatusOverrides?: Record<string, string> | null;
  /** True inside Manager layout editor where deactivated slots remain interactive. */
  isEditable?: boolean;
  /** True when viewed by staff/manager (allows clicking penalty slots). */
  isStaff?: boolean;
  /** Slot codes where the logged-in driver's own vehicle is parked. */
  ownParkedSlotCodes?: string[];
}

const lotJsonConfigCache: Record<string, any> = {};

export const ParkingCanvas: React.FC<ParkingCanvasProps> = ({
  lotId,
  floorId,
  theme = 'dark',
  ui = 'embedded',
  className = '',
  configUrl,
  isActive = true,
  onSlotSelect,
  onLoadError,
  selectedSlotCodes,
  isOutdoor: isOutdoorProp,
  focusSlot,
  showSlotStatusColors = false,
  slotStatusOverrides = null,
  isEditable = false,
  isStaff = false,
  ownParkedSlotCodes = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const onLoadErrorRef = useRef(onLoadError);
  useEffect(() => { onLoadErrorRef.current = onLoadError; }, [onLoadError]);

  const onSlotSelectRef = useRef(onSlotSelect);
  useEffect(() => {
    onSlotSelectRef.current = onSlotSelect;
  }, [onSlotSelect]);

  const slotStatusOverridesRef = useRef(slotStatusOverrides);
  useEffect(() => {
    slotStatusOverridesRef.current = slotStatusOverrides;
  }, [slotStatusOverrides]);

  // Reliable bus listener for slot selection from 3D canvas
  useEffect(() => {
    const unsub = bus.on('slot:selected', (slot: any) => {
      const overrides = slotStatusOverridesRef.current;
      if (overrides && slot?.id) {
        const effective = resolveEffectiveSlotData(
          { status: slot.status || 'available', plate: slot.vehicle?.plate ?? null },
          overrides,
          String(slot.id),
          slot.floorIndex ?? floorId ?? null
        );
        if (effective) {
          onSlotSelectRef.current?.({
            ...slot,
            status: effective.status,
            vehicle: effective.plate ? slot.vehicle : null,
          });
          return;
        }
      }
      onSlotSelectRef.current?.(slot);
    });
    return () => {
      unsub?.();
    };
  }, [floorId]);

  // Prevent mouse wheel inside 3D canvas from scrolling the outer webpage
  useEffect(() => {
    const el = containerRef.current;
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

  useEffect(() => {
    if (!containerRef.current) return;

    let isCancelled = false;
    let loadErrorReason: string | null = null;
    let contextLostEl: HTMLCanvasElement | null = null;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (!isCancelled) {
        onLoadErrorRef.current?.('Trình duyệt đã mất ngữ cảnh WebGL.');
      }
    };
    const attachContextLost = (viewer: any) => {
      const domEl = viewer?.sceneManager?.getDomElement?.() as HTMLCanvasElement | undefined;
      if (domEl) {
        contextLostEl = domEl;
        domEl.addEventListener('webglcontextlost', onContextLost);
      }
    };
    setIsLoading(true);

    const initViewer = async () => {
      let lotJsonConfig: any = null;

      const isDiagonal =
        lotId === 'lot-diagonal' ||
        lotId === 'lot-outdoor-d' ||
        lotId === 'lot-d' ||
        lotId === 'parking-facility-outdoor-diagonal-144' ||
        Boolean(lotId?.toLowerCase().includes('diagonal')) ||
        Boolean(lotId?.toLowerCase().includes('outdoor-d'));

      if (isDiagonal) {
        try {
          // @ts-ignore
          const { createDiagonalFacility } = await import('./diagonal/createDiagonalFacility.js');
          if (isCancelled || !containerRef.current) return;
          const viewer = createDiagonalFacility(containerRef.current, {
            theme,
            ui,
            lotId: lotId || 'lot-diagonal',
            ownParkedSlotCodes,
          });
          viewerRef.current = viewer;
          attachContextLost(viewer);
        } catch (err) {
          loadErrorReason = err instanceof Error ? err.message : 'Không thể khởi tạo bãi xe chéo 3D.';
          console.error('[ParkingCanvas] Error initializing diagonal 3D viewer:', err);
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      const isOutdoor =
        !isDiagonal && (
          Boolean(isOutdoorProp) ||
          lotId === 'lot-outdoor' ||
          lotId === 'lot-b' ||
          lotId?.toLowerCase() === '173144ff-f269-407c-921c-a38255947946' ||
          lotId === 'parking-facility-outdoor-aerial-200' ||
          Boolean(lotId?.toLowerCase().includes('outdoor'))
        );

      if (isOutdoor) {
        try {
          // @ts-ignore
          const { createOutdoorFacility } = await import('./outdoor/createOutdoorFacility.js');
          if (isCancelled || !containerRef.current) return;
          const viewer = createOutdoorFacility(containerRef.current, {
            theme,
            ui,
            lotId: lotId || 'lot-outdoor',
            ownParkedSlotCodes,
          });
          viewerRef.current = viewer;
          attachContextLost(viewer);
        } catch (err) {
          loadErrorReason = err instanceof Error ? err.message : 'Không thể khởi tạo bãi xe ngoài trời 3D.';
          console.error('[ParkingCanvas] Error initializing outdoor 3D viewer:', err);
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      const isUnderground =
        lotId === 'lot-underground' ||
        lotId === 'lot-c' ||
        lotId === 'parking-facility-underground-tower' ||
        Boolean(lotId?.toLowerCase().includes('underground'));

      if (isUnderground) {
        try {
          // @ts-ignore
          const { createUndergroundFacility } = await import('./underground/createUndergroundFacility.js');
          if (isCancelled || !containerRef.current) return;
          const viewer = createUndergroundFacility(containerRef.current, {
            theme,
            ui,
            lotId: lotId || 'lot-underground',
            ownParkedSlotCodes,
          });
          viewerRef.current = viewer;
          attachContextLost(viewer);

          if (floorId !== undefined && floorId !== null) {
            bus.emit('ui:isolate-floor', floorId);
          } else {
            bus.emit('ui:isolate-floor', null);
          }
        } catch (err) {
          loadErrorReason = err instanceof Error ? err.message : 'Không thể khởi tạo bãi xe ngầm 3D.';
          console.error('[ParkingCanvas] Error initializing underground 3D viewer:', err);
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      // 1. Tải cấu hình JSON riêng biệt của bãi xe (có bộ đệm cache trong RAM để mở lại 3D tức thì)
      const targetUrl = configUrl || (lotId === 'lot-central' ? '/layouts/lot_nguyen_hue.json' : `/layouts/${lotId || 'lot_nguyen_hue'}.json`);
      if (lotJsonConfigCache[targetUrl]) {
        lotJsonConfig = lotJsonConfigCache[targetUrl];
      } else {
        try {
          const res = await fetch(targetUrl);
          if (res.ok) {
            lotJsonConfig = await res.json();
            lotJsonConfigCache[targetUrl] = lotJsonConfig;
            console.log(`[ParkingCanvas] Loaded JSON configuration for "${lotJsonConfig.name || lotId}":`, targetUrl);
          }
        } catch (err) {
          console.warn(`[ParkingCanvas] Fallback to default config for "${lotId}":`, err);
        }
      }

      if (isCancelled || !containerRef.current) return;

      // 2. Lấy dữ liệu thực tế từ Database API để đồng bộ 100% với 3D
      // @ts-ignore
      const [{ generateBuildingSlots }, { createBuildingViewer }] = await Promise.all([
        import('./building/data/buildingConfig.js'),
        import('./building/createBuildingViewer.js'),
      ]);
      if (isCancelled || !containerRef.current) return;

      const slots = generateBuildingSlots();
      try {
        const apiSlots = await ParkingSpotService.getSlots(null, lotId);
        if (apiSlots && apiSlots.length > 0) {
          const apiMap = new Map(apiSlots.map((s) => [s.slotCode, s]));
          slots.forEach((slot: any) => {
            const apiSlot = apiMap.get(slot.id);
            if (apiSlot) {
              const statusStr = normalizeSlotStatus(apiSlot.status);
              slot.status = statusStr;
              slot.isPenaltySlot = Boolean(apiSlot.isPenaltySlot || apiSlot.isPenaltyZone);
              slot.isPenaltyZone = Boolean(apiSlot.isPenaltyZone);
              const slotTypeStr = normalizeSlotType(apiSlot.slotType);
              slot.isEV = slotTypeStr === 'ev' || Boolean((apiSlot as any).isEV);
              if (statusStr === 'occupied') {
                slot.vehicle = {
                  type: 'sedan',
                  color: '#ffffff',
                  plate: apiSlot.currentPlateNumber || '',
                  parkedAt: apiSlot.lastStatusChangedAt
                    ? new Date(apiSlot.lastStatusChangedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                    : '10:00',
                };
              } else {
                slot.vehicle = null;
              }
            }
          });
        }
      } catch (err) {
        console.warn('[ParkingCanvas] Không thể đồng bộ từ Database API, dùng fallback:', err);
      }

      if (isCancelled || !containerRef.current) return;

      try {
        const viewer = createBuildingViewer(containerRef.current, {
          theme,
          ui,
          lotId,
          buildingConfig: lotJsonConfig,
          slots,
          ownParkedSlotCodes,
        });
        viewerRef.current = viewer;
        attachContextLost(viewer);

        // If floorId was already selected before mount, apply isolation; ngược lại luôn để toàn cảnh và có xe
        if (floorId !== undefined && floorId !== null) {
          bus.emit('ui:isolate-floor', floorId);
        } else {
          bus.emit('ui:isolate-floor', null);
          bus.emit('ui:toggle-vehicles', true);
        }
      } catch (err) {
        loadErrorReason = err instanceof Error ? err.message : 'Không thể khởi tạo mô hình 3D.';
        console.error('[ParkingCanvas] Error initializing 3D viewer:', err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    // Yield control so React & browser paint the new page immediately (0ms router lag)
    const timer = setTimeout(() => {
      requestAnimationFrame(() => {
        void initViewer().finally(() => {
          if (!isCancelled && !viewerRef.current) {
            onLoadErrorRef.current?.(loadErrorReason ?? 'Trình duyệt không hỗ trợ WebGL hoặc không thể tải mô hình 3D.');
          }
        });
      });
    }, 35);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      contextLostEl?.removeEventListener('webglcontextlost', onContextLost);
      contextLostEl = null;
      viewerRef.current?.dispose?.();
      viewerRef.current = null;
    };
  }, [lotId, ui, configUrl, isOutdoorProp]);

  // Update theme dynamically without recreating the 3D scene
  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.setTheme(theme);
    }
  }, [theme]);

  // After the floor isolation below has run for this render, so the camera ends on the slot
  useEffect(() => {
    if (focusSlot && !isLoading) bus.emit('slot:select-by-id', focusSlot.code);
  }, [focusSlot, isLoading]);

  // Floor isolation synchronization
  useEffect(() => {
    if (floorId !== undefined && !isLoading) {
      bus.emit('ui:isolate-floor', floorId);
    }
  }, [floorId, isLoading]);

  // Status colors visibility synchronization: ONLY active in reservation mode
  useEffect(() => {
    if (!isLoading) {
      bus.emit('ui:toggle-status-colors', Boolean(showSlotStatusColors));
    }
    return () => {
      if (showSlotStatusColors) {
        bus.emit('ui:toggle-status-colors', false);
      }
    };
  }, [showSlotStatusColors, isLoading]);

  // Allow selecting unavailable slots only inside Manager edit mode
  useEffect(() => {
    if (!isLoading) {
      if (viewerRef.current?.raycastSystem) {
        viewerRef.current.raycastSystem.allowUnavailable = Boolean(isEditable);
      }
      bus.emit('ui:allow-unavailable', Boolean(isEditable));
    }
  }, [isEditable, isLoading]);

  // Allow selecting penalty slots for staff/manager, block for drivers
  useEffect(() => {
    if (!isLoading) {
      const allowPenalty = Boolean(isEditable || isStaff);
      if (viewerRef.current?.raycastSystem) {
        viewerRef.current.raycastSystem.allowPenalty = allowPenalty;
      }
      bus.emit('ui:allow-penalty', allowPenalty);
    }
  }, [isEditable, isStaff, isLoading]);

  // Highlight driver's own parked car when sitting on a penalty slot
  useEffect(() => {
    if (!isLoading) {
      bus.emit('ui:own-parked-slots', ownParkedSlotCodes);
    }
  }, [ownParkedSlotCodes, isLoading]);

  // Pause/resume 3D render loop when switching between 3D and 2D view
  useEffect(() => {
    if (!viewerRef.current?.sceneManager) return;
    if (isActive === false) {
      viewerRef.current.sceneManager.stop();
      if (viewerRef.current.raycastSystem) {
        viewerRef.current.raycastSystem.enabled = false;
      }
    } else {
      viewerRef.current.sceneManager.start();
      if (viewerRef.current.raycastSystem) {
        viewerRef.current.raycastSystem.enabled = true;
      }
    }
  }, [isActive]);

  useEffect(() => {
    const raycast = viewerRef.current?.raycastSystem;
    if (isLoading || !raycast || selectedSlotCodes === undefined) return;
    const selected = new Set(selectedSlotCodes.map(normalizeBookingSlotCode));
    raycast.setSelectedSlots?.(selected, normalizeBookingSlotCode, floorId ?? null);
  }, [selectedSlotCodes, isLoading, floorId]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-[400px] flex flex-col overflow-hidden ${className}`}
    >
      {/* High-tech Digital Twin Loading Overlay with smooth fadeout */}
      <div
        className={`absolute inset-0 z-30 flex flex-col items-center justify-center bg-[var(--scene-bg)] transition-opacity duration-500 ease-out select-none ${isLoading
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
          }`}
      >
        <div className="flex flex-col items-center p-6 md:p-7 rounded-3xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[var(--border-main)] shadow-2xl max-w-xs text-center select-none animate-in fade-in zoom-in-95 duration-300">
          {/* Animated 3D Digital Twin Icon */}
          <div className="relative w-16 h-16 mb-4 flex items-center justify-center">
            <div className="absolute inset-0 rounded-2xl bg-emerald-500/20 animate-ping duration-1000" />
            <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30">
              <Cuboid size={28} className="animate-pulse" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center shadow-xs">
              <Loader2 size={13} className="text-emerald-400 animate-spin" />
            </div>
          </div>

          <h4 className="text-sm font-extrabold text-[var(--text-main)] tracking-tight mb-1 flex items-center gap-1.5 justify-center">
            <span>Khởi tạo mô hình 3D</span>
            <Sparkles size={13} className="text-emerald-400" />
          </h4>
          <p className="text-xs text-[var(--text-muted)] font-medium leading-relaxed">
            Đang tải dữ liệu...
          </p>

          <div className="w-full mt-4 h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full animate-pulse w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ParkingCanvas;

