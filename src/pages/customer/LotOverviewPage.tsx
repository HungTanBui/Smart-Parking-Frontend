import { toast } from 'sonner';
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useLocation, useParams, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import { type SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import { askNavi, listenForSlot } from '@/components/lot-detail/naviSlot';
import { SignalRService } from '@/services/realtime/signalr.service';
import { STATUS_ENUM_TO_STRING, ParkingSpotService, ParkingFacilityInfoDto } from '@/services/api/parking-spot.service';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface LotOverviewPageProps {
  initialTab?: 'overview' | 'pricing';
}

export const LotOverviewPage: React.FC<LotOverviewPageProps> = ({ initialTab = 'overview' }) => {
  const navigate = useNavigate();
  const { isLoggedIn, role } = useUserStore();
  const { theme } = useThemeStore();
  const { lotId = 'lot-central' } = useParams<{ lotId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const isOutdoor = lotId === 'lot-outdoor' || lotId === 'lot-b' || lotId?.includes('outdoor');
  // Backend code of the lot shown here (facility-info, Navi's slot suggestions)
  const lotCode = isOutdoor ? 'lot-outdoor' : 'bai-xe-nguyen-hue';
  // An unknown id ("/lots/B/map") used to show lot A silently (team audit 29/10); send the user back to the lot list
  const knownLot = isOutdoor || ['lot-central', 'lot-a', 'bai-xe-nguyen-hue'].includes(lotId);
  useEffect(() => {
    if (!knownLot) {
      toast.error('Không tìm thấy bãi xe này.');
      navigate('/find', { replace: true });
    }
  }, [knownLot, navigate]);

  const floorList = isOutdoor
    ? [{ index: 0, label: 'Ngoài trời' }]
    : [
      { index: 0, label: 'Tầng G' },
      { index: 1, label: 'Tầng F1' },
      { index: 2, label: 'Tầng F2' },
      { index: 3, label: 'Tầng thượng' },
    ];

  // A slot Navi picked, as the legend and sidebar show it
  const spotFor = (slotCode: string, floorNumber: number): SpotInfo => {
    const zoneCode = slotCode.match(/([A-Z])\d+$/)?.[1];
    return {
      id: slotCode,
      floorName: floorList.find((f) => f.index === floorNumber)?.label ?? `Tầng ${floorNumber}`,
      zone: zoneCode ? `Khu ${zoneCode}` : '',
      pricePer90Min: '30.000 đ',
      isNearElevator: false,
      status: 'available',
    };
  };
  // Opened from Navi's "Xem ô …" link: start on that slot
  const linkedSlot = searchParams.get('slot');
  const linkedFloor = Number(searchParams.get('floor') ?? 0);

  const [activeTab, setActiveTab] = useState<'overview' | 'pricing'>(initialTab);

  // Khi vào bất kỳ bãi nào, mặc định luôn hiển thị chế độ 2D trước tiên theo yêu cầu
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'sky'>(() => {
    const urlView = searchParams.get('view');
    if (urlView === '3d' || urlView === '2d' || urlView === 'sky') return urlView;
    if (location.pathname.endsWith('/map')) return '3d';
    return '2d';
  });

  // Mặc định: Nếu ở chế độ 2D -> xem tầng G / Mặt sân (0)
  const [currentFloor, setCurrentFloor] = useState<number | null>(linkedSlot && !isOutdoor ? linkedFloor : 0);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [facilityInfo, setFacilityInfo] = useState<ParkingFacilityInfoDto | null>(null);

  // Navi's "Bảng giá" chip asks about the lot on screen
  const setActiveLot = useParkingLotStore((st) => st.setActiveLot);
  const lotName = facilityInfo?.name ?? (isOutdoor ? 'Bãi xe ngoài trời B' : 'Bãi xe nhiều tầng A');
  useEffect(() => {
    setActiveLot({ id: lotCode, name: lotName });
    return () => setActiveLot(null);
  }, [lotCode, lotName, setActiveLot]);

  // Tải thông tin tổng quan bãi xe từ Database khi mount
  useEffect(() => {
    ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
      if (info) {
        setFacilityInfo(info);
      } else if (isOutdoor) {
        setFacilityInfo({
          id: 'lot-outdoor',
          code: 'lot-outdoor',
          name: 'Bãi xe ngoài trời B',
          address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam',
          totalFloors: 1,
          totalCapacity: 232,
          availableSlots: 68,
          occupiedSlots: 108,
          reservedSlots: 56,
          maintenanceSlots: 0,
          width: 100,
          depth: 120,
          floorHeight: 0,
          imageUrl: '/lot-outdoor-b.jpg',
          floors: [
            {
              floorNumber: 0,
              name: 'Ngoài trời',
              totalSlots: 232,
              availableSlots: 68,
            },
          ],
        });
      }
    });
  }, [lotCode, isOutdoor]);

  // Khi hoàn thành chuyển động thu gọn/mở rộng sidebar, cập nhật resize 1 lần để Three.js căn nét tuyệt đối
  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 310);
    return () => clearTimeout(timer);
  }, [isSidebarCollapsed]);

  // Khi chuyển lại chế độ 3D, kích hoạt resize nhẹ để Three.js khớp khung nhìn mượt mà
  useEffect(() => {
    if (viewMode === '3d') {
      const timer = setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [viewMode]);

  // Ô đỗ đang được chọn (mặc định null, hiển thị khi người dùng chạm vào slot)
  const [selectedSpot, setSelectedSpot] = useState<SpotInfo | null>(() => (linkedSlot ? spotFor(linkedSlot, linkedFloor) : null));
  // The slot the 3D view selects and flies to once its scene is ready (a new object re-focuses the same slot)
  const [focusSlot, setFocusSlot] = useState<{ code: string } | null>(() => (linkedSlot ? { code: linkedSlot } : null));

  const handleTabChange = (tab: 'overview' | 'pricing') => {
    setActiveTab(tab);
  };

  React.useEffect(() => {
    const unsubReqStart = bus.on('tour:request-start', () => {
      handleFloorChange(null);
      handleViewModeChange('3d');
    });
    const unsubStart = bus.on('tour:started', () => {
      handleFloorChange(null);
      handleViewModeChange('3d');
    });
    const unsubComp = bus.on('tour:completed', () => {
      handleFloorChange(null);
    });
    const unsubStop = bus.on('tour:stopped', () => {
      handleFloorChange(null);
    });
    return () => {
      unsubReqStart?.();
      unsubStart?.();
      unsubComp?.();
      unsubStop?.();
    };
  }, []);

  // Kết nối SignalR và cập nhật selectedSpot nếu ô đang chọn bị thay đổi trạng thái
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      setSelectedSpot((prev) => {
        if (!prev || prev.id !== updatedSlot.slotCode) return prev;
        const newStatus = STATUS_ENUM_TO_STRING[updatedSlot.status] || prev.status;
        return {
          ...prev,
          status: newStatus,
        };
      });
      // Tự động đồng bộ lại số liệu thống kê bãi xe từ Database khi có biến động slot
      ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
        if (info) setFacilityInfo(info);
      });
    });

    return () => {
      unsub();
    };
  }, []);

  const handleFloorChange = (floorIndex: number | null) => {
    const nextFloor = isOutdoor ? 0 : floorIndex;
    setCurrentFloor(nextFloor);
    bus.emit('ui:isolate-floor', nextFloor);
  };

  const handleViewModeChange = useCallback((mode: '3d' | '2d' | 'sky') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('spacein_lot_view_mode', mode);
      } catch { }
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('view', mode);
        return next;
      },
      { replace: true }
    );
    if (mode === '3d' || mode === 'sky') {
      // Phương án 1: Từ 2D sang 3D thì reset lại góc nhìn toàn cảnh tòa nhà (Tất cả tầng)
      handleFloorChange(isOutdoor ? 0 : null);
      setSelectedSpot(null);
      setFocusSlot(null);
      bus.emit('slot:clear-selection');
    } else if (mode === '2d' && currentFloor === null) {
      // Chuyển sang 2D: Mặc định chọn Tầng G nếu trước đó đang xem toàn cảnh 3D
      handleFloorChange(0);
    }
  }, [currentFloor, setSearchParams, isOutdoor]);

  // A slot Navi picked in the chat: 2D switches floor and Navi walks there, 3D flies the camera to it
  const selectSlot = (slotCode: string, floorNumber: number, view?: '2d' | '3d') => {
    if (view && view !== viewMode) handleViewModeChange(view);
    handleFloorChange(floorNumber);
    setSelectedSpot(spotFor(slotCode, floorNumber));
    setFocusSlot({ code: slotCode });
  };

  // No dependency list: re-subscribing each render is cheap and always uses the current selectSlot
  useEffect(() => listenForSlot(lotCode, (slot) => selectSlot(slot.slotCode, slot.floorNumber, slot.view)));

  // "Chỗ tối ưu (AI)": Navi picks the slot from live Backend data and the user's vehicles, then answers in the chat
  const handleSelectOptimalSpot = () => {
    askNavi(`Gợi ý chỗ đỗ tối ưu cho mình ở ${facilityInfo?.name ?? (isOutdoor ? 'Bãi xe ngoài trời B' : 'Bãi xe nhiều tầng A')}`, {
      quiet: true,
    });
  };

  const handleBookSpot = (spotId: string) => {
    if (!isLoggedIn || role === 'guest') {
      if (window.confirm('Tính năng đặt chỗ trước yêu cầu đăng nhập tài khoản. Bạn có muốn đăng nhập ngay?')) {
        navigate('/login', { state: { from: location } });
      }
      return;
    }
    alert(`Xác nhận giữ chỗ thành công cho ô: ${spotId}\nMã đặt chỗ: PK-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden select-none transition-colors">
      {/* 1. Header (Navbar chuẩn theo thiết kế SPACEIN) */}
      <LotDetailHeader activeTab="find" />

      {/* 2. Main Center Split (Sidebar + Canvas luôn hiển thị trên màn hình chính) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar: Hiển thị nội dung theo Tab [Tổng quan] [Bảng giá] */}
        <LotDetailSidebar
          facilityInfo={facilityInfo}
          onBack={() => navigate('/find')}
          selectedSpotId={selectedSpot?.id || 'Chưa chọn'}
          onBookSpot={handleBookSpot}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />

        {/* Center / Right: 3D Multi-story Parking Viewer (Luôn hiển thị 100% thời gian) */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-[var(--bg-page)] min-w-0">
          {/* Toolbar trên bản đồ 3D / 2D */}
          <MapToolbar
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onSelectOptimalSpot={handleSelectOptimalSpot}
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={() => setIsSidebarCollapsed(false)}
          />

          {/* 3D / 2D Map Area */}
          <div className="flex-1 relative w-full h-full overflow-hidden bg-[var(--scene-bg)]">

            {/* Floating Floor Selector at Top Right */}
            <div className="absolute top-3.5 right-4 md:right-6 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-x-auto max-w-[calc(100vw-32px)]">
              {viewMode !== '2d' && floorList.length > 1 && (
                <button
                  onClick={() => handleFloorChange(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${currentFloor === null
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                >
                  Tất cả tầng
                </button>
              )}
              {floorList.map((fl) => {
                const isActive = isOutdoor || currentFloor === fl.index;
                return (
                  <button
                    key={fl.index}
                    onClick={() => handleFloorChange(fl.index)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${isActive
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    {fl.label}
                  </button>
                );
              })}
            </div>

            {/* Chuyển đổi giữa Mô hình 3D và Bản vẽ 2D SVG: Khi ở chế độ 2D, hoàn toàn giải phóng 3D WebGL để chống lag tuyệt đối */}
            {(viewMode === '3d' || viewMode === 'sky') && (
              <div className="w-full h-full">
                <ParkingCanvas
                  focusSlot={focusSlot}
                  lotId={lotId}
                  floorId={currentFloor}
                  theme={theme}
                  ui="embedded"
                  isActive={true}
                  className="w-full h-full"
                  onSlotSelect={(slot) => {
                    if (!slot) {
                      setSelectedSpot(null);
                      return;
                    }
                    if (slot.floorIndex !== undefined) {
                      setCurrentFloor(slot.floorIndex);
                    }
                    const fName = isOutdoor
                      ? 'BÃI XE NĂNG LƯỢNG MẶT TRỜI (MẶT ĐẤT)'
                      : (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                    const rowLabel = isOutdoor ? '' : (slot.rowName || (slot.rowCode ? `Khu ${slot.rowCode}` : 'Khu A'));
                    setSelectedSpot({
                      id: slot.id,
                      floorName: fName,
                      zone: rowLabel,
                      pricePer90Min: '30.000 đ',
                      isNearElevator: slot.col <= 4,
                      status: slot.status,
                    });
                  }}
                />
              </div>
            )}

            {viewMode === '2d' && (
              <div className="w-full h-full">
                {isOutdoor ? (
                  <OutdoorParkingSVGMap
                    lotId={lotId}
                    floorId={currentFloor}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      setSelectedSpot({
                        id: slot.id,
                        floorName: 'Ngoài trời (Mặt đất)',
                        zone: slot.zoneName || slot.rowName || `Khu ${slot.zoneCode || ''}`,
                        pricePer90Min: slot.isEV ? '35.000 đ' : '30.000 đ',
                        isNearElevator: false,
                        status: slot.status,
                        vehicle: slot.vehicle,
                      });
                    }}
                  />
                ) : (
                  <ParkingSVGMap
                    lotId="lot-central"
                    floorId={currentFloor}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      const fName = (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                      const rowLabel = slot.rowName || (slot.rowCode ? `Khu ${slot.rowCode}` : 'Khu A');
                      setSelectedSpot({
                        id: slot.id,
                        floorName: fName,
                        zone: rowLabel,
                        pricePer90Min: '30.000 đ',
                        isNearElevator: slot.col <= 4,
                        status: slot.status,
                      });
                    }}
                  />
                )}
              </div>
            )}

          </div>

          {/* Dòng chú thích, hướng dẫn và thông tin slot được chọn bên dưới */}
          <MapLegend
            selectedSpot={selectedSpot}
            onConfirmSpot={(spotId) => handleBookSpot(spotId)}
            onClearSpot={() => {
              setSelectedSpot(null);
              bus.emit('slot:clear-selection');
            }}
          />
        </main>
      </div>

    </div>
  );
};

export default LotOverviewPage;
