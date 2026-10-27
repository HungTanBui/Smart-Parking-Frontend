import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Grid3X3,
  Save,
  Car,
  Zap,
  CheckCircle2,
  Radio,
  Eye,
  Info,
  Edit3,
  DollarSign,
  Building2,
  X,
  ArrowLeft,
  LayoutGrid,
  Sliders,
  ChevronDown,
  Check,
  Wrench,
  EyeOff,
  ShieldAlert,
  Clock,
  Search,
  Layers,
  Cuboid,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  LayoutGridSpot,
  AdminParkingLot,
  DEFAULT_ADMIN_LOT as DEFAULT_EMPTY_LOT,
} from '@/domain/entities';
import Architectural2DMap from '@/components/admin/Architectural2DMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
// @ts-ignore
import { generateBuildingSlots } from '@/three-engine/building/data/buildingConfig.js';
// @ts-ignore
import { generateOutdoorSlots } from '@/three-engine/outdoor/data/outdoorLotConfig.js';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';


interface VehicleTypeOption {
  value: LayoutGridSpot['type'];
  label: string;
  sublabel: string;
  icon: string;
}

const VEHICLE_TYPE_OPTIONS: VehicleTypeOption[] = [
  {
    value: 'car',
    label: 'Ô tô Tiêu chuẩn',
    sublabel: 'Standard',
    icon: '🚗',
  },
  {
    value: 'ev',
    label: 'Xe điện có trạm sạc',
    sublabel: 'EV Charging',
    icon: '⚡',
  },
  {
    value: 'handicap',
    label: 'Người khuyết tật',
    sublabel: 'Handicap',
    icon: '♿',
  },
  {
    value: 'motorbike',
    label: 'Xe máy',
    sublabel: 'Motorbike',
    icon: '🛵',
  },
];

export interface LotLayoutEditorPageProps {
  initialMode?: 'edit' | 'design';
}

export const LotLayoutEditorPage: React.FC<LotLayoutEditorPageProps> = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const lotIdParam = searchParams.get('lotId');

  // Lots state: loads from API, empty by default
  const [lots, setLots] = useState<AdminParkingLot[]>([]);
  const selectedLot = (lotIdParam && lots.find((l) => l.id === lotIdParam)) || lots[0] || DEFAULT_EMPTY_LOT;

  // Active Floor & Floors Configuration for Edit Mode
  const [activeFloorIndex, setActiveFloorIndex] = useState(0);
  const floors =
    selectedLot.floors && selectedLot.floors.length > 0
      ? selectedLot.floors
      : selectedLot.floorsCount > 0
        ? Array.from({ length: selectedLot.floorsCount }, (_, idx) => ({
          id: `fl-${selectedLot.id || 'default'}-${idx}`,
          floorNumber: idx,
          name: idx === 0 ? 'Tầng G (Trệt)' : `Tầng ${idx}`,
          totalSlots: 0,
          availableSlots: 0,
          occupiedSlots: 0,
        }))
        : [
          {
            id: 'fl-default-0',
            floorNumber: 0,
            name: 'Tầng G (Trệt)',
            totalSlots: 0,
            availableSlots: 0,
            occupiedSlots: 0,
          },
        ];
  const activeFloor = floors[activeFloorIndex] || floors[0];

  // Editor spots state
  const [spots, setSpots] = useState<LayoutGridSpot[]>([]);
  const [persistedSpots, setPersistedSpots] = useState<LayoutGridSpot[]>([]);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);

  // Edit Lot Info & Pricing integrated state
  const [editLotNotification, setEditLotNotification] = useState<string | null>(null);
  const [editLotForm, setEditLotForm] = useState({
    name: selectedLot.name,
    code: selectedLot.code,
    address: selectedLot.address,
    district: selectedLot.district,
    hourlyCar: selectedLot.pricing?.hourlyCar || 0,
    overnightCar: selectedLot.pricing?.overnightCar || 0,
    hourlyMotorbike: selectedLot.pricing?.hourlyMotorbike || 0,
    peakMultiplier: selectedLot.pricing?.peakMultiplier || 1.0,
  });

  // Inspector Mode: 'single' | 'batch'
  const [inspectorTab, setInspectorTab] = useState<'single' | 'batch'>('single');
  // Canvas View Mode: '2d' | '3d'
  const [canvasViewMode, setCanvasViewMode] = useState<'2d' | '3d'>('2d');
  // Batch edit selection pool & search
  const [batchSelectedSpotIds, setBatchSelectedSpotIds] = useState<string[]>([]);
  const [batchSearchQuery, setBatchSearchQuery] = useState('');
  const [batchVehicleType, setBatchVehicleType] = useState<LayoutGridSpot['type'] | 'keep'>('keep');
  const [batchLotState, setBatchLotState] = useState<'available' | 'maintenance' | 'unavailable' | 'keep'>('keep');

  // Inline notifications near save buttons (shown ONLY when saving completes)
  const [singleSaveSuccessNotification, setSingleSaveSuccessNotification] = useState<string | null>(null);
  const [batchSaveSuccessNotification, setBatchSaveSuccessNotification] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSingleSaveSuccessNotification(msg);
    setTimeout(() => setSingleSaveSuccessNotification(null), 3200);
  };

  // 2D Canvas Zoom & Pan interaction state
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(3.0, +(prev + 0.25).toFixed(2)));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => {
      const next = Math.max(1.0, +(prev - 0.25).toFixed(2));
      if (next === 1.0) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoomLevel(1.0);
    setPanOffset({ x: 0, y: 0 });
  };

  // Reset zoom whenever floor, lot, or view mode changes
  useEffect(() => {
    handleResetZoom();
  }, [activeFloorIndex, selectedLot?.id, canvasViewMode]);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || zoomLevel > 1.0) {
      e.preventDefault();
      if (e.deltaY < 0) {
        handleZoomIn();
      } else {
        handleZoomOut();
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel > 1.0) {
      isDraggingRef.current = true;
      hasDraggedRef.current = false;
      dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current && zoomLevel > 1.0) {
      const dist = Math.hypot(e.clientX - dragStartRef.current.x - panOffset.x, e.clientY - dragStartRef.current.y - panOffset.y);
      if (dist > 4) {
        hasDraggedRef.current = true;
      }
      setPanOffset({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  // Lot switcher custom dropdown state
  const [isLotDropdownOpen, setIsLotDropdownOpen] = useState(false);
  const lotDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (lotDropdownRef.current && !lotDropdownRef.current.contains(e.target as Node)) {
        setIsLotDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Xác định bãi ngoài trời dựa vào lotId, code, tên bãi hoặc tên tầng
  const isOutdoor = useMemo(() => {
    const id = (selectedLot?.id || '').toLowerCase();
    const code = (selectedLot?.code || '').toLowerCase();
    const name = (selectedLot?.name || '').toLowerCase();
    const floorName = (activeFloor?.name || '').toLowerCase();
    return (
      id === 'lot-outdoor' ||
      id === 'lot-b' ||
      id === 'parking-facility-outdoor-aerial-200' ||
      id.includes('outdoor') ||
      code.includes('outdoor') ||
      name.includes('ngoài trời') ||
      name.includes('outdoor') ||
      floorName.includes('ngoài trời') ||
      floorName.includes('outdoor')
    );
  }, [selectedLot?.id, selectedLot?.code, selectedLot?.name, activeFloor?.name]);

  // 0. Bảng tra cứu ô đỗ chuẩn từ mô hình 3D Digital Twin để đồng bộ vị trí kiến trúc
  const canonicalSlotMap = useMemo(() => {
    try {
      if (isOutdoor) {
        const rawSlots = generateOutdoorSlots();
        const map = new Map<string, any>();
        rawSlots.forEach((slot: any) => {
          let x = slot.position.x;
          let z = slot.position.z;

          // Thu hẹp khoảng cách trục Z (Dọc)
          if (slot.zoneCode === 'L') {
            z = -35.8;
          } else if (z < 0) {
            z = z + 5.6;
          } else {
            z = z - 5.6;
          }

          // Phân bố trục X (Ngang) cân đối tuyệt đối
          if (slot.zoneCode === 'L') {
            // Giữ nguyên tọa độ X
          } else if (['K', 'EV'].includes(slot.zoneCode)) {
            x = -43.85;
          } else if (['F', 'E'].includes(slot.zoneCode)) {
            x = 43.85;
          } else if (['J', 'A'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? -30.79 : -25.19;
          } else if (['I', 'B'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? -12.13 : -6.53;
          } else if (['H', 'C'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? 6.53 : 12.13;
          } else if (['G', 'D'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? 25.19 : 30.79;
          }

          const calibrated = {
            ...slot,
            position: { ...slot.position, x, z },
            width: slot.zoneCode === 'L' ? 2.35 : 4.75,
            length: slot.zoneCode === 'L' ? 4.75 : 2.35,
            rotationY: 0,
          };
          map.set(slot.id, calibrated);
          map.set(slot.code, calibrated);
          map.set(`${slot.zoneCode}${slot.col}`, calibrated);
          map.set(`${slot.zoneCode}${String(slot.col).padStart(2, '0')}`, calibrated);
        });
        return map;
      }

      const slots = generateBuildingSlots();
      const map = new Map<string, any>();
      slots.forEach((s: any) => {
        map.set(s.id, s);
      });
      return map;
    } catch {
      return new Map<string, any>();
    }
  }, [isOutdoor]);

  // 1. Tải danh sách bãi đỗ xe thực tế từ Backend API (Không trộn mock data)
  useEffect(() => {
    let isMounted = true;
    ParkingLotService.getParkingLots({ includeInactive: true })
      .then((res) => {
        if (!isMounted || !res.items || res.items.length === 0) return;
        const backendLots: AdminParkingLot[] = res.items.map((item) => {
          const rawStatus = String(item.status || 'Open').toLowerCase();
          const normalizedStatus: 'active' | 'closed' | 'maintenance' =
            rawStatus === 'closed'
              ? 'closed'
              : rawStatus === 'maintenance'
                ? 'maintenance'
                : 'active';

          const total = item.totalCapacity ?? item.slots?.total ?? 0;
          const occupied = item.slots?.occupied ?? 0;
          const available = item.slots?.available ?? Math.max(0, total - occupied);
          const reserved = item.slots?.reserved ?? 0;
          const maintenance = item.slots?.maintenance ?? 0;

          return {
            id: item.id,
            code: item.code,
            name: item.name,
            address: item.address,
            district: item.address?.includes('Thủ Đức')
              ? 'TP. Thủ Đức'
              : item.address?.includes('Bình Thạnh')
                ? 'Bình Thạnh'
                : item.address
                  ? 'Quận 1'
                  : '',
            city: item.address ? 'TP. Hồ Chí Minh' : '',
            lat: Number(item.latitude) || 0,
            lng: Number(item.longitude) || 0,
            status: normalizedStatus,
            totalCapacity: total,
            occupiedSlots: occupied,
            availableSlots: available,
            reservedSlots: reserved,
            maintenanceSlots: maintenance,
            floorsCount: item.totalFloors ?? 0,
            floors: [],
            vehicleBreakdown: {
              car: { total: 0, occupied: 0 },
              motorbike: { total: 0, occupied: 0 },
              evCharging: { total: 0, occupied: 0 },
              handicap: { total: 0, occupied: 0 },
            },
            pricing: {
              hourlyCar: 0,
              hourlyMotorbike: 0,
              overnightCar: 0,
              overnightMotorbike: 0,
              peakMultiplier: 1.0,
              gracePeriodMinutes: 0,
            },
            gatesCount: 0,
            camerasCount: 0,
            todayRevenue: 0,
            todayCheckins: 0,
            lastUpdated: item.updatedAt ? new Date(item.updatedAt).toLocaleTimeString('vi-VN') : '',
          };
        });
        setLots(backendLots);
      })
      .catch((err) => {
        console.warn('[LotLayoutEditorPage] Could not load lots from backend:', err);
        if (isMounted) setLots([]);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Tải thông tin giá & tầng thực tế khi selectedLot thay đổi
  useEffect(() => {
    let isMounted = true;
    if (!selectedLot?.id) return;

    ParkingLotService.getCurrentPricing(selectedLot.id)
      .then((pricing) => {
        if (!isMounted || !pricing) return;
        setEditLotForm((prev) => ({
          ...prev,
          hourlyCar: pricing.hourlyPrice,
          overnightCar: pricing.overnightFee,
          peakMultiplier: pricing.maxDynamicMultiplier,
        }));
      })
      .catch(() => { });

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
      .catch(() => { });

    return () => {
      isMounted = false;
    };
  }, [selectedLot?.id]);

  // Sync editLotForm when selectedLot changes
  useEffect(() => {
    setEditLotForm({
      name: selectedLot.name || '',
      code: selectedLot.code || '',
      address: selectedLot.address || '',
      district: selectedLot.district || '',
      hourlyCar: selectedLot.pricing?.hourlyCar || 0,
      overnightCar: selectedLot.pricing?.overnightCar || 0,
      hourlyMotorbike: selectedLot.pricing?.hourlyMotorbike || 0,
      peakMultiplier: selectedLot.pricing?.peakMultiplier || 1.0,
    });
  }, [selectedLot]);

  // 3. Tải danh sách ô đỗ thực tế từ Backend API (Không dùng demo spots fallback)
  useEffect(() => {
    let isMounted = true;
    if (!selectedLot.id) {
      setSpots([]);
      setSelectedSpotId(null);
      return;
    }
    const floorNum = isOutdoor ? null : (activeFloor?.floorNumber ?? activeFloorIndex);

    ParkingSpotService.getSlots(floorNum, selectedLot.id)
      .then((realSlots) => {
        if (!isMounted) return;

        if (isOutdoor) {
          const rawSlots = generateOutdoorSlots();
          const realSlotMap = new Map<string, any>();
          if (realSlots && realSlots.length > 0) {
            realSlots.forEach((rs, idx) => {
              if (rs.slotCode) {
                realSlotMap.set(rs.slotCode, rs);
                realSlotMap.set(rs.slotCode.replace('-', ''), rs);
              }
              if (rs.id) realSlotMap.set(rs.id, rs);
              realSlotMap.set(`idx-${idx}`, rs);
            });
          }

          const mappedSpots: LayoutGridSpot[] = rawSlots.map((slot: any, index: number) => {
            const canonicalSlot = canonicalSlotMap.get(slot.id) || slot;
            const rs =
              realSlotMap.get(slot.id) ||
              realSlotMap.get(slot.code) ||
              realSlotMap.get(`${slot.zoneCode}${slot.col}`) ||
              realSlotMap.get(`${slot.zoneCode}${String(slot.col).padStart(2, '0')}`) ||
              realSlotMap.get(`idx-${index}`);

            const posX = canonicalSlot.position.x;
            const posY = 0.02;
            const posZ = canonicalSlot.position.z;
            const rotY = 0;

            const isEVZone = slot.zoneCode === 'EV';
            const typeStr: LayoutGridSpot['type'] =
              rs?.slotType === 3 || isEVZone
                ? 'ev'
                : rs?.slotType === 2 || slot.isHandicap
                  ? 'handicap'
                  : rs?.slotType === 4 || rs?.slotType === 5
                    ? 'motorbike'
                    : 'car';

            const statusStr: LayoutGridSpot['status'] =
              rs?.status === 2 || (!rs && slot.status === 'occupied')
                ? 'occupied'
                : rs?.status === 1 || (!rs && slot.status === 'reserved')
                  ? 'reserved'
                  : rs?.status === 3 || (!rs && slot.status === 'maintenance')
                    ? 'maintenance'
                    : rs?.status === 4 || (!rs && slot.status === 'unavailable')
                      ? 'unavailable'
                      : 'available';

            const spotLotStatus: LayoutGridSpot['lotStatus'] =
              statusStr === 'occupied'
                ? 'occupied'
                : statusStr === 'reserved'
                  ? 'registered'
                  : 'free';

            const spotLotState: LayoutGridSpot['lotState'] =
              statusStr === 'maintenance'
                ? 'maintenance'
                : statusStr === 'unavailable'
                  ? 'unavailable'
                  : 'available';

            const pendingState: LayoutGridSpot['pendingState'] =
              rs?.pendingStatus === 3
                ? 'maintenance'
                : rs?.pendingStatus === 4
                  ? 'unavailable'
                  : null;

            return {
              id: rs?.id || slot.id,
              code: slot.id,
              row: slot.row || 1,
              col: slot.col,
              type: typeStr,
              status: statusStr,
              lotStatus: spotLotStatus,
              lotState: spotLotState,
              pendingState,
              slotNumber: slot.col,
              zoneCode: slot.zoneCode,
              zoneName: slot.zoneName,
              position: {
                x: posX,
                y: posY,
                z: posZ,
              },
              positionX: posX,
              positionY: posY,
              positionZ: posZ,
              rotationY: rotY,
              width: canonicalSlot.width || (slot.zoneCode === 'L' ? 2.35 : 4.75),
              height: canonicalSlot.length || (slot.zoneCode === 'L' ? 4.75 : 2.35),
              plateNumber: rs?.currentPlateNumber || slot.vehicle?.plate || undefined,
              isNearElevator: false,
              isVIP: slot.isVIP || false,
              isHandicap: slot.isHandicap || false,
              sensorId: rs?.sensorId || `SNS-${slot.id}`,
              cameraId: rs?.cameraId || undefined,
              orientation: slot.zoneCode === 'L' ? 'vertical' : 'horizontal',
            };
          });

          setSpots(mappedSpots);
          setPersistedSpots(mappedSpots);
          if (mappedSpots.length > 0) {
            setSelectedSpotId((prev) => (prev && mappedSpots.some((s) => s.id === prev) ? prev : mappedSpots[0].id));
          } else {
            setSelectedSpotId(null);
          }
          return;
        }

        if (realSlots && realSlots.length > 0) {
          const mappedSpots: LayoutGridSpot[] = realSlots.map((slot, index) => {
            const canonicalSlot = canonicalSlotMap.get(slot.slotCode) || canonicalSlotMap.get(slot.id);

            const posX = canonicalSlot?.position?.x ?? slot.positionX ?? 0;

            const posY = canonicalSlot?.worldY ??
              ((typeof slot.positionY === 'number' && slot.positionY !== 0)
                ? slot.positionY
                : activeFloorIndex * 3.8);

            const posZ = canonicalSlot?.position?.z ?? slot.positionZ ?? 0;

            const rotY = canonicalSlot?.rotationY ??
              ((typeof slot.rotationY === 'number' && slot.rotationY !== 0)
                ? slot.rotationY
                : 0);

            const typeStr: LayoutGridSpot['type'] =
              slot.slotType === 3
                ? 'ev'
                : slot.slotType === 2
                  ? 'handicap'
                  : slot.slotType === 4 || slot.slotType === 5
                    ? 'motorbike'
                    : 'car';
            const statusStr: LayoutGridSpot['status'] =
              slot.status === 2
                ? 'occupied'
                : slot.status === 1
                  ? 'reserved'
                  : slot.status === 3
                    ? 'maintenance'
                    : slot.status === 4
                      ? 'unavailable'
                      : 'available';

            const spotLotStatus: LayoutGridSpot['lotStatus'] =
              statusStr === 'occupied'
                ? 'occupied'
                : statusStr === 'reserved'
                  ? 'registered'
                  : 'free';

            const spotLotState: LayoutGridSpot['lotState'] =
              statusStr === 'maintenance'
                ? 'maintenance'
                : statusStr === 'unavailable'
                  ? 'unavailable'
                  : 'available';

            const pendingState: LayoutGridSpot['pendingState'] =
              slot.pendingStatus === 3
                ? 'maintenance'
                : slot.pendingStatus === 4
                  ? 'unavailable'
                  : null;

            return {
              id: slot.id,
              code: slot.slotCode,
              row: slot.row ?? canonicalSlot?.row ?? (Math.floor(index / 20) * 2 + 1),
              col: slot.col ?? canonicalSlot?.col ?? ((index % 20) + 1),
              type: typeStr,
              status: statusStr,
              lotStatus: spotLotStatus,
              lotState: spotLotState,
              pendingState,
              slotNumber: slot.slotNumber || canonicalSlot?.col || index + 1,
              zoneCode: slot.zoneCode || canonicalSlot?.rowCode || slot.slotCode.split('-')[1]?.charAt(0) || 'A',
              zoneName: slot.zoneName || canonicalSlot?.rowName,
              physicalRow: slot.physicalRow || canonicalSlot?.physicalRow || undefined,
              position: {
                x: posX,
                y: posY,
                z: posZ,
              },
              positionX: posX,
              positionY: posY,
              positionZ: posZ,
              rotationY: rotY,
              width: slot.width || canonicalSlot?.width || 2.5,
              height: slot.height || canonicalSlot?.length || 5.0,
              plateNumber: slot.currentPlateNumber || undefined,
              isNearElevator: slot.isNearElevator ?? canonicalSlot?.isNearElevator ?? false,
              isVIP: slot.isVip ?? canonicalSlot?.isVIP ?? false,
              isHandicap: slot.isHandicap ?? canonicalSlot?.isHandicap ?? false,
              sensorId: slot.sensorId || `SNS-${slot.slotCode}`,
              cameraId: slot.cameraId || undefined,
              orientation: (slot.orientation as 'horizontal' | 'vertical') || ((canonicalSlot?.physicalRow === 'W' || canonicalSlot?.physicalRow === 'E') ? 'horizontal' : 'vertical'),
            };
          });
          setSpots(mappedSpots);
          setPersistedSpots(mappedSpots);
          if (mappedSpots.length > 0) {
            setSelectedSpotId((prev) => (prev && mappedSpots.some((s) => s.id === prev) ? prev : mappedSpots[0].id));
          } else {
            setSelectedSpotId(null);
          }
        } else {
          setSpots([]);
          setPersistedSpots([]);
          setSelectedSpotId(null);
        }
      })
      .catch((err) => {
        console.warn('[LotLayoutEditorPage] Could not load slots from backend:', err);
        if (isMounted) {
          setSpots([]);
          setPersistedSpots([]);
          setSelectedSpotId(null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [activeFloorIndex, selectedLot.id, activeFloor?.floorNumber, isOutdoor, canonicalSlotMap]);

  // Switch Lot Handler (Add back the change lot to view option)
  const handleLotChange = (newLotId: string) => {
    const newLot = lots.find((l) => l.id === newLotId);
    if (!newLot) return;
    setSpots(persistedSpots);
    setBatchVehicleType('keep');
    setBatchLotState('keep');
    setSelectedSpotId(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('lotId', newLotId);
      return next;
    });
    setActiveFloorIndex(0);
    showToast(`Đã chuyển sang bãi xe: ${newLot.name}`);
  };

  // Spot selection
  const selectedSpot = spots.find((s) => s.id === selectedSpotId) || null;
  const persistedSpot = useMemo(() => {
    if (!selectedSpotId) return null;
    return persistedSpots.find((s) => s.id === selectedSpotId) || null;
  }, [selectedSpotId, persistedSpots]);

  // Kiểm tra có thay đổi chưa lưu trên ô đỗ đang chọn (Single Edit)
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

  // Kiểm tra có cấu hình hàng loạt chưa lưu (Batch Edit)
  const hasUnsavedBatchChanges = useMemo(() => {
    return (
      batchSelectedSpotIds.length > 0 &&
      (batchVehicleType !== 'keep' || batchLotState !== 'keep')
    );
  }, [batchSelectedSpotIds.length, batchVehicleType, batchLotState]);

  // Hoàn tác thay đổi của ô đỗ về trạng thái ban đầu trước khi sửa
  const handleRevertSingleSpot = () => {
    if (!persistedSpot) return;
    setSpots((prev) =>
      prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
    );
  };

  // Hủy các tùy chọn cấu hình hàng loạt chưa lưu
  const handleRevertBatchChanges = () => {
    setBatchVehicleType('keep');
    setBatchLotState('keep');
    setSpots(persistedSpots);
  };

  // Floor stats (calculated based on both operational lotState and occupancy lotStatus)
  const totalSpots = spots.length;
  const availableCount = spots.filter((s) => {
    const lotStatus = s.lotStatus || (s.status === 'occupied' ? 'occupied' : s.status === 'reserved' ? 'registered' : 'free');
    const lotState = s.lotState || (s.status === 'maintenance' ? 'maintenance' : s.status === 'unavailable' ? 'unavailable' : 'available');
    return lotState === 'available' && lotStatus === 'free';
  }).length;
  const occupiedCount = spots.filter((s) => (s.lotStatus || (s.status === 'occupied' ? 'occupied' : '')) === 'occupied').length;
  const reservedCount = spots.filter((s) => (s.lotStatus || (s.status === 'reserved' ? 'registered' : '')) === 'registered').length;
  const maintenanceCount = spots.filter((s) => {
    const lotStatus = s.lotStatus || (s.status === 'occupied' ? 'occupied' : s.status === 'reserved' ? 'registered' : 'free');
    const lotState = s.lotState || (s.status === 'maintenance' ? 'maintenance' : s.status === 'unavailable' ? 'unavailable' : 'available');
    return (lotState === 'maintenance' && lotStatus === 'free') || s.pendingState === 'maintenance';
  }).length;
  const unavailableCount = spots.filter((s) => {
    const lotStatus = s.lotStatus || (s.status === 'occupied' ? 'occupied' : s.status === 'reserved' ? 'registered' : 'free');
    const lotState = s.lotState || (s.status === 'maintenance' ? 'maintenance' : s.status === 'unavailable' ? 'unavailable' : 'available');
    return (lotState === 'unavailable' && lotStatus === 'free') || s.pendingState === 'unavailable';
  }).length;

  // Handle Spot Click (Chọn vị trí trong Single Inspector hoặc thêm/bớt trong Chỉnh Sửa Hàng Loạt pool)
  // Nếu có thay đổi chưa lưu mà nhấp sang ô khác hoặc khoảng trống -> Tự động khôi phục về ban đầu
  const handleSpotClick = (spot: LayoutGridSpot | null) => {
    if (!spot) {
      if (inspectorTab === 'single') {
        if (hasUnsavedSingleChanges && persistedSpot) {
          setSpots((prev) =>
            prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
          );
        }
        setSelectedSpotId(null);
      }
      return;
    }

    if (inspectorTab === 'batch') {
      setBatchSelectedSpotIds((prev) =>
        prev.includes(spot.id) ? prev.filter((id) => id !== spot.id) : [...prev, spot.id]
      );
    } else {
      if (selectedSpotId && selectedSpotId !== spot.id && hasUnsavedSingleChanges && persistedSpot) {
        setSpots((prev) =>
          prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
        );
      }
      setSelectedSpotId(spot.id);
    }
  };

  // Filter spots matching the search query by slot code
  const normalizedSearchQuery = batchSearchQuery.trim().toLowerCase();
  const matchedSpots = normalizedSearchQuery
    ? spots.filter((s) => s.code.toLowerCase().includes(normalizedSearchQuery))
    : spots;

  // Chọn tất cả các ô theo kết quả tìm kiếm hoặc toàn bộ tầng hiện tại (mặc định)
  const handleSelectAllFloorSpots = () => {
    setInspectorTab('batch');
    if (normalizedSearchQuery) {
      setBatchSelectedSpotIds((prev) => {
        const nextSet = new Set(prev);
        matchedSpots.forEach((s) => nextSet.add(s.id));
        return Array.from(nextSet);
      });
    } else {
      setBatchSelectedSpotIds(spots.map((s) => s.id));
    }
  };

  // Áp dụng cấu hình hàng loạt (Batch Edit Apply)
  const handleApplyBatchEdit = async () => {
    if (batchSelectedSpotIds.length === 0) return;

    let safetySwitchTriggeredCount = 0;

    const updatedSpots = spots.map((s) => {
      if (!batchSelectedSpotIds.includes(s.id)) return s;

      // 1. Xác định chính xác trạng thái sử dụng thực tế (Physical Occupancy Status)
      const currentOccupancy: LayoutGridSpot['lotStatus'] =
        s.lotStatus === 'occupied' || s.status === 'occupied'
          ? 'occupied'
          : s.lotStatus === 'registered' || s.status === 'reserved'
            ? 'registered'
            : 'free';

      // 2. Xác định loại phương tiện (Vehicle Type)
      const newType = batchVehicleType === 'keep' ? s.type : batchVehicleType;

      // 3. Xử lý chế độ vận hành (Operational State) và Khóa an toàn (Safety Switch)
      let newLotState: LayoutGridSpot['lotState'] = s.lotState || 'available';
      let newPendingState: LayoutGridSpot['pendingState'] = s.pendingState || null;
      let newStatus: LayoutGridSpot['status'] = s.status;

      if (batchLotState === 'keep') {
        newLotState = s.lotState || 'available';
        newPendingState = s.pendingState || null;
        newStatus =
          currentOccupancy === 'occupied'
            ? 'occupied'
            : currentOccupancy === 'registered'
              ? 'reserved'
              : newLotState === 'maintenance'
                ? 'maintenance'
                : newLotState === 'unavailable'
                  ? 'unavailable'
                  : 'available';
      } else if (batchLotState === 'available') {
        newLotState = 'available';
        newPendingState = null;
        newStatus =
          currentOccupancy === 'occupied'
            ? 'occupied'
            : currentOccupancy === 'registered'
              ? 'reserved'
              : 'available';
      } else {
        if (currentOccupancy === 'occupied' || currentOccupancy === 'registered') {
          safetySwitchTriggeredCount++;
          newLotState = 'available';
          newPendingState = batchLotState;
          newStatus = currentOccupancy === 'occupied' ? 'occupied' : 'reserved';
        } else {
          newLotState = batchLotState;
          newPendingState = null;
          newStatus = batchLotState;
        }
      }

      return {
        ...s,
        type: newType,
        lotState: newLotState,
        lotStatus: currentOccupancy,
        pendingState: newPendingState,
        status: newStatus,
        plateNumber: currentOccupancy === 'occupied' ? s.plateNumber : undefined,
      };
    });

    setSpots(updatedSpots);
    setPersistedSpots(updatedSpots);
    setBatchVehicleType('keep');
    setBatchLotState('keep');

    if (safetySwitchTriggeredCount > 0) {
      setBatchSaveSuccessNotification(
        `Đã lưu thay đổi cho ${batchSelectedSpotIds.length} vị trí (🛡️ ${safetySwitchTriggeredCount} vị trí kích hoạt Khóa an toàn)!`
      );
    } else {
      setBatchSaveSuccessNotification(`Đã lưu thay đổi cho ${batchSelectedSpotIds.length} vị trí thành công!`);
    }
    setTimeout(() => setBatchSaveSuccessNotification(null), 3500);

    try {
      if (selectedLot?.id) {
        await Promise.all(
          batchSelectedSpotIds.map(async (spotId) => {
            const spot = updatedSpots.find((s) => s.id === spotId);
            if (!spot) return;
            const statusNum =
              spot.lotStatus === 'occupied' ? 2 :
                spot.lotStatus === 'registered' ? 1 :
                  spot.lotState === 'maintenance' ? 3 :
                    spot.lotState === 'unavailable' ? 4 : 0;
            await ParkingSpotService.updateSlotStatus(spot.id, statusNum, spot.plateNumber, { lotId: selectedLot.id });
          })
        );
      }
    } catch (err) {
      console.warn('[LotLayoutEditorPage] Failed to sync batch edit to backend:', err);
    }
  };


  // Reset Lot Info & Pricing Form to current lot state
  const handleResetEditLotForm = () => {
    setEditLotForm({
      name: selectedLot.name,
      code: selectedLot.code,
      address: selectedLot.address,
      district: selectedLot.district,
      hourlyCar: selectedLot.pricing.hourlyCar,
      overnightCar: selectedLot.pricing.overnightCar,
      hourlyMotorbike: selectedLot.pricing.hourlyMotorbike,
      peakMultiplier: selectedLot.pricing.peakMultiplier,
    });
  };

  // Handle Save Lot Info & Pricing directly from integrated Price Box
  const handleSaveLotInfoAndPricing = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLots((prev) =>
      prev.map((l) =>
        l.id === selectedLot.id
          ? {
            ...l,
            name: editLotForm.name,
            code: editLotForm.code,
            address: editLotForm.address,
            district: editLotForm.district,
            pricing: {
              ...l.pricing,
              hourlyCar: Number(editLotForm.hourlyCar),
              overnightCar: Number(editLotForm.overnightCar),
              hourlyMotorbike: Number(editLotForm.hourlyMotorbike),
              peakMultiplier: Number(editLotForm.peakMultiplier),
            },
            lastUpdated: 'Vừa xong',
          }
          : l
      )
    );
    setEditLotNotification(`Đã lưu thông tin cơ sở & bảng giá cho "${editLotForm.name}"!`);
    setTimeout(() => setEditLotNotification(null), 3500);

    try {
      await ParkingLotService.updateLot(selectedLot.id, {
        name: editLotForm.name,
        address: editLotForm.address,
        latitude: selectedLot.lat,
        longitude: selectedLot.lng,
      });
      await ParkingLotService.updatePricing(selectedLot.id, {
        hourlyPrice: Number(editLotForm.hourlyCar),
        overnightFee: Number(editLotForm.overnightCar),
        maxDynamicMultiplier: Number(editLotForm.peakMultiplier),
      });
    } catch (err) {
      console.warn('[LotLayoutEditorPage] Failed to sync update to backend:', err);
    }
  };

  // Update Selected Spot in Inspector
  const handleUpdateSelectedSpot = (updates: Partial<LayoutGridSpot>) => {
    if (!selectedSpotId) return;
    setSpots((prev) =>
      prev.map((s) => (s.id === selectedSpotId ? { ...s, ...updates } : s))
    );
  };

  // Handle changing operational mode (Lot State: [available, maintenance, unavailable])
  const handleUpdateLotState = (newState: 'available' | 'maintenance' | 'unavailable') => {
    if (!selectedSpot) return;

    const currentLotStatus =
      selectedSpot.lotStatus ||
      (selectedSpot.status === 'occupied'
        ? 'occupied'
        : selectedSpot.status === 'reserved'
          ? 'registered'
          : 'free');

    if (newState === 'available') {
      handleUpdateSelectedSpot({
        lotState: 'available',
        pendingState: null,
        status: currentLotStatus === 'occupied' ? 'occupied' : currentLotStatus === 'registered' ? 'reserved' : 'available',
      });
    } else {
      // newState is 'maintenance' or 'unavailable'
      if (currentLotStatus === 'occupied' || currentLotStatus === 'registered') {
        // SAFETY SWITCH ACTIVATED!
        handleUpdateSelectedSpot({
          pendingState: newState,
        });
      } else {
        // Current status is 'free': Immediate transition
        handleUpdateSelectedSpot({
          lotState: newState,
          pendingState: null,
          status: newState,
        });
      }
    }
  };

  // Simulate safety switch auto-transition when vehicle exits (returns to free)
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

  // Save changes to current spot via Backend APIs
  const handleSaveSpotChanges = async () => {
    if (!selectedSpot) return;

    // Cập nhật bản lưu đã cam kết (persisted)
    setPersistedSpots((prev) =>
      prev.map((s) => (s.id === selectedSpot.id ? { ...selectedSpot } : s))
    );
    setSingleSaveSuccessNotification(`Đã lưu cập nhật cho ô ${selectedSpot.code} thành công!`);
    setTimeout(() => setSingleSaveSuccessNotification(null), 3500);
    try {
      if (selectedSpot.id && selectedLot?.id && activeFloor?.id) {
        await ParkingLotService.updateSlot(selectedLot.id, selectedSpot.id, {
          slotType:
            selectedSpot.type === 'ev'
              ? 'EV'
              : selectedSpot.type === 'handicap'
                ? 'Handicap'
                : 'Standard',
          isNearElevator: Boolean(selectedSpot.isNearElevator),
          positionX: selectedSpot.positionX,
          positionY: selectedSpot.positionY,
          positionZ: selectedSpot.positionZ,
          rotationY: selectedSpot.rotationY,
        });
        const currentLotStatus =
          selectedSpot.lotStatus ||
          (selectedSpot.status === 'occupied'
            ? 'occupied'
            : selectedSpot.status === 'reserved'
              ? 'registered'
              : 'free');
        const currentLotState =
          selectedSpot.lotState ||
          (selectedSpot.status === 'maintenance'
            ? 'maintenance'
            : selectedSpot.status === 'unavailable'
              ? 'unavailable'
              : 'available');

        let statusNum = 0;
        if (currentLotStatus === 'occupied') {
          statusNum = 2;
        } else if (currentLotStatus === 'registered') {
          statusNum = 1;
        } else if (currentLotState === 'maintenance') {
          statusNum = 3;
        } else if (currentLotState === 'unavailable') {
          statusNum = 4;
        } else {
          statusNum = 0;
        }

        await ParkingSpotService.updateSlotStatus(
          selectedSpot.id,
          statusNum,
          selectedSpot.plateNumber,
          {
            lotId: selectedLot.id,
          }
        );
      }
    } catch (err) {
      console.warn('[LotLayoutEditorPage] Failed to sync spot to backend:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="layout-editor" />

      {/* Main Container */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto p-4 sm:p-6 flex flex-col gap-4">
        {/* Top Control Bar: Breadcrumb + Lot Switcher + Quick Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
          {/* Left: Back button & Facility Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/lots"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer shrink-0 shadow-xs"
              title="Quay lại danh sách Quản lý bãi đỗ"
            >
              <ArrowLeft size={14} />
              <span>Quản lý bãi đỗ</span>
            </Link>

            <span className="text-[var(--border-main)] hidden sm:inline">•</span>

            {/* Facility Lot Switcher (Redesigned Custom Dropdown - Only Lot Name, No Code) */}
            <div className="relative" ref={lotDropdownRef}>
              <button
                type="button"
                onClick={() => setIsLotDropdownOpen(!isLotDropdownOpen)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-bold text-[var(--text-main)] shadow-xs transition-all cursor-pointer"
                title="Bấm để chọn bãi đỗ xe cần xem hoặc chỉnh sửa sơ đồ"
              >
                <Building2 size={14} className="text-[var(--primary)] shrink-0" />
                <span className="text-[var(--text-muted)] font-normal text-xs shrink-0">Bãi xe:</span>
                <span className="font-bold text-[var(--text-main)] max-w-[180px] sm:max-w-[260px] truncate">
                  {selectedLot.name}
                </span>
                <ChevronDown
                  size={13}
                  className={`text-[var(--text-muted)] transition-transform duration-200 shrink-0 ${isLotDropdownOpen ? 'rotate-180 text-[var(--primary)]' : ''
                    }`}
                />
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)] shrink-0">
                  {selectedLot.totalCapacity || totalSpots} Ô
                </span>
              </button>

              {/* Accessible hidden select for form/test sync */}
              <select
                id="lot-switcher"
                aria-label="Chọn bãi đỗ xe"
                value={selectedLot.id}
                onChange={(e) => handleLotChange(e.target.value)}
                className="sr-only pointer-events-none opacity-0 absolute w-0 h-0"
                tabIndex={-1}
              >
                {lots.map((lot) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.name}
                  </option>
                ))}
              </select>

              {/* Floating Custom Dropdown Menu */}
              {isLotDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-50 w-72 max-h-80 overflow-y-auto p-1.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-main)] mb-1 flex items-center justify-between">
                    <span>Danh sách bãi đỗ ({lots.length})</span>
                    <span className="text-[9px] font-normal lowercase">chọn để xem</span>
                  </div>
                  <div className="space-y-0.5">
                    {lots.map((lot) => {
                      const isSelected = lot.id === selectedLot.id;
                      return (
                        <button
                          key={lot.id}
                          type="button"
                          onClick={() => {
                            handleLotChange(lot.id);
                            setIsLotDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer ${isSelected
                            ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold'
                            : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] font-medium'
                            }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <Building2
                              size={14}
                              className={isSelected ? 'text-[var(--primary)] shrink-0' : 'text-[var(--text-muted)] shrink-0'}
                            />
                            <span className="truncate">{lot.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border ${isSelected
                                ? 'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/30 font-bold'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                                }`}
                            >
                              {lot.totalCapacity || 0} Ô
                            </span>
                            {isSelected && <Check size={14} className="text-[var(--primary)] shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>



        {/* Page Title & Subtitle */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-main)] pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/20 shadow-xs">
              <Grid3X3 size={20} />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
                <span>Xem &amp; Chỉnh Sửa Sơ Đồ Ô Đỗ</span>
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Xem và hiệu chỉnh vị trí toạ độ 2D/3D, phân khu và trạng thái chi tiết của các ô đỗ xe.
              </p>
            </div>
          </div>
        </div>

        {/* Floor Tabs Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          {/* Floor Switcher */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] mr-1 hidden sm:inline">
              Tầng toà nhà:
            </span>
            {floors.map((fl, idx) => (
              <button
                key={fl.id}
                onClick={() => {
                  if (hasUnsavedSingleChanges && persistedSpot) {
                    setSpots((prev) =>
                      prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
                    );
                  }
                  setActiveFloorIndex(idx);
                  setSelectedSpotId(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeFloorIndex === idx
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
              >
                {fl.name}
              </button>
            ))}
          </div>

          <div className="text-xs text-[var(--text-muted)] font-medium hidden md:flex items-center gap-1.5">
            <span>💡 Nhấp vào ô đỗ để xem chi tiết • Nhấp vào khoảng trống để bỏ chọn</span>
          </div>
        </div>

        {/* EDITOR WORKSPACE: CANVAS + RIGHT INSPECTOR */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 items-start">
          {/* INTERACTIVE ARCHITECTURAL 2D CANVAS (9 cols) */}
          <div className="lg:col-span-8 xl:col-span-9 p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col overflow-x-auto min-h-[520px]">
            {/* Floor Header Label, 2D/3D Mode Switcher & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-3">
                <div>
                  <span className="font-bold text-sm text-[var(--text-main)]">
                    Mặt Bằng: {activeFloor.name}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] ml-2">
                    ({spots.length} vị trí đã được lập chỉ mục toạ độ 3D/2D)
                  </span>
                </div>

                {/* Quick 2D / 3D Mode Switcher */}
                <div className="flex items-center p-0.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] shadow-inner">
                  <button
                    type="button"
                    onClick={() => setCanvasViewMode('2d')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${canvasViewMode === '2d'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    <LayoutGrid size={13} />
                    <span>2D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasViewMode('3d')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${canvasViewMode === '3d'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    <Cuboid size={13} />
                    <span>3D</span>
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500/20 border border-emerald-500" />
                  Trống ({availableCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-rose-500/20 border border-rose-500" />
                  Đang đỗ ({occupiedCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-slate-500/20 border border-slate-500" />
                  Bảo trì ({maintenanceCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-amber-500/20 border border-amber-500" />
                  Đặt trước ({reservedCount})
                </span>
                <span className="flex items-center gap-1 font-medium">
                  <span className="w-2.5 h-2.5 rounded bg-slate-600/30 border border-slate-500 border-dashed" />
                  Vô hiệu ({unavailableCount})
                </span>
              </div>
            </div>

            {/* ARCHITECTURAL 2D / 3D DIGITAL TWIN CANVAS */}
            <div
              className="flex-1 w-full flex flex-col justify-center items-center py-2 select-none"
              onClick={() => {
                if (canvasViewMode === '2d' && inspectorTab === 'single') {
                  if (hasUnsavedSingleChanges && persistedSpot) {
                    setSpots((prev) =>
                      prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
                    );
                  }
                  setSelectedSpotId(null);
                }
              }}
            >
              <div
                id="arch-map-wrapper"
                className={`relative overflow-hidden w-full h-full min-h-[500px] rounded-2xl border flex flex-col justify-between shadow-sm cursor-default transition-colors ${canvasViewMode === '3d'
                  ? 'bg-[#0f172a] border-slate-700 text-slate-100 p-0'
                  : 'bg-white dark:bg-slate-900 border-[var(--border-main)] text-[var(--text-main)] p-3.5'
                  }`}
                onClick={(e) => {
                  if (hasDraggedRef.current) return;
                  if (e.target === e.currentTarget && canvasViewMode === '2d' && inspectorTab === 'single') {
                    if (hasUnsavedSingleChanges && persistedSpot) {
                      setSpots((prev) =>
                        prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
                      );
                    }
                    setSelectedSpotId(null);
                  }
                }}
              >
                {/* Canvas Body: 3D Model WebGL Canvas or 2D Architectural SVG Map */}
                {canvasViewMode === '3d' ? (
                  <div className="flex-1 w-full h-full min-h-[500px] relative rounded-2xl overflow-hidden bg-[#0f172a] flex flex-col">
                    <ParkingCanvas
                      lotId={isOutdoor ? 'lot-outdoor' : selectedLot.id}
                      isOutdoor={isOutdoor}
                      floorId={isOutdoor ? 0 : activeFloorIndex}
                      theme="dark"
                      ui="embedded"
                      isActive={true}
                      className="w-full h-full flex-1 min-h-[500px]"
                      onSlotSelect={(slot) => {
                        if (!slot) return;
                        const found = spots.find(
                          (s) =>
                            s.code === slot.id ||
                            s.id === slot.id ||
                            (s.code && slot.id && s.code.endsWith(slot.id))
                        );
                        if (found) {
                          handleSpotClick(found);
                        }
                      }}
                    />
                  </div>
                ) : isOutdoor ? (
                  <div className="flex-1 w-full h-full min-h-[460px] relative rounded-xl overflow-hidden bg-[var(--scene-bg)]">
                    <OutdoorParkingSVGMap
                      lotId={selectedLot.id}
                      floorId={0}
                      selectedSlotId={selectedSpotId}
                      batchSelectedSpotIds={inspectorTab === 'batch' ? batchSelectedSpotIds : []}
                      spots={spots}
                      isEditable={true}
                      className="w-full h-full"
                      onSlotSelect={(spot) => {
                        if (!spot) {
                          setSelectedSpotId(null);
                          return;
                        }
                        const found = spots.find(
                          (s) =>
                            s.id === spot.id ||
                            s.code === spot.id ||
                            s.code === spot.code ||
                            (s.code && spot.id && s.code.endsWith(spot.id))
                        );
                        handleSpotClick(found || spot);
                      }}
                    />
                  </div>
                ) : (
                  <div
                    className="relative flex-1 w-full h-full min-h-[460px] flex items-center justify-center overflow-hidden py-2 select-none"
                    onWheel={handleWheel}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    style={{ cursor: zoomLevel > 1.0 ? (isDraggingRef.current ? 'grabbing' : 'grab') : 'default' }}
                  >
                    {/* Thanh điều khiển Zoom 2D trực quan */}
                    <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-lg">
                      <button
                        type="button"
                        onClick={handleZoomIn}
                        title="Phóng to sơ đồ 2D"
                        aria-label="Phóng to sơ đồ 2D"
                        className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all cursor-pointer"
                      >
                        <ZoomIn size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={handleZoomOut}
                        title="Thu nhỏ sơ đồ 2D"
                        aria-label="Thu nhỏ sơ đồ 2D"
                        disabled={zoomLevel <= 1.0}
                        className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
                      >
                        <ZoomOut size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={handleResetZoom}
                        title="Khôi phục góc nhìn chuẩn"
                        aria-label="Khôi phục góc nhìn chuẩn"
                        disabled={zoomLevel <= 1.0 && panOffset.x === 0 && panOffset.y === 0}
                        className="size-8 rounded-xl flex items-center justify-center text-[var(--primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer text-xs font-bold"
                      >
                        <RotateCcw size={14} />
                      </button>
                      <div className="text-[9px] font-bold text-center text-[var(--text-muted)] py-0.5 select-none">
                        {Math.round(zoomLevel * 100)}%
                      </div>
                    </div>

                    <div
                      className="w-full h-full flex items-center justify-center transition-transform duration-75"
                      style={{
                        transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                        transformOrigin: 'center center',
                      }}
                    >
                      <Architectural2DMap
                        spots={spots}
                        activeFloorIndex={activeFloorIndex}
                        selectedSpotId={selectedSpotId}
                        batchSelectedSpotIds={inspectorTab === 'batch' ? batchSelectedSpotIds : []}
                        onSelectSpot={(spot) => {
                          if (hasDraggedRef.current) return;
                          handleSpotClick(spot);
                        }}
                        isEditable={true}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* INTEGRATED PRICE & LOT INFO BOX (No popup modal) */}
            <div className="mt-4 p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/60 shadow-xs">
              <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                UNIMPLEMENTED
              </span>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3.5 border-b border-[var(--border-main)]">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 font-bold border border-amber-500/20">
                    <DollarSign size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-[var(--text-main)] flex items-center gap-2">
                      <span>Sửa Thông Tin &amp; Bảng Giá</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)]">
                        {selectedLot.code}
                      </span>
                    </h4>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Cập nhật trực tiếp thông tin nhận diện cơ sở và chính sách cước gửi xe.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Inline notification near Save button */}
                  {editLotNotification && (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 animate-in fade-in duration-150">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{editLotNotification}</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleResetEditLotForm}
                    className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer shadow-xs"
                    title="Khôi phục thông tin ban đầu của bãi đỗ này"
                  >
                    Đặt lại
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveLotInfoAndPricing()}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold shadow-xs hover:brightness-110 transition-all cursor-pointer"
                  >
                    <Save size={13} />
                    <span>Lưu Bảng Giá &amp; Thông Tin</span>
                  </button>
                </div>
              </div>

              {/* Form Content: 2 Integrated Sections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                {/* Section 1: Thông tin cơ sở bãi đỗ */}
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-3">
                  <div className="flex items-center gap-2 font-bold text-xs text-[var(--text-main)]">
                    <Building2 size={14} className="text-[var(--primary)]" />
                    <span>1. Thông tin cơ sở bãi đỗ</span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        Tên cơ sở bãi đỗ *
                      </label>
                      <input
                        type="text"
                        required
                        value={editLotForm.name}
                        onChange={(e) => setEditLotForm({ ...editLotForm, name: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-medium focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                          Mã bãi (Code) *
                        </label>
                        <input
                          type="text"
                          required
                          value={editLotForm.code}
                          onChange={(e) => setEditLotForm({ ...editLotForm, code: e.target.value.toUpperCase() })}
                          className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-mono font-medium focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                          Quận / Khu vực *
                        </label>
                        <div className="relative">
                          <select
                            value={editLotForm.district}
                            onChange={(e) => setEditLotForm({ ...editLotForm, district: e.target.value })}
                            className="w-full appearance-none px-3 py-1.5 pr-7 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-medium focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                          >
                            <option value="Quận 1">Quận 1</option>
                            <option value="Bình Thạnh">Bình Thạnh</option>
                            <option value="TP. Thủ Đức">TP. Thủ Đức</option>
                            <option value="Quận 3">Quận 3</option>
                            <option value="Quận 7">Quận 7</option>
                          </select>
                          <ChevronDown
                            size={13}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        Địa chỉ chi tiết *
                      </label>
                      <input
                        type="text"
                        required
                        value={editLotForm.address}
                        onChange={(e) => setEditLotForm({ ...editLotForm, address: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-medium focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Cấu hình bảng giá dịch vụ */}
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-3">
                  <div className="flex items-center gap-2 font-bold text-xs text-[var(--text-main)]">
                    <DollarSign size={14} className="text-amber-500" />
                    <span>2. Cấu hình bảng giá dịch vụ</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        🚗 Giá ô tô / giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={editLotForm.hourlyCar}
                        onChange={(e) => setEditLotForm({ ...editLotForm, hourlyCar: Number(e.target.value) })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-bold font-mono focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        🌙 Giá qua đêm (22h - 6h)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="5000"
                        value={editLotForm.overnightCar}
                        onChange={(e) => setEditLotForm({ ...editLotForm, overnightCar: Number(e.target.value) })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-bold font-mono focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        🛵 Giá xe máy / giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={editLotForm.hourlyMotorbike}
                        onChange={(e) => setEditLotForm({ ...editLotForm, hourlyMotorbike: Number(e.target.value) })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] font-bold font-mono focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                        ⚡ Hệ số giờ cao điểm
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="3"
                        step="0.1"
                        value={editLotForm.peakMultiplier}
                        onChange={(e) => setEditLotForm({ ...editLotForm, peakMultiplier: Number(e.target.value) })}
                        className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-amber-600 dark:text-amber-400 font-bold font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT INSPECTOR PANEL (3 cols) */}
          <div className="lg:col-span-4 xl:col-span-3 p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col gap-4 self-start">
            {/* TAB SELECTOR: CHI TIẾT VỊ TRÍ vs CHỈNH SỬA HÀNG LOẠT */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] shrink-0 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  handleRevertBatchChanges();
                  setInspectorTab('single');
                }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${inspectorTab === 'single'
                  ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--primary)]/30'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] border border-transparent'
                  }`}
              >
                <Sliders size={14} />
                <span className="truncate">Chi tiết ô đỗ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hasUnsavedSingleChanges && persistedSpot) {
                    setSpots((prev) =>
                      prev.map((s) => (s.id === persistedSpot.id ? { ...persistedSpot } : s))
                    );
                  }
                  setInspectorTab('batch');
                }}
                aria-label="Batch Edit"
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${inspectorTab === 'batch'
                  ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--primary)]/30'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] border border-transparent'
                  }`}
              >
                <Layers size={14} />
                <span className="truncate">Chỉnh sửa nhiều ô</span>
                {batchSelectedSpotIds.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--primary)] text-[var(--on-primary)] font-mono">
                    {batchSelectedSpotIds.length}
                  </span>
                )}
              </button>
            </div>

            {inspectorTab === 'batch' ? (
              /* ── BATCH EDIT BOX ── */
              <div className="space-y-4 text-xs flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                      <Layers size={16} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[var(--text-main)]">
                        Chỉnh sửa hàng loạt
                      </h3>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {batchSelectedSpotIds.length} vị trí trên sơ đồ
                      </p>
                    </div>
                  </div>
                </div>

                {/* Search Tool for Slots */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[var(--text-main)] block">
                      Tìm theo mã ô hoặc Chọn tất cả
                    </label>
                    {normalizedSearchQuery && (
                      <span className="text-[10px] text-[var(--text-muted)] font-mono">
                        {matchedSpots.length} ô phù hợp
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={batchSearchQuery}
                      onChange={(e) => setBatchSearchQuery(e.target.value)}
                      placeholder="Nhập mã ô để tìm (vd: G-A01, A, 01)..."
                      className="w-full pl-8 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] text-xs focus:outline-none focus:border-[var(--primary)] font-medium"
                    />
                    {batchSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setBatchSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] p-0.5 cursor-pointer transition-colors"
                        title="Xóa từ khóa tìm kiếm"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  {/* Hiển thị tất cả các mã ô đỗ khớp với từ khóa tìm kiếm */}
                  {normalizedSearchQuery && (
                    <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-medium">
                        <span>Các mã ô khớp với &quot;{batchSearchQuery}&quot;:</span>
                        <span className="text-[10px] text-[var(--text-main)] font-semibold">
                          {matchedSpots.filter((s) => batchSelectedSpotIds.includes(s.id)).length}/{matchedSpots.length} đã chọn
                        </span>
                      </div>

                      {matchedSpots.length === 0 ? (
                        <div className="py-2.5 text-center text-[11px] text-[var(--text-muted)] italic">
                          Không tìm thấy mã ô nào khớp với &quot;{batchSearchQuery}&quot;
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)]">
                          {matchedSpots.map((spot) => {
                            const isSelected = batchSelectedSpotIds.includes(spot.id);
                            return (
                              <button
                                key={spot.id}
                                type="button"
                                onClick={() => {
                                  setBatchSelectedSpotIds((prev) =>
                                    isSelected
                                      ? prev.filter((id) => id !== spot.id)
                                      : [...prev, spot.id]
                                  );
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border transition-all cursor-pointer ${isSelected
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shadow-xs ring-1 ring-emerald-500/20'
                                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]'
                                  }`}
                                title={`Bấm để ${isSelected ? 'bỏ chọn' : 'thêm'} ô ${spot.code}`}
                              >
                                {isSelected && <Check size={11} className="text-emerald-500 shrink-0" />}
                                <span>{spot.code}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action buttons: Select all (searched or default all) + Clear */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={handleSelectAllFloorSpots}
                      className="flex-1 py-2 px-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] hover:brightness-110 text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Check size={13} />
                      <span>
                        {normalizedSearchQuery
                          ? `Chọn tất cả (${matchedSpots.length})`
                          : `Chọn tất cả (${spots.length})`}
                      </span>
                    </button>
                    {batchSelectedSpotIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setBatchSelectedSpotIds([])}
                        className="py-2 px-3 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer transition-colors"
                        title="Bỏ chọn tất cả ô trong hồ"
                      >
                        Bỏ chọn tất cả
                      </button>
                    )}
                  </div>
                </div>

                {/* Slot Pool */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-[var(--text-main)]">
                      Hồ vị trí đã chọn ({batchSelectedSpotIds.length})
                    </label>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Nhấp ô trên sơ đồ để thêm/bớt
                    </span>
                  </div>

                  {batchSelectedSpotIds.length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-[var(--border-main)] text-center text-[var(--text-muted)] text-[11px]">
                      Chưa chọn ô đỗ nào. Nhấp vào các ô trên sơ đồ hoặc chọn nút &quot;Chọn tất cả&quot; ở trên.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                      {batchSelectedSpotIds.map((id) => {
                        const spot = spots.find((s) => s.id === id);
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] font-mono text-[11px] font-bold border border-[var(--border-main)] shadow-2xs"
                          >
                            <span>{spot?.code || id}</span>
                            <button
                              type="button"
                              onClick={() => setBatchSelectedSpotIds((prev) => prev.filter((i) => i !== id))}
                              className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <X size={10} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Loại phương tiện áp dụng (4-Button Grid) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-[var(--text-main)]">
                      Loại phương tiện áp dụng
                    </label>
                    {batchVehicleType !== 'keep' ? (
                      <button
                        type="button"
                        onClick={() => setBatchVehicleType('keep')}
                        className="text-[10px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                      >
                        Giữ nguyên loại xe ban đầu
                      </button>
                    ) : (
                      <span className="text-[10px] text-[var(--text-muted)] italic font-mono">
                        (Giữ nguyên loại xe)
                      </span>
                    )}
                  </div>
                  <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-2 gap-1.5 shadow-inner">
                    {VEHICLE_TYPE_OPTIONS.map((opt) => {
                      const isSelected = batchVehicleType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setBatchVehicleType((prev) => (prev === opt.value ? 'keep' : opt.value))}
                          className={`py-2 px-2.5 rounded-xl text-left transition-all flex items-center gap-2 cursor-pointer border ${isSelected
                            ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-sm border-[var(--primary)]/30 font-bold ring-1 ring-[var(--primary)]/20'
                            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/60'
                            }`}
                        >
                          <span className="text-base shrink-0">{opt.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs leading-tight truncate ${isSelected
                                ? 'font-bold text-[var(--text-main)]'
                                : 'font-medium'
                                }`}
                            >
                              {opt.label}
                            </div>
                            <div
                              className={`text-[10px] leading-tight truncate ${isSelected
                                ? 'text-[var(--primary)] font-semibold'
                                : 'text-[var(--text-muted)]'
                                }`}
                            >
                              {opt.sublabel}
                            </div>
                          </div>
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0 self-center" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Trạng thái vận hành áp dụng (3-Mode Switch) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-[var(--text-main)]">
                      Trạng thái vận hành áp dụng
                    </label>
                    {batchLotState !== 'keep' ? (
                      <button
                        type="button"
                        onClick={() => setBatchLotState('keep')}
                        className="text-[10px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                      >
                        Giữ nguyên trạng thái
                      </button>
                    ) : (
                      <span className="text-[10px] text-[var(--text-muted)] italic font-mono">
                        (Giữ nguyên trạng thái)
                      </span>
                    )}
                  </div>
                  <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-3 gap-1 shadow-inner">
                    <button
                      type="button"
                      onClick={() => setBatchLotState((prev) => (prev === 'available' ? 'keep' : 'available'))}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${batchLotState === 'available'
                        ? 'bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-500/30'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                        }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50 shrink-0" />
                      <span className="truncate">Sẵn sàng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBatchLotState((prev) => (prev === 'maintenance' ? 'keep' : 'maintenance'))}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${batchLotState === 'maintenance'
                        ? 'bg-[var(--bg-surface)] text-slate-700 dark:text-slate-300 shadow-sm border border-slate-500/40'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                        }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-slate-400 shadow-xs shadow-slate-400/50 shrink-0" />
                      <span className="truncate">Bảo trì</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBatchLotState((prev) => (prev === 'unavailable' ? 'keep' : 'unavailable'))}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${batchLotState === 'unavailable'
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm border-2 border-slate-500 dark:border-slate-400 font-bold ring-1 ring-slate-400/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[var(--bg-surface)]/60 font-medium'
                        }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${batchLotState === 'unavailable' ? 'bg-slate-700 dark:bg-slate-200 shadow-xs ring-1 ring-slate-400' : 'bg-slate-400'}`} />
                      <span className="truncate">Vô hiệu</span>
                    </button>
                  </div>
                </div>

                {/* Batch Action Buttons & Notification near Save */}
                <div className="pt-3 space-y-2 border-t border-[var(--border-main)]">
                  {/* 1. Unsaved Warning Notification */}
                  {hasUnsavedBatchChanges && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in duration-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Clock size={14} className="text-amber-500 shrink-0" />
                        <span className="truncate">Có cấu hình chưa lưu ({batchSelectedSpotIds.length} ô). Nhấn &quot;Lưu thay đổi&quot; để áp dụng.</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleRevertBatchChanges}
                        className="text-[10px] text-amber-600 dark:text-amber-400 hover:text-rose-500 font-bold underline shrink-0 cursor-pointer"
                        title="Hủy cấu hình chưa lưu"
                      >
                        Hủy
                      </button>
                    </div>
                  )}

                  {/* 2. Save Success Notification (Shows ONLY when saving completes) */}
                  {!hasUnsavedBatchChanges && batchSaveSuccessNotification && (
                    <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1.5 animate-in fade-in duration-200">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{batchSaveSuccessNotification}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleApplyBatchEdit}
                    disabled={batchSelectedSpotIds.length === 0}
                    className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>Lưu thay đổi</span>
                  </button>
                </div>
              </div>
            ) : selectedSpot ? (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                      <Sliders size={16} />
                    </div>
                    <h3 className="font-bold text-sm text-[var(--text-main)]">Chi tiết vị trí</h3>
                  </div>

                  {/* Trạng thái sử dụng thực tế (Tự động từ Backend / IoT Sensor / LPR) */}
                  <span
                    id="spot-status-badge"
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1.5 shadow-xs select-none ${(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'free'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : (selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'occupied'
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                      }`}
                    title="Trạng thái thực tế tự động cập nhật từ cảm biến IoT và Camera LPR"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'free'
                        ? 'bg-emerald-500'
                        : (selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'occupied'
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                        } ${(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'occupied' ? 'animate-pulse' : ''}`}
                    />
                    <span>
                      {(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'free'
                        ? 'Trống'
                        : (selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'occupied'
                          ? 'Có xe đỗ'
                          : 'Đã đặt chỗ'}
                    </span>
                  </span>
                </div>

                {/* Mã vị trí & Phân khu */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-[var(--text-main)] block mb-1">
                      Mã vị trí (Spot Code)
                    </label>
                    <input
                      type="text"
                      value={selectedSpot.code}
                      onChange={(e) => handleUpdateSelectedSpot({ code: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-mono font-bold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[var(--text-main)] block mb-1">
                      Phân khu
                    </label>
                    <input
                      type="text"
                      value={selectedSpot.zoneCode || 'A'}
                      onChange={(e) => handleUpdateSelectedSpot({ zoneCode: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-mono font-bold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Loại vị trí (Spot Type) - 4-Button Grid Layout */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-[var(--text-main)]">
                      Loại phương tiện
                    </label>
                  </div>
                  <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-2 gap-1.5 shadow-inner">
                    {VEHICLE_TYPE_OPTIONS.map((opt) => {
                      const isSelected = selectedSpot.type === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleUpdateSelectedSpot({ type: opt.value })}
                          className={`py-2 px-2.5 rounded-xl text-left transition-all flex items-center gap-2 cursor-pointer border ${isSelected
                            ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-sm border-[var(--primary)]/30 font-bold ring-1 ring-[var(--primary)]/20'
                            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/60'
                            }`}
                        >
                          <span className="text-base shrink-0">{opt.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs leading-tight truncate ${isSelected
                                ? 'font-bold text-[var(--text-main)]'
                                : 'font-medium'
                                }`}
                            >
                              {opt.label}
                            </div>
                            <div
                              className={`text-[10px] leading-tight truncate ${isSelected
                                ? 'text-[var(--primary)] font-semibold'
                                : 'text-[var(--text-muted)]'
                                }`}
                            >
                              {opt.sublabel}
                            </div>
                          </div>
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0 self-center" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Trạng thái vận hành (Lot State: available, maintenance, unavailable) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                      <span>Trạng thái vận hành</span>
                      <span className="text-[10px] text-[var(--text-muted)] font-normal">(lot state)</span>
                    </label>
                    {selectedSpot.pendingState && (
                      <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
                        <ShieldAlert size={11} />
                        <span>Khóa an toàn</span>
                      </span>
                    )}
                  </div>

                  {/* 3-Mode Switch Segmented Bar */}
                  <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-3 gap-1 shadow-inner">
                    <button
                      type="button"
                      onClick={() => handleUpdateLotState('available')}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'available' && !selectedSpot.pendingState
                        ? 'bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-500/30'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                        }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50 shrink-0" />
                      <span className="truncate">Sẵn sàng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateLotState('maintenance')}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'maintenance' || selectedSpot.pendingState === 'maintenance'
                        ? 'bg-[var(--bg-surface)] text-slate-700 dark:text-slate-300 shadow-sm border border-slate-500/40'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                        }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-slate-400 shadow-xs shadow-slate-400/50 shrink-0" />
                      <span className="truncate">
                        Bảo trì {selectedSpot.pendingState === 'maintenance' ? '⏳' : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateLotState('unavailable')}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'unavailable' || selectedSpot.pendingState === 'unavailable'
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm border-2 border-slate-500 dark:border-slate-400 font-bold ring-1 ring-slate-400/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[var(--bg-surface)]/60 font-medium'
                        }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'unavailable' || selectedSpot.pendingState === 'unavailable' ? 'bg-slate-700 dark:bg-slate-200 shadow-xs ring-1 ring-slate-400' : 'bg-slate-400'}`} />
                      <span className="truncate flex items-center gap-1">
                        <span>Vô hiệu</span>
                        {selectedSpot.pendingState === 'unavailable' && (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/20 px-1 py-0.2 rounded border border-amber-500/30">
                            ⏳ Chờ
                          </span>
                        )}
                      </span>
                    </button>
                  </div>

                  {/* Safety Switch Alert Banner */}
                  {selectedSpot.pendingState && (
                    <div className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 space-y-2 animate-in fade-in duration-200">
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <ShieldAlert size={14} className="shrink-0 text-amber-500" />
                        <span>Khóa an toàn đang kích hoạt (Safety Switch)</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                        Ô đỗ hiện đang <strong>{(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : selectedSpot.status === 'reserved' ? 'registered' : 'free')) === 'occupied' ? 'Có xe đỗ' : 'Đã đặt chỗ'}</strong> nên tiếp tục phục vụ lượt đỗ hiện tại. Khi trả về trạng thái <strong>Trống (Free)</strong>, hệ thống sẽ tự động chuyển sang chế độ <strong>{selectedSpot.pendingState === 'maintenance' ? 'Bảo trì (Maintenance)' : 'Vô hiệu hóa (Unavailable)'}</strong>.
                      </p>
                      <div className="flex items-center justify-between pt-1 border-t border-amber-500/20">
                        <button
                          type="button"
                          onClick={handleSimulateSafetySwitchRelease}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] shadow-xs cursor-pointer transition-colors flex items-center gap-1"
                        >
                          <Check size={11} />
                          <span>Trả về Trống & Áp dụng ngay</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdateSelectedSpot({ pendingState: null });
                            showToast('Đã hủy lệnh chờ của khóa an toàn.');
                          }}
                          className="text-[10px] text-[var(--text-muted)] hover:text-rose-500 font-semibold cursor-pointer underline"
                        >
                          Hủy chờ
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mode description when no safety switch is pending */}
                  {!selectedSpot.pendingState && (
                    <div className="mt-2 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] text-[11px] leading-relaxed">
                      {(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'available' && (
                        <div className="flex items-start gap-2 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                          <span>
                            <strong>Sẵn sàng (Available):</strong> Ô đỗ đang mở, người dùng có thể tự do đặt chỗ và đỗ xe.
                          </span>
                        </div>
                      )}
                      {(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'maintenance' && (
                        <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400">
                          <Wrench size={14} className="shrink-0 mt-0.5" />
                          <span>
                            <strong>Bảo trì (Maintenance):</strong> Chặn người dùng sử dụng ô đỗ này, vẫn hiển thị trên sơ đồ bãi đỗ.
                          </span>
                        </div>
                      )}
                      {(selectedSpot.lotState || (selectedSpot.status === 'maintenance' ? 'maintenance' : selectedSpot.status === 'unavailable' ? 'unavailable' : 'available')) === 'unavailable' && (
                        <div className="flex items-start gap-2 text-gray-600 dark:text-gray-400">
                          <EyeOff size={14} className="shrink-0 mt-0.5" />
                          <span>
                            <strong>Vô hiệu (Unavailable):</strong> Chặn người dùng sử dụng, hiển thị màu xám trên sơ đồ quản trị và ẩn hoàn toàn trên sơ đồ của khách hàng.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {(selectedSpot.lotStatus || (selectedSpot.status === 'occupied' ? 'occupied' : '')) === 'occupied' && (
                  <div>
                    <label className="font-bold text-[var(--text-main)] block mb-1">
                      Biển số xe đang đỗ
                    </label>
                    <input
                      type="text"
                      placeholder="51K-889.23"
                      value={selectedSpot.plateNumber || ''}
                      onChange={(e) => handleUpdateSelectedSpot({ plateNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-mono font-bold focus:outline-none"
                    />
                  </div>
                )}

                {/* IoT Sensor & Camera */}
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                    <Radio size={13} className="text-[var(--primary)]" />
                    <span>Thiết bị IoT kết nối</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] block">Mã cảm biến siêu âm</span>
                    <span className="font-mono text-xs text-[var(--text-main)]">
                      {selectedSpot.sensorId || `SNS-${selectedSpot.code}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] block">Camera AI giám sát</span>
                    <span className="font-mono text-xs text-emerald-500">
                      CAM-{activeFloor.name.includes('G') ? 'G' : 'F1'}-LPR (Phân khu {selectedSpot.zoneCode || 'A'})
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 space-y-2">
                  {/* 1. Unsaved Warning Notification */}
                  {hasUnsavedSingleChanges && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in duration-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Clock size={14} className="text-amber-500 shrink-0" />
                        <span className="truncate">Có thay đổi chưa lưu. Vui lòng bấm &quot;Lưu Cập Nhật Ô Đỗ&quot; để áp dụng.</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleRevertSingleSpot}
                        className="text-[10px] text-amber-600 dark:text-amber-400 hover:text-rose-500 font-bold underline shrink-0 cursor-pointer"
                        title="Hủy các thay đổi và khôi phục ô đỗ"
                      >
                        Hoàn tác
                      </button>
                    </div>
                  )}

                  {/* 2. Save Success Notification (Shows ONLY when saving completes) */}
                  {!hasUnsavedSingleChanges && singleSaveSuccessNotification && (
                    <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1.5 animate-in fade-in duration-200">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{singleSaveSuccessNotification}</span>
                    </div>
                  )}

                  <button
                    onClick={handleSaveSpotChanges}
                    className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs hover:brightness-110 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>Lưu Cập Nhật Ô Đỗ</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[var(--text-muted)] space-y-3">
                <Info size={28} className="text-[var(--border-main)]" />
                <span className="font-bold text-sm text-[var(--text-main)]">Chưa chọn ô đỗ nào</span>
                <p className="text-xs">
                  Nhấp vào một vị trí trên sơ đồ kiến trúc 2D để xem và hiệu chỉnh thuộc tính kỹ thuật.
                </p>
              </div>
            )}
          </div>
        </div>


      </main>
    </div>
  );
};

export default LotLayoutEditorPage;
