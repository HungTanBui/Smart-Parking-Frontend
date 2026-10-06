import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useThemeStore } from '@/stores/useThemeStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import TestScenarioBar, { ScenarioType } from '@/components/lot-detail/TestScenarioBar';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import SelectedSpotCard, { SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import LotDetailFooter from '@/components/lot-detail/LotDetailFooter';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { Clock, ShieldCheck, Compass, CreditCard, ChevronRight } from 'lucide-react';

interface LotOverviewPageProps {
  initialTab?: 'overview' | 'map' | 'pricing';
}

export const LotOverviewPage: React.FC<LotOverviewPageProps> = ({ initialTab = 'map' }) => {
  const { lotId } = useParams<{ lotId: string }>();
  const navigate = useNavigate();
  const { theme } = useThemeStore();

  const [activeTab, setActiveTab] = useState<'overview' | 'map' | 'pricing'>(initialTab);
  const [currentScenario, setCurrentScenario] = useState<ScenarioType>('default');
  const [currentFloor, setCurrentFloor] = useState<number | null>(null); // Default all floors (overview)
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  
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
    if (tab === 'map') {
      navigate(`/lots/${lotId || 'lot-central'}/map`, { replace: true });
    } else {
      navigate(`/lots/${lotId || 'lot-central'}`, { replace: true });
    }
  };

  const handleFloorChange = (floorIndex: number | null) => {
    setCurrentFloor(floorIndex);
    bus.emit('ui:isolate-floor', floorIndex);
  };

  const handleSelectOptimalSpot = () => {
    const optimalSpot: SpotInfo = {
      id: 'F1-A-012',
      floorName: 'Tầng F1',
      zone: 'Khu A',
      distanceToLift: 'Cách thang máy 12m',
      pricePer90Min: '30.000 đ',
      isNearElevator: true,
      status: 'available',
    };
    setSelectedSpot(optimalSpot);
    handleFloorChange(1); // F1
    bus.emit('camera:preset', 'isometric');
  };

  const handleBookSpot = (spotId: string) => {
    alert(`Xác nhận giữ chỗ thành công cho ô: ${spotId}\nMã đặt chỗ: PK-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  const floorNames = ['Tầng G', 'Tầng F1', 'Tầng F2', 'Rooftop'];

  return (
    <div className="w-screen h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden font-sans select-none transition-colors">
      {/* 1. Header (Navbar) */}
      <LotDetailHeader
        lotName="Tòa nhà Nguyễn Huệ Plaza"
        activeTab={activeTab}
        onTabChange={handleTabChange}
        availableCount={currentScenario === 'all_full' ? 0 : 48}
      />

      {/* 2. Scenario Testing Bar */}
      <TestScenarioBar
        currentScenario={currentScenario}
        onScenarioChange={(sc) => {
          setCurrentScenario(sc);
          if (sc === 'b1_full') {
            handleFloorChange(1); // Switch to F1
          } else if (sc === 'debt_warning') {
            alert('Thông báo: Biển số xe có 1 khoản phí đỗ quá hạn 45.000đ từ ngày 02/10. Vui lòng thanh toán tại quầy hoặc ứng dụng.');
          }
        }}
      />

      {/* 3. Main Center Split (Sidebar + Canvas / Content) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar */}
        <LotDetailSidebar
          selectedSpotId={selectedSpot?.id || 'Chưa chọn'}
          onBookSpot={handleBookSpot}
          activeTab={activeTab}
          onTabChange={handleTabChange}
        />

        {/* Center / Right Content */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-[var(--bg-page)]">
          {activeTab === 'map' && (
            <>
              {/* Toolbar */}
              <MapToolbar
                currentFloor={currentFloor}
                onFloorChange={handleFloorChange}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onSelectOptimalSpot={handleSelectOptimalSpot}
              />

              {/* 3D Canvas Area */}
              <div className="flex-1 relative w-full h-full overflow-hidden bg-[var(--scene-bg)]">
                <ParkingCanvas
                  lotId={lotId || 'lot-central'}
                  floorId={currentFloor}
                  theme={theme}
                  ui="embedded"
                  className="w-full h-full"
                  onSlotSelect={(slot) => {
                    if (!slot) return;
                    setSelectedSpot({
                      id: slot.label || slot.id,
                      floorName: floorNames[slot.floorIndex] || `Tầng ${slot.floorIndex}`,
                      zone: `Khu ${slot.label?.charAt(0) || 'A'}`,
                      distanceToLift: 'Cách thang máy 14m',
                      pricePer90Min: '30.000 đ',
                      isNearElevator: true,
                      status: slot.status,
                    });
                  }}
                />

                {/* Floating Selected Spot Card */}
                {selectedSpot && (
                  <SelectedSpotCard
                    spot={selectedSpot}
                    onClose={() => setSelectedSpot(null)}
                    onConfirm={(spot) => handleBookSpot(spot.id)}
                    onChangeSpot={() => {
                      setSelectedSpot({
                        id: 'F1-B-008',
                        floorName: 'Tầng F1',
                        zone: 'Khu B',
                        distanceToLift: 'Cách sảnh 20m',
                        pricePer90Min: '30.000 đ',
                        isNearElevator: false,
                        status: 'available',
                      });
                    }}
                  />
                )}
              </div>

              {/* Bottom Legend */}
              <MapLegend />
            </>
          )}

          {activeTab === 'overview' && (
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
              <div className="max-w-4xl mx-auto space-y-6">
                <div>
                  <h2 className="text-2xl font-black text-[var(--text-main)] mb-1">
                    Tổng Quan Bãi Xe & Tiện Ích
                  </h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Hệ thống kiểm soát đỗ xe thông minh tự động hóa 100% bằng trí tuệ nhân tạo (AI Computer Vision).
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-2">
                    <ShieldCheck className="text-[var(--primary)]" size={24} />
                    <h3 className="font-bold text-base">An Ninh 24/7</h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Camera AI giám sát liên tục từng vị trí đỗ, cảnh báo va quẹt và nhận dạng biển số tự động.
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-2">
                    <Compass className="text-[var(--primary)]" size={24} />
                    <h3 className="font-bold text-base">Chỉ Dẫn Thông Minh</h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Bảng điện tử LED điều hướng từng tầng: G, F1, F2 và Rooftop giúp tìm chỗ đỗ nhanh dưới 2 phút.
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-2">
                    <Clock className="text-[var(--primary)]" size={24} />
                    <h3 className="font-bold text-base">Check-in Không Dừng</h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Barie tự động nâng trong 0.8 giây khi xe tiến vào cổng nhờ công nghệ nhận diện biển số đa góc.
                    </p>
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-accent)] flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--text-main)] mb-1">
                      Bạn muốn chọn vị trí đỗ chính xác?
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Mở sơ đồ 3D tương tác để kiểm tra tầng (G, F1, F2, Rooftop), khoảng cách tới thang máy và tình trạng ô đỗ.
                    </p>
                  </div>
                  <button
                    onClick={() => handleTabChange('map')}
                    className="px-5 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black dark:text-[#0b140e] font-bold text-sm flex items-center gap-2 whitespace-nowrap shadow-md shadow-[var(--primary-glow)]"
                  >
                    Mở Sơ đồ 3D ngay
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
              <div className="max-w-4xl mx-auto space-y-6">
                <div>
                  <h2 className="text-2xl font-black text-[var(--text-main)] mb-1">
                    Biểu Phí Giữ Xe & Dịch Vụ
                  </h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Áp dụng niêm yết theo quy định Sở GTVT TP. Hồ Chí Minh năm 2025.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-3">
                    <div className="flex items-center gap-2 text-[var(--primary)] font-bold text-base">
                      <CreditCard size={20} />
                      Vé Lượt (Khách Vãng Lai)
                    </div>
                    <ul className="space-y-2 text-xs">
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">2 giờ đầu tiên:</span>
                        <span className="font-bold">30.000 đ</span>
                      </li>
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">Mỗi giờ tiếp theo:</span>
                        <span className="font-bold">15.000 đ/giờ</span>
                      </li>
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">Gửi qua đêm (22h - 6h):</span>
                        <span className="font-bold">100.000 đ/đêm</span>
                      </li>
                    </ul>
                  </div>

                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-3">
                    <div className="flex items-center gap-2 text-[var(--primary)] font-bold text-base">
                      <CreditCard size={20} />
                      Vé Tháng (Thẻ Cư Dân & Nhân Viên)
                    </div>
                    <ul className="space-y-2 text-xs">
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">Ô tô cố định:</span>
                        <span className="font-bold">2.200.000 đ/tháng</span>
                      </li>
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">Ô tô linh hoạt:</span>
                        <span className="font-bold">1.800.000 đ/tháng</span>
                      </li>
                      <li className="flex justify-between py-1 border-b border-[var(--border-main)]">
                        <span className="text-[var(--text-muted)]">Miễn phí phí gửi xe:</span>
                        <span className="font-bold">24/7 không giới hạn</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 4. Footer */}
      <LotDetailFooter />
    </div>
  );
};

export default LotOverviewPage;
