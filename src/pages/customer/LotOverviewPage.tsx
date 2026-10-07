import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import SelectedSpotCard, { SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

interface LotOverviewPageProps {
  initialTab?: 'overview' | 'map' | 'pricing';
}

export const LotOverviewPage: React.FC<LotOverviewPageProps> = ({ initialTab = 'map' }) => {
  const navigate = useNavigate();
  const { theme } = useThemeStore();

  const [activeTab, setActiveTab] = useState<'overview' | 'map' | 'pricing'>(initialTab);
  const [currentFloor, setCurrentFloor] = useState<number | null>(null); // Default all floors (overview)
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'sky'>('3d');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Khi hoàn thành chuyển động thu gọn/mở rộng sidebar, cập nhật resize 1 lần để Three.js căn nét tuyệt đối
  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 310);
    return () => clearTimeout(timer);
  }, [isSidebarCollapsed]);

  // Currently selected spot
  const [selectedSpot, setSelectedSpot] = useState<SpotInfo | null>({
    id: 'F1-A-012',
    floorName: 'Tầng F1',
    zone: 'Khu A',
    distanceToLift: 'Cách thang máy 15m',
    pricePer90Min: '30.000 đ',
    isNearElevator: true,
    status: 'available',
  });

  const handleTabChange = (tab: 'overview' | 'map' | 'pricing') => {
    setActiveTab(tab);
  };

  React.useEffect(() => {
    const unsubReqStart = bus.on('tour:request-start', () => {
      handleFloorChange(null);
      setViewMode('3d');
    });
    const unsubStart = bus.on('tour:started', () => {
      handleFloorChange(null);
      setViewMode('3d');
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

  const handleFloorChange = (floorIndex: number | null) => {
    setCurrentFloor(floorIndex);
    bus.emit('ui:isolate-floor', floorIndex);
  };

  const handleSelectOptimalSpot = () => {
    const optimalSlot = {
      id: '1-CA03',
      floorIndex: 1,
      floorName: 'Tầng F1',
      rowCode: 'CA',
      rowName: 'Dãy giữa Bắc',
      position: { x: -21.3, y: 0.02, z: -2.8 },
      rotationY: Math.PI,
      status: 'available',
      col: 3,
    };
    handleFloorChange(1);
    setSelectedSpot({
      id: '1-CA03',
      floorName: 'Tầng F1',
      zone: 'Dãy giữa Bắc (CA)',
      distanceToLift: 'Cách thang máy 10m',
      pricePer90Min: '30.000 đ',
      isNearElevator: true,
      status: 'available',
    });
    bus.emit('slot:select-by-id', '1-CA03');
  };

  const handleBookSpot = (spotId: string) => {
    alert(`Xác nhận giữ chỗ thành công cho ô: ${spotId}\nMã đặt chỗ: PK-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  const floorList = [
    { index: 0, label: 'Tầng G' },
    { index: 1, label: 'Tầng F1' },
    { index: 2, label: 'Tầng F2' },
    { index: 3, label: 'Rooftop' },
  ];

  return (
    <div className="w-screen h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden font-sans select-none transition-colors">
      {/* 1. Header (Navbar chuẩn theo thiết kế Smart Parking) */}
      <LotDetailHeader />

      {/* 2. Main Center Split (Sidebar + Canvas luôn hiển thị trên màn hình chính) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar: Hiển thị nội dung theo Tab [Tổng quan] [Sơ đồ chỗ] [Bảng giá] */}
        <LotDetailSidebar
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
            onViewModeChange={(mode) => {
              setViewMode(mode);
              if (mode === '2d') {
                if (currentFloor === null) {
                  handleFloorChange(0); // Mặc định về Tầng G khi chuyển sang 2D
                }
              } else if (mode === '3d') {
                handleFloorChange(null); // Luôn reset về trạng thái full tầng khi bấm nút 3D!
              }
            }}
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

              {/* Badge góc trái trên cùng của map hiển thị số chỗ còn lại */}
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl text-xs font-bold text-[var(--text-main)]">
                <span className="w-2 h-2 rounded-full bg-[#00E575] animate-pulse shrink-0" />
                <span>Còn <strong className="text-[#00E575] font-black text-sm">48</strong> chỗ trống</span>
              </div>
            </div>

            {/* Floating Floor Selector at Top Right */}
            <div className="absolute top-3.5 right-4 md:right-6 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-x-auto max-w-[calc(100vw-32px)]">
              {viewMode !== '2d' && floorList.length > 1 && (
                <button
                  onClick={() => handleFloorChange(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    currentFloor === null
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  Tất cả tầng
                </button>
              )}
              {floorList.map((fl) => {
                const isActive = currentFloor === fl.index;
                return (
                  <button
                    key={fl.index}
                    onClick={() => handleFloorChange(fl.index)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {fl.label}
                  </button>
                );
              })}
            </div>

            {/* Chuyển đổi giữa Mô hình 3D và Bản vẽ 2D SVG */}
            {viewMode === '3d' ? (
              <ParkingCanvas
                lotId="lot-central"
                floorId={currentFloor}
                theme={theme}
                ui="embedded"
                className="w-full h-full"
                onSlotSelect={(slot) => {
                  if (!slot) return;
                  if (slot.floorIndex !== undefined) {
                    setCurrentFloor(slot.floorIndex);
                  }
                  const fName = (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                  const rowLabel = slot.rowName ? `${slot.rowName} (${slot.rowCode})` : (slot.rowCode ? `Khu ${slot.rowCode}` : 'Khu A');
                  setSelectedSpot({
                    id: slot.id,
                    floorName: fName,
                    zone: rowLabel,
                    distanceToLift: slot.col <= 4 ? 'Cách thang máy 10m' : 'Cách thang máy 22m',
                    pricePer90Min: '30.000 đ',
                    isNearElevator: slot.col <= 4,
                    status: slot.status,
                  });
                }}
              />
            ) : (
              <ParkingSVGMap 
                lotId="lot-central"
                floorId={currentFloor}
                className="w-full h-full"
                onSlotSelect={(slot) => {
                  if (!slot) return;
                  const fName = (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                  const rowLabel = slot.rowName ? `${slot.rowName} (${slot.rowCode})` : (slot.rowCode ? `Khu ${slot.rowCode}` : 'Khu A');
                  setSelectedSpot({
                    id: slot.id,
                    floorName: fName,
                    zone: rowLabel,
                    distanceToLift: slot.col <= 4 ? 'Cách thang máy 10m' : 'Cách thang máy 22m',
                    pricePer90Min: '30.000 đ',
                    isNearElevator: slot.col <= 4,
                    status: slot.status,
                  });
                }}
              />
            )}

            {/* Floating Selected Spot Card */}
            {selectedSpot && (
              <SelectedSpotCard
                spot={selectedSpot}
                onClose={() => {
                  setSelectedSpot(null);
                  bus.emit('slot:clear-selection');
                }}
                onConfirm={(spot) => handleBookSpot(spot.id)}
                onChangeSpot={() => {
                  setSelectedSpot(null);
                  bus.emit('slot:clear-selection');
                }}
              />
            )}
          </div>

          {/* Bottom Legend */}
          <MapLegend />
        </main>
      </div>
    </div>
  );
};

export default LotOverviewPage;
