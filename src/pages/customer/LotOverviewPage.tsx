import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useLocation, useParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import { type SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import NaviChatbot from '@/components/landing/NaviChatbot';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import { pickOptimalSpot } from '@/components/lot-detail/optimalSpot';
// @ts-ignore
import { generateBuildingSlots } from '@/three-engine/building/data/buildingConfig.js';
import { SignalRService } from '@/services/realtime/signalr.service';
import { STATUS_ENUM_TO_STRING, ParkingSpotService, ParkingFacilityInfoDto } from '@/services/api/parking-spot.service';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface LotOverviewPageProps {
  initialTab?: 'overview' | 'pricing';
}

export const LotOverviewPage: React.FC<LotOverviewPageProps> = ({ initialTab = 'overview' }) => {
  const { theme } = useThemeStore();
  const { lotId = 'lot-central' } = useParams<{ lotId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const isOutdoor = lotId === 'lot-outdoor' || lotId === 'lot-b' || lotId?.includes('outdoor');

  const [activeTab, setActiveTab] = useState<'overview' | 'pricing'>(initialTab);

  // Khi vào bất kỳ bãi nào, mặc định luôn hiển thị chế độ 2D trước tiên theo yêu cầu
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'sky'>(() => {
    const urlView = searchParams.get('view');
    if (urlView === '3d' || urlView === '2d' || urlView === 'sky') return urlView;
    if (location.pathname.endsWith('/map')) return '3d';
    return '2d';
  });

  // Mặc định: Nếu ở chế độ 2D -> xem tầng G / Mặt sân (0)
  const [currentFloor, setCurrentFloor] = useState<number | null>(0);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [facilityInfo, setFacilityInfo] = useState<ParkingFacilityInfoDto | null>(null);

  // Tải thông tin tổng quan bãi xe từ Database khi mount
  useEffect(() => {
    if (isOutdoor) {
      setFacilityInfo({
        id: 'lot-outdoor',
        code: 'LOT-OUTDOOR-B',
        name: 'Bãi xe ngoài trời B',
        address: 'Khuôn viên Công nghệ Cao, P. Long Thạnh Mỹ, TP. Thủ Đức',
        totalFloors: 1,
        totalCapacity: 200,
        availableSlots: 68,
        occupiedSlots: 108,
        reservedSlots: 24,
        maintenanceSlots: 0,
        width: 100,
        depth: 120,
        floorHeight: 4,
        imageUrl: '/lot-outdoor-b.jpg',
        floors: [
          {
            floorNumber: 0,
            name: 'Ngoài trời',
            totalSlots: 200,
            availableSlots: 68,
          },
        ],
      });
      return;
    }
    ParkingSpotService.getFacilityInfo().then((info) => {
      if (info) setFacilityInfo(info);
    });
  }, [isOutdoor]);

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
  const [selectedSpot, setSelectedSpot] = useState<SpotInfo | null>(null);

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
      // Tự động đồng bộ lại số liệu thống kê bãi xe từ Database khi có biến động slot (cho bãi trung tâm)
      if (!isOutdoor) {
        ParkingSpotService.getFacilityInfo().then((info) => {
          if (info) setFacilityInfo(info);
        });
      }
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
      } catch {}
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
      bus.emit('slot:clear-selection');
    } else if (mode === '2d' && currentFloor === null) {
      // Chuyển sang 2D: Mặc định chọn Tầng G nếu trước đó đang xem toàn cảnh 3D
      handleFloorChange(0);
    }
  }, [currentFloor, setSearchParams, isOutdoor]);

  const handleSelectOptimalSpot = async () => {
    if (isOutdoor) {
      alert('Bãi này chưa hỗ trợ gợi ý chỗ tối ưu.');
      return;
    }
    const best = pickOptimalSpot(generateBuildingSlots(), await ParkingSpotService.getSlots());
    if (!best) {
      alert('Hiện không còn chỗ trống phù hợp trong bãi.');
      return;
    }
    const { slot, isNearElevator } = best;
    handleFloorChange(slot.floorIndex);
    setSelectedSpot({
      id: slot.id,
      floorName: floorList.find((f) => f.index === slot.floorIndex)?.label ?? `Tầng ${slot.floorIndex}`,
      zone: slot.rowName ?? '',
      pricePer90Min: '30.000 đ',
      isNearElevator,
      status: 'available',
    });
    bus.emit('slot:select-by-id', slot.id);
  };

  const handleBookSpot = (spotId: string) => {
    alert(`Xác nhận giữ chỗ thành công cho ô: ${spotId}\nMã đặt chỗ: PK-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  const floorList = isOutdoor
    ? [{ index: 0, label: 'Ngoài trời' }]
    : [
        { index: 0, label: 'Tầng G' },
        { index: 1, label: 'Tầng F1' },
        { index: 2, label: 'Tầng F2' },
        { index: 3, label: 'Tầng thượng' },
      ];

  return (
    <div className="w-screen h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden font-['Be_Vietnam_Pro',sans-serif] select-none transition-colors">
      {/* 1. Header (Navbar chuẩn theo thiết kế SPACEIN) */}
      <LotDetailHeader />

      {/* 2. Main Center Split (Sidebar + Canvas luôn hiển thị trên màn hình chính) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar: Hiển thị nội dung theo Tab [Tổng quan] [Bảng giá] */}
        <LotDetailSidebar
          facilityInfo={facilityInfo}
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
            {/* Góc bên trái trên cùng trong map: Hiển thị còn bao nhiêu chỗ & nút mở rộng tòa nhà khi thu gọn */}
            <div className="absolute top-3.5 left-4 md:left-6 z-20 flex items-center gap-2">
              {isSidebarCollapsed && (
                <button
                  onClick={() => setIsSidebarCollapsed(false)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] hover:border-[var(--primary)] shadow-xl text-xs font-bold text-[var(--text-main)] hover:text-[var(--primary)] transition-all animate-in fade-in slide-in-from-left duration-200"
                  title="Mở rộng thông tin tòa nhà gửi xe"
                >
                  <ChevronRight size={15} className="text-[var(--primary)]" />
                  <span>Thông tin tòa nhà</span>
                </button>
              )}


            </div>

            {/* Floating Floor Selector at Top Right */}
            <div className="absolute top-3.5 right-4 md:right-6 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-x-auto max-w-[calc(100vw-32px)]">
              {viewMode !== '2d' && floorList.length > 1 && (
                <button
                  onClick={() => handleFloorChange(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${currentFloor === null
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
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${isActive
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
                        floorName: 'BÃI XE NĂNG LƯỢNG MẶT TRỜI (MẶT ĐẤT)',
                        zone: '',
                        pricePer90Min: '30.000 đ',
                        isNearElevator: false,
                        status: slot.status,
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

      <NaviChatbot />
    </div>
  );
};

export default LotOverviewPage;
