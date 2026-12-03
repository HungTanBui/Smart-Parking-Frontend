import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Building2, Cuboid, Info, Layers, LayoutGrid, MapPin, Tag } from 'lucide-react';
import { toast } from 'sonner';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, Spinner } from '@/components/admin/AdminUi';
import { toApiErrorInfo } from '@/components/admin/adminHelpers';
import LotInfoPanel from '@/components/admin/LotInfoPanel';
import LotMapViewer from '@/components/lot-detail/LotMapViewer';
import { ManagerEmptyLotState, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import LotOverviewStrip from '@/components/manager/lot/LotOverviewStrip';
import LotStatusControl, { type OperationalLotStatus } from '@/components/manager/lot/LotStatusControl';
import SpotInspectorPanel from '@/components/manager/lot/SpotInspectorPanel';
import {
  buildCanonicalSlotMap,
  computeSpotCounts,
  mapBackendSlotsToLayoutSpots,
  resolvePendingSlotState,
  resolveSpotOccupancy,
  resolveSpotOperationalState,
} from '@/components/manager/lot/lotSpotMapper';
import type { AdminParkingLot, LayoutGridSpot, ParkingLot } from '@/domain/entities';
import { normalizeBookingSlotCode } from '@/services/api/booking.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { normalizeSlotStatus, ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { useThemeStore } from '@/stores/useThemeStore';
import { extractRoleFromJwt, homePathForRole, useUserStore } from '@/stores/useUserStore';
import { resolveLotLayoutInfo } from '@/utils/lotLayoutKind';

const formatOperatingHours = (lot: Pick<ParkingLot, 'is24Hours' | 'openTime' | 'closeTime'>): string | null => {
  if (lot.is24Hours) return 'Mở cửa 24/7';
  if (lot.openTime && lot.closeTime) {
    return `${lot.openTime.slice(0, 5)} – ${lot.closeTime.slice(0, 5)}`;
  }
  return null;
};

const toAdminLot = (item: ParkingLot): AdminParkingLot => {
  const rawStatus = String(item.status || 'Open').toLowerCase();
  const normalizedStatus: AdminParkingLot['status'] =
    item.isActive === false || rawStatus === 'inactive'
      ? 'inactive'
      : rawStatus === 'closed'
      ? 'closed'
      : rawStatus === 'maintenance'
      ? 'maintenance'
      : 'active';

  const total = item.totalCapacity ?? item.slots?.total ?? 0;
  const occupied = item.slots?.occupied ?? 0;
  const available = item.slots?.available ?? Math.max(0, total - occupied);
  const reserved = item.slots?.reserved ?? 0;
  const maintenance = item.slots?.maintenance ?? 0;
  const unavailable = item.slots?.unavailable ?? 0;

  return {
    id: item.id,
    code: item.code,
    name: item.name,
    address: item.address,
    district: '',
    city: '',
    lat: Number(item.latitude) || 0,
    lng: Number(item.longitude) || 0,
    status: normalizedStatus,
    totalCapacity: total,
    occupiedSlots: occupied,
    availableSlots: available,
    reservedSlots: reserved,
    maintenanceSlots: maintenance,
    unavailableSlots: unavailable,
    penaltySlotCount: item.penaltySlotCount,
    availablePenaltySlotCount: item.availablePenaltySlotCount,
    floorsCount: item.totalFloors ?? 0,
    floors: [],
    vehicleBreakdown: {
      car: { total, occupied },
      evCharging: { total: 0, occupied: 0 },
    },
    pricing: {
      hourlyCar: item.hourlyPrice ?? 0,
      overnightCar: 0,
      peakMultiplier: 1.0,
      gracePeriodMinutes: 0,
    },
    gatesCount: 0,
    camerasCount: 0,
    todayRevenue: null,
    todayCheckins: occupied,
    lastUpdated: item.updatedAt ? new Date(item.updatedAt).toLocaleTimeString('vi-VN') : '',
  };
};

/**
 * Trang Bãi đỗ hợp nhất cho Chủ bãi (Manager):
 * - Một Manager quản lý một bãi duy nhất nên vào thẳng trang quản lý chung (không qua danh sách chọn bãi).
 * - Gồm: Header trạng thái & bảng giá, thanh tổng quan sức chứa, bản đồ 2D/3D + thanh tra ô đỗ, và thẻ thông tin bãi.
 */
export const ManagerLotPage: React.FC = () => {
  const { theme } = useThemeStore();
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';
  const [searchParams] = useSearchParams();
  const lotIdParam = searchParams.get('lotId');

  const [lots, setLots] = useState<AdminParkingLot[]>([]);
  const [lotsLoading, setLotsLoading] = useState(true);
  const [lotsError, setLotsError] = useState<string | null>(null);
  const [hourlyPrice, setHourlyPrice] = useState<number | null>(null);
  const [operatingHoursLabel, setOperatingHoursLabel] = useState<string | null>(null);

  const selectedLot = useMemo(
    () => (lotIdParam ? lots.find((l) => l.id === lotIdParam) : undefined) ?? lots[0] ?? null,
    [lots, lotIdParam]
  );

  const [activeFloorIndex, setActiveFloorIndex] = useState(0);
  const floors = useMemo(() => {
    if (!selectedLot) return [];
    if (selectedLot.floors && selectedLot.floors.length > 0) return selectedLot.floors;
    if (selectedLot.floorsCount > 0) {
      return Array.from({ length: selectedLot.floorsCount }, (_, idx) => ({
        id: `fl-${selectedLot.id}-${idx}`,
        floorNumber: idx,
        name: idx === 0 ? 'Tầng G (Trệt)' : `Tầng ${idx}`,
        totalSlots: 0,
        availableSlots: 0,
        occupiedSlots: 0,
      }));
    }
    return [
      {
        id: `fl-${selectedLot.id}-0`,
        floorNumber: 0,
        name: 'Tầng G (Trệt)',
        totalSlots: 0,
        availableSlots: 0,
        occupiedSlots: 0,
      },
    ];
  }, [selectedLot]);

  const activeFloor = floors[activeFloorIndex] || floors[0];

  const [spots, setSpots] = useState<LayoutGridSpot[]>([]);
  const [persistedSpots, setPersistedSpots] = useState<LayoutGridSpot[]>([]);

  const [addToSelection, setAddToSelection] = useState(false);
  const [isSavingSpots, setIsSavingSpots] = useState(false);
  const [canvasViewMode, setCanvasViewMode] = useState<'2d' | '3d'>('2d');
  const [batchSelectedSpotIds, setBatchSelectedSpotIds] = useState<string[]>([]);
  const [batchSearchQuery, setBatchSearchQuery] = useState('');
  const [batchVehicleType, setBatchVehicleType] = useState<LayoutGridSpot['type'] | 'keep'>('keep');
  const [batchLotState, setBatchLotState] = useState<'available' | 'unavailable' | 'keep'>('keep');
  const [failedSlots, setFailedSlots] = useState<Array<{ id: string; code: string; reason: string }>>([]);
  const selectedSpotId = batchSelectedSpotIds.length === 1 ? batchSelectedSpotIds[0] : null;

  // 1. Tải bãi đỗ của Manager
  useEffect(() => {
    let isMounted = true;
    if (isUnauthorizedLoggedIn) return;

    ParkingLotService.getMyLots()
      .then((res) => {
        if (!isMounted) return;
        const items = res.items ?? [];
        setLots(items.map(toAdminLot));
        if (items[0]) {
          const target = (lotIdParam ? items.find((i) => i.id === lotIdParam) : undefined) ?? items[0];
          setOperatingHoursLabel(formatOperatingHours(target));
          setHourlyPrice(typeof target.hourlyPrice === 'number' ? target.hourlyPrice : null);
        }
      })
      .catch((err) => {
        console.warn('[ManagerLotPage] Không thể tải danh sách bãi đỗ:', err);
        if (isMounted) {
          setLots([]);
          setLotsError('Không tải được thông tin bãi đỗ. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (isMounted) setLotsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isUnauthorizedLoggedIn, lotIdParam]);

  // 2. Tải giá hiện hành & danh sách tầng của bãi đang quản lý
  useEffect(() => {
    let isMounted = true;
    if (!selectedLot?.id) return;

    ParkingLotService.getCurrentPricing(selectedLot.id)
      .then((pricing) => {
        if (!isMounted || !pricing) return;
        if (typeof pricing.hourlyPrice === 'number') {
          setHourlyPrice(pricing.hourlyPrice);
        }
      })
      .catch(() => {});

    ParkingLotService.getFloors(selectedLot.id)
      .then((backendFloors) => {
        if (!isMounted || !backendFloors || backendFloors.length === 0) return;
        setLots((prevLots) =>
          prevLots.map((l) =>
            l.id === selectedLot.id
              ? {
                  ...l,
                  floors: backendFloors.map((bf) => ({
                    id: bf.id,
                    floorNumber: bf.floorNumber,
                    name: bf.name || (bf.floorNumber === 0 ? 'Tầng G (Trệt)' : `Tầng ${bf.floorNumber}`),
                    totalSlots: bf.slotCount || bf.totalSlots || 0,
                    availableSlots: bf.availableSlots ?? 0,
                    occupiedSlots: bf.occupiedSlots ?? 0,
                  })),
                }
              : l
          )
        );
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [selectedLot?.id]);

  const { kind: lotKind, canonicalLotCode } = useMemo(
    () =>
      resolveLotLayoutInfo({
        lotId: selectedLot?.id,
        lotCode: selectedLot?.code,
        lotName: selectedLot?.name,
        floorName: activeFloor?.name,
      }),
    [selectedLot?.id, selectedLot?.code, selectedLot?.name, activeFloor?.name]
  );

  const canonicalSlotMap = useMemo(() => buildCanonicalSlotMap(lotKind), [lotKind]);

  // 3. Tải danh sách ô đỗ theo tầng
  useEffect(() => {
    let isMounted = true;
    setBatchSelectedSpotIds([]);
    setFailedSlots([]);
    setSpots([]);
    setPersistedSpots([]);
    if (!selectedLot?.id) return;

    const floorNum =
      lotKind === 'outdoor' || lotKind === 'diagonal'
        ? null
        : (activeFloor?.floorNumber ?? activeFloorIndex);

    ParkingSpotService.getSlots(floorNum, selectedLot.id)
      .then((realSlots) => {
        if (!isMounted) return;
        const mappedSpots = mapBackendSlotsToLayoutSpots({
          lotKind,
          realSlots,
          canonicalSlotMap,
          activeFloorIndex,
          floorNum,
        });
        setSpots(mappedSpots);
        setPersistedSpots(mappedSpots);
        setBatchSelectedSpotIds(mappedSpots.length ? [mappedSpots[0].id] : []);
      })
      .catch((err) => {
        console.warn('[ManagerLotPage] Không tải được danh sách ô đỗ:', err);
        if (isMounted) {
          setSpots([]);
          setPersistedSpots([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [activeFloorIndex, selectedLot?.id, activeFloor?.floorNumber, lotKind, canonicalSlotMap]);

  // 4. Đồng bộ trạng thái ô đỗ theo thời gian thực qua SignalR
  useEffect(() => {
    if (!selectedLot?.id) return;
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      if (!updatedSlot || !isSlotEventForLot(updatedSlot, selectedLot.id)) return;
      const statusStr = normalizeSlotStatus(updatedSlot.status) as LayoutGridSpot['status'];
      const targetCompact = normalizeBookingSlotCode(updatedSlot.slotCode);
      const nextLotStatus: LayoutGridSpot['lotStatus'] =
        statusStr === 'occupied' ? 'occupied' : statusStr === 'reserved' ? 'registered' : 'free';
      const nextLotState: LayoutGridSpot['lotState'] =
        statusStr === 'maintenance' || statusStr === 'unavailable' ? 'unavailable' : 'available';
      const hasPendingField = 'pendingStatus' in updatedSlot;
      const nextPendingFromEvent = hasPendingField
        ? resolvePendingSlotState(updatedSlot.pendingStatus)
        : undefined;

      const applyPatch = (list: LayoutGridSpot[]) =>
        list.map((s) => {
          const matches =
            s.code === updatedSlot.slotCode ||
            (targetCompact && normalizeBookingSlotCode(s.code) === targetCompact);
          if (!matches) return s;
          const nextPendingState =
            nextPendingFromEvent !== undefined
              ? nextPendingFromEvent
              : nextLotStatus === 'free'
                ? null
                : s.pendingState;
          return {
            ...s,
            status: statusStr === 'maintenance' ? 'unavailable' : statusStr,
            lotStatus: nextLotStatus,
            lotState: nextLotState,
            pendingState: nextPendingState,
            plateNumber: updatedSlot.currentPlateNumber ?? (statusStr === 'available' ? undefined : s.plateNumber),
          };
        });

      setSpots(applyPatch);
      setPersistedSpots(applyPatch);
    });

    return () => {
      unsub();
    };
  }, [selectedLot?.id]);

  // Selection & dirty tracking
  const selectedSpot = spots.find((s) => s.id === selectedSpotId) || null;
  const persistedSpot = useMemo(
    () => (selectedSpotId ? persistedSpots.find((s) => s.id === selectedSpotId) || null : null),
    [selectedSpotId, persistedSpots]
  );

  const hasUnsavedSingleChanges = useMemo(() => {
    if (!selectedSpot || !persistedSpot) return false;
    return (
      selectedSpot.code !== persistedSpot.code ||
      selectedSpot.zoneCode !== persistedSpot.zoneCode ||
      selectedSpot.type !== persistedSpot.type ||
      selectedSpot.lotState !== persistedSpot.lotState ||
      selectedSpot.pendingState !== persistedSpot.pendingState ||
      selectedSpot.plateNumber !== persistedSpot.plateNumber
    );
  }, [selectedSpot, persistedSpot]);

  const hasUnsavedBatchChanges = useMemo(
    () =>
      batchSelectedSpotIds.length > 0 &&
      (batchVehicleType !== 'keep' || batchLotState !== 'keep'),
    [batchSelectedSpotIds.length, batchVehicleType, batchLotState]
  );

  const floorCounts = useMemo(() => computeSpotCounts(spots), [spots]);

  const revertSingleIfDirty = () => {
    if (hasUnsavedSingleChanges && persistedSpot) {
      setSpots((prev) => prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s)));
    }
  };

  const handleRevertBatchChanges = () => {
    setBatchVehicleType('keep');
    setBatchLotState('keep');
    setFailedSlots([]);
    setSpots(persistedSpots);
  };

  const updateSelection = (next: React.SetStateAction<string[]>) => {
    if (isSavingSpots) return false;
    const ids = typeof next === 'function' ? next(batchSelectedSpotIds) : next;
    if (ids.length === batchSelectedSpotIds.length && ids.every((id) => batchSelectedSpotIds.includes(id))) return true;
    if ((hasUnsavedSingleChanges || hasUnsavedBatchChanges) &&
        !window.confirm('Bỏ thay đổi chưa lưu?')) return false;
    if (hasUnsavedSingleChanges) revertSingleIfDirty();
    if (hasUnsavedBatchChanges) handleRevertBatchChanges();
    setFailedSlots([]);
    setBatchSelectedSpotIds(ids);
    return true;
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || batchSelectedSpotIds.length === 0) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      updateSelection([]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!hasUnsavedSingleChanges && !hasUnsavedBatchChanges) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedSingleChanges, hasUnsavedBatchChanges]);

  const handleSelectAllFloorSpots = () => {
    const q = batchSearchQuery.trim().toLowerCase();
    updateSelection((prev) => [...new Set([...prev, ...spots
      .filter((spot) => spot.code.toLowerCase().includes(q))
      .map((spot) => spot.id)])]);
  };

  const handleUpdateSelectedSpot = (updates: Partial<LayoutGridSpot>) => {
    if (!selectedSpotId) return;
    setSpots((prev) => prev.map((s) => (s.id === selectedSpotId ? { ...s, ...updates } : s)));
  };

  const handleUpdateLotState = (newState: 'available' | 'unavailable') => {
    if (!selectedSpot) return;
    const currentOccupancy = resolveSpotOccupancy(selectedSpot);

    if (newState === 'available') {
      handleUpdateSelectedSpot({
        lotState: 'available',
        pendingState: null,
        status: currentOccupancy === 'occupied' ? 'occupied' : currentOccupancy === 'registered' ? 'reserved' : 'available',
      });
    } else if (currentOccupancy === 'occupied' || currentOccupancy === 'registered') {
      handleUpdateSelectedSpot({ pendingState: newState });
    } else {
      handleUpdateSelectedSpot({
        lotState: newState,
        pendingState: null,
        status: newState,
      });
    }
  };

  const handleSimulateSafetySwitchRelease = () => {
    if (!selectedSpot || !selectedSpot.pendingState) return;
    const targetState = selectedSpot.pendingState;
    handleUpdateSelectedSpot({
      lotStatus: 'free',
      lotState: targetState,
      pendingState: null,
      status: targetState,
      plateNumber: undefined,
    });
  };

  const handleSaveSpotChanges = async () => {
    if (!selectedSpot || !persistedSpot || isSavingSpots) return;
    setIsSavingSpots(true);
    const previousPersisted = persistedSpots;
    const updatedSingleSpots = spots.map((s) => (s.id === selectedSpot.id ? { ...selectedSpot } : s));

    try {
      if (selectedSpot.id && selectedLot?.id) {
        if (selectedSpot.type !== persistedSpot.type) await ParkingLotService.updateSlot(
          selectedLot.id,
          selectedSpot.id,
          {
            slotType: selectedSpot.type === 'ev' ? 'EV' : 'Standard',
            isNearElevator: Boolean(selectedSpot.isNearElevator),
            isPenaltySlot: Boolean(selectedSpot.isPenaltySlot),
            positionX: selectedSpot.positionX,
            positionY: selectedSpot.positionY,
            positionZ: selectedSpot.positionZ,
            rotationY: selectedSpot.rotationY,
          },
          { throwOnError: true }
        );

        const occ = resolveSpotOccupancy(selectedSpot);
        const opState = resolveSpotOperationalState(selectedSpot);
        const statusNum =
          occ === 'occupied' ? 2 : occ === 'registered' ? 1 : opState === 'unavailable' ? 4 : 0;

        const statusChanged =
          selectedSpot.status !== persistedSpot.status ||
          selectedSpot.pendingState !== persistedSpot.pendingState ||
          selectedSpot.plateNumber !== persistedSpot.plateNumber;

        if (statusChanged) {
          // Disarming Safety Switch on an occupied/reserved slot via batch endpoint keeps booking/hold metadata intact.
          if (occ !== 'free' && !selectedSpot.pendingState && persistedSpot.pendingState) {
            await ParkingLotService.updateSelectedSlots(selectedLot.id, {
              slotIds: [selectedSpot.id],
              status: 'Available',
            });
            if (selectedSpot.plateNumber !== persistedSpot.plateNumber) {
              await ParkingSpotService.updateSlotStatus(selectedSpot.id, statusNum, selectedSpot.plateNumber, {
                lotId: selectedLot.id,
              });
            }
          } else {
            await ParkingSpotService.updateSlotStatus(
              selectedSpot.id,
              selectedSpot.pendingState ? 4 : statusNum,
              selectedSpot.plateNumber,
              { lotId: selectedLot.id }
            );
          }
        }
      }

      setPersistedSpots(updatedSingleSpots);
      toast.success(`Đã lưu cập nhật cho ô ${selectedSpot.code} thành công!`);
    } catch (err) {
      setSpots(previousPersisted);
      setPersistedSpots(previousPersisted);
      toast.error(
        toApiErrorInfo(err, 'Không lưu được trạng thái ô đỗ lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.').message
      );
    } finally {
      setIsSavingSpots(false);
    }
  };

  const handleApplyBatchEdit = async () => {
    if (!selectedLot || !hasUnsavedBatchChanges || isSavingSpots) return;
    setIsSavingSpots(true);
    setFailedSlots([]);
    const floorNum = lotKind === 'outdoor' || lotKind === 'diagonal' ? null : activeFloor?.floorNumber ?? activeFloorIndex;
    const reloadFloorSpots = async () => {
      try {
        const realSlots = await ParkingSpotService.getSlots(floorNum, selectedLot.id);
        const fresh = mapBackendSlotsToLayoutSpots({ lotKind, realSlots, canonicalSlotMap, activeFloorIndex, floorNum });
        setSpots(fresh);
        setPersistedSpots(fresh);
      } catch {
        toast.error('Đã lưu nhưng chưa tải lại được sơ đồ.');
      }
    };

    try {
      const result = await ParkingLotService.updateSelectedSlots(selectedLot.id, {
        slotIds: batchSelectedSpotIds,
        slotType: batchVehicleType === 'keep' ? undefined : batchVehicleType === 'ev' ? 'EV' : 'Standard',
        status: batchLotState === 'keep' ? undefined : batchLotState === 'available' ? 'Available' : 'Unavailable',
      });
      setBatchVehicleType('keep');
      setBatchLotState('keep');
      toast.success(result.safetySwitchArmedCount
        ? `Đã lưu ${result.updatedCount} ô. ${result.safetySwitchArmedCount} ô chờ khóa khi trống.`
        : `Đã lưu ${result.updatedCount} ô.`);
      await reloadFloorSpots();
    } catch (err) {
      if (batchSelectedSpotIds.length <= 1) {
        toast.error(toApiErrorInfo(err, 'Không lưu được ô đã chọn. Vui lòng thử lại.').message);
        return;
      }

      // Isolate per-slot failures so succeeded items persist and failed slots remain selected for retry.
      const targetSpots = spots.filter((s) => batchSelectedSpotIds.includes(s.id));
      const failures: Array<{ id: string; code: string; reason: string }> = [];
      let succeededCount = 0;

      for (const spot of targetSpots) {
        try {
          if (batchVehicleType !== 'keep') {
            await ParkingLotService.updateSlot(
              selectedLot.id,
              spot.id,
              {
                slotType: batchVehicleType === 'ev' ? 'EV' : 'Standard',
                isNearElevator: Boolean(spot.isNearElevator),
                isPenaltySlot: Boolean(spot.isPenaltySlot),
                positionX: spot.positionX,
                positionY: spot.positionY,
                positionZ: spot.positionZ,
                rotationY: spot.rotationY,
              },
              { throwOnError: true }
            );
          }

          if (batchLotState !== 'keep') {
            const occ = resolveSpotOccupancy(spot);
            const statusNum =
              batchLotState === 'unavailable'
                ? 4
                : occ === 'occupied'
                ? 2
                : occ === 'registered'
                ? 1
                : 0;
            await ParkingSpotService.updateSlotStatus(spot.id, statusNum, spot.plateNumber, {
              lotId: selectedLot.id,
            });
          }

          succeededCount++;
        } catch (slotErr) {
          failures.push({
            id: spot.id,
            code: spot.code,
            reason: toApiErrorInfo(slotErr, 'Không lưu được ô này.').message,
          });
        }
      }

      if (failures.length === 0) {
        setBatchVehicleType('keep');
        setBatchLotState('keep');
        toast.success(`Đã lưu ${succeededCount} ô.`);
      } else {
        setFailedSlots(failures);
        setBatchSelectedSpotIds(failures.map((f) => f.id));
        if (succeededCount > 0) {
          toast.warning(`Đã lưu ${succeededCount} ô. ${failures.length} ô lỗi được giữ lại để thử lại.`);
        } else {
          toast.error(toApiErrorInfo(err, 'Không lưu được các ô đã chọn. Vui lòng thử lại.').message);
        }
      }

      if (succeededCount > 0) {
        await reloadFloorSpots();
      }
    } finally {
      setIsSavingSpots(false);
    }
  };

  const handleChangeLotStatus = async (newStatus: OperationalLotStatus) => {
    if (!selectedLot) return;
    const previousStatus = selectedLot.status;

    setLots((prev) =>
      prev.map((l) => (l.id === selectedLot.id ? { ...l, status: newStatus, lastUpdated: 'Vừa xong' } : l))
    );

    const statusText = newStatus === 'active' ? 'Mở cửa' : newStatus === 'closed' ? 'Đóng cửa' : 'Bảo trì';
    const backendStatus = newStatus === 'active' ? 'Open' : newStatus === 'closed' ? 'Closed' : 'Maintenance';
    try {
      const updated = await ParkingLotService.changeLotStatus(selectedLot.id, backendStatus, undefined, {
        throwOnError: true,
      });
      if (!updated) {
        setLots((prev) => prev.map((l) => (l.id === selectedLot.id ? { ...l, status: previousStatus } : l)));
        toast.error('Không đổi được trạng thái. Vui lòng thử lại.');
        return;
      }

      toast.success(`Đã cập nhật trạng thái bãi đỗ thành "${statusText}".`);
    } catch (err) {
      setLots((prev) => prev.map((l) => (l.id === selectedLot.id ? { ...l, status: previousStatus } : l)));
      toast.error(toApiErrorInfo(err, 'Không đổi được trạng thái. Vui lòng thử lại.').message);
    }
  };

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const isDeactivated = selectedLot?.status === 'inactive';

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="lots" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<Building2 size={20} />}
          title={selectedLot ? selectedLot.name : 'Bãi đỗ'}
          subtitle={
            selectedLot?.address ? (
              <span className="inline-flex items-center gap-1.5 truncate">
                <MapPin size={13} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span className="truncate">{selectedLot.address}</span>
              </span>
            ) : (
              'Quản lý trạng thái hoạt động, sơ đồ ô đỗ 2D/3D và thông tin bãi xe.'
            )
          }
          actions={
            selectedLot && (
              <>
                <LotStatusControl status={selectedLot.status} onChange={handleChangeLotStatus} />
                <Link
                  to={`/manager/lots/${selectedLot.id}?tab=structure`}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <Layers size={14} className="text-[var(--primary)]" aria-hidden="true" />
                  <span>Cấu trúc bãi</span>
                </Link>
                <Link
                  to={`/manager/pricing?lotId=${selectedLot.id}`}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <Tag size={14} className="text-[var(--primary)]" aria-hidden="true" />
                  <span>Bảng giá</span>
                </Link>
              </>
            )
          }
        />

        {lotsError && <Notice type="error" text={lotsError} />}

        {lotsLoading ? (
          <Spinner text="Đang tải thông tin bãi đỗ..." />
        ) : !selectedLot ? (
          <ManagerEmptyLotState />
        ) : (
          <>
            {isDeactivated && (
              <Notice
                type="error"
                text="Admin đã ngừng hoạt động bãi này. Liên hệ Admin để mở lại."
              />
            )}


            {/* Lot Overview Strip */}
            <LotOverviewStrip
              lot={selectedLot}
              hourlyPrice={hourlyPrice}
              operatingHoursLabel={operatingHoursLabel}
            />

            {/* Map & Spot Inspector Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Floor Toolbar + 2D/3D Map Canvas */}
              <div className="lg:col-span-8 min-w-0">
                <Card className="p-4 sm:p-5 flex flex-col gap-3.5 slot-status-palette">
                  {/* Floor Switcher & 2D/3D Mode Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-muted)] hidden sm:inline">
                        Tầng:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {floors.map((fl, idx) => (
                          <button
                            key={fl.id}
                            type="button"
                            onClick={() => {
                              if (idx !== activeFloorIndex && updateSelection([])) setActiveFloorIndex(idx);
                                                }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                              activeFloorIndex === idx
                                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                            }`}
                          >
                            {fl.name}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs text-[var(--text-muted)] tabular-nums ml-1">
                        {spots.length} vị trí
                      </span>
                    </div>

                    <div className="flex items-center p-0.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                      <button
                        type="button"
                        onClick={() => setCanvasViewMode('2d')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          canvasViewMode === '2d'
                            ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        <LayoutGrid size={13} aria-hidden="true" />
                        <span>2D</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCanvasViewMode('3d')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          canvasViewMode === '3d'
                            ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        <Cuboid size={13} aria-hidden="true" />
                        <span>3D</span>
                      </button>
                    </div>
                  </div>

                  {/* Floor Status Legend & Tip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-avail)]" />
                        Trống ({floorCounts.available})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-occ)]" />
                        Đang đỗ ({floorCounts.occupied})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-res)]" />
                        Đặt trước ({floorCounts.reserved})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full slot-unavailable-swatch" />
                        Vô hiệu ({floorCounts.unavailable})
                      </span>
                    </div>

                    <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Info size={12} aria-hidden="true" />
                      Ctrl/Cmd + bấm để thêm hoặc bỏ ô · Shift + kéo để khoanh vùng
                    </span>
                  </div>

                  {/* 2D / 3D Canvas */}
                  <div className="w-full h-[540px] lg:h-[600px] rounded-2xl border border-[var(--border-main)] bg-[var(--scene-bg)] overflow-hidden">
                    <LotMapViewer
                      viewMode={canvasViewMode}
                      lotId={canonicalLotCode || selectedLot.id}
                      lotCode={selectedLot.code}
                      lotName={selectedLot.name}
                      floorNumber={lotKind === 'outdoor' || lotKind === 'diagonal' ? 0 : lotKind === 'underground' ? activeFloorIndex : activeFloor?.floorNumber ?? activeFloorIndex}
                      floorName={activeFloor?.name}
                      selectedSlotId={null}
                      theme={theme}
                      showSlotStatusColors
                      spots={spots}
                      batchSelectedSpotIds={batchSelectedSpotIds}
                      isEditable={!isDeactivated}
                      className="w-full h-full"
                      on3DError={() => {
                        setCanvasViewMode('2d');
                        toast.error('Không mở được bản đồ 3D. Đã chuyển sang 2D.');
                      }}
                      onSelectionClear={() => updateSelection([])}
                      onBoxSelect={(codes) => {
                        const ids = spots.filter((spot) => codes.has(normalizeBookingSlotCode(spot.code))).map((spot) => spot.id);
                        updateSelection((prev) => [...new Set([...prev, ...ids])]);
                      }}
                      onSlotSelect={(spot, _kind, additive) => {
                        if (!spot) {
                          if (!addToSelection && !additive) updateSelection([]);
                          return;
                        }
                        const compactTarget = normalizeBookingSlotCode(spot.code || spot.id);
                        const found = spots.find(
                          (s) =>
                            s.id === spot.id ||
                            s.code === spot.id ||
                            s.code === spot.code ||
                            (compactTarget && normalizeBookingSlotCode(s.code) === compactTarget)
                        );
                        if (!found) return;
                        updateSelection((prev) => addToSelection || additive
                          ? prev.includes(found.id) ? prev.filter((id) => id !== found.id) : [...prev, found.id]
                          : [found.id]);
                      }}
                    />
                  </div>
                </Card>
              </div>

              {/* Right: Spot Inspector */}
              <div className="lg:col-span-4 min-w-0">
                <SpotInspectorPanel
                  showGroupTools={addToSelection || failedSlots.length > 0 || batchSelectedSpotIds.length !== 1}
                  addToSelection={addToSelection}
                  onToggleAdd={() => {
                    if (addToSelection && hasUnsavedBatchChanges && batchSelectedSpotIds.length === 1) {
                      if (!window.confirm('Bỏ thay đổi chưa lưu?')) return;
                      handleRevertBatchChanges();
                    }
                    setAddToSelection((prev) => !prev);
                  }}
                  spots={spots}
                  selectedSpot={selectedSpot}
                  activeFloorName={activeFloor?.name || 'Tầng G (Trệt)'}
                  readOnly={isDeactivated || isSavingSpots}
                  hasUnsavedSingleChanges={hasUnsavedSingleChanges}
                  onUpdateSelectedSpot={handleUpdateSelectedSpot}
                  onUpdateLotState={handleUpdateLotState}
                  onSimulateSafetySwitchRelease={handleSimulateSafetySwitchRelease}
                  onRevertSingleSpot={revertSingleIfDirty}
                  onSaveSingleSpot={handleSaveSpotChanges}
                  batchSelectedSpotIds={batchSelectedSpotIds}
                  onChangeBatchSelectedIds={updateSelection}
                  batchSearchQuery={batchSearchQuery}
                  onChangeBatchSearchQuery={setBatchSearchQuery}
                  batchVehicleType={batchVehicleType}
                  onChangeBatchVehicleType={setBatchVehicleType}
                  batchLotState={batchLotState}
                  onChangeBatchLotState={setBatchLotState}
                  hasUnsavedBatchChanges={hasUnsavedBatchChanges}
                  failedSlots={failedSlots}
                  onSelectAllFloorSpots={handleSelectAllFloorSpots}
                  onRevertBatchChanges={handleRevertBatchChanges}
                  onApplyBatchEdit={handleApplyBatchEdit}
                />
              </div>
            </div>

            {/* Full-Width Lot Information Editor */}
            <LotInfoPanel
              key={selectedLot.id}
              lotId={selectedLot.id}
              onSaved={(updated) => {
                setOperatingHoursLabel(formatOperatingHours(updated));
                setLots((prev) =>
                  prev.map((l) =>
                    l.id === selectedLot.id
                      ? { ...l, name: updated.name, address: updated.address, lastUpdated: 'Vừa xong' }
                      : l
                  )
                );
              }}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default ManagerLotPage;
