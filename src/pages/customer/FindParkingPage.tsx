import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  Mic,
  Check,
  SlidersHorizontal,
  ChevronDown,
  ArrowDownUp,
  Plus,
  Minus,
  Crosshair,
  Star,
  Zap,
  SquareParking,
  Umbrella,
  ShieldAlert,
  X,
  Radio,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';

interface ParkingLotSummary {
  id: string;
  name: string;
  distance: string;
  distanceMeters: number;
  availableSpots: number;
  totalSpots: number;
  priceDisplay: string;
  unitPrice: string;
  capacityText: string;
  openingHours: string;
  address: string;
  rating: number;
  thumbnail: string;
  routeId: string;
  xPercent: number;
  yPercent: number;
  hasCanopy: boolean;
  isOpen: boolean;
}

const PARKING_LOTS: ParkingLotSummary[] = [
  {
    id: 'lot-central',
    name: 'Bãi xe Nguyễn Huệ',
    distance: '600 m',
    distanceMeters: 600,
    availableSpots: 12,
    totalSpots: 120,
    priceDisplay: '30.000 đ/90 phút',
    unitPrice: '30.000 đ',
    capacityText: '120 ô',
    openingHours: '24/7',
    address: '68 Nguyễn Huệ, P. Bến Nghé, Quận 1',
    rating: 4.9,
    thumbnail: '/parking_cctv.jpg',
    routeId: 'lot-central',
    xPercent: 57,
    yPercent: 46,
    hasCanopy: true,
    isOpen: true,
  },
  {
    id: 'lot-outdoor',
    name: 'Bãi xe ngoài trời B',
    distance: '850 m',
    distanceMeters: 850,
    availableSpots: 68,
    totalSpots: 200,
    priceDisplay: '20.000 đ/giờ',
    unitPrice: '20.000 đ',
    capacityText: '200 ô',
    openingHours: '24/7',
    address: 'Khuôn viên Công nghệ Cao, P. Long Thạnh Mỹ, TP. Thủ Đức',
    rating: 4.9,
    thumbnail: '/lot-outdoor-b.jpg',
    routeId: 'lot-outdoor',
    xPercent: 50,
    yPercent: 68,
    hasCanopy: true,
    isOpen: true,
  },
];

// Các địa danh mốc mờ tăng chiều sâu không gian đô thị
const FAINT_LANDMARKS = [
  { id: 'vincom', name: 'Vincom Center', status: 'Đã đầy', x: 67, y: 38 },
  { id: 'saigon-square', name: 'Bãi Saigon Square', status: 'Đóng cửa', x: 44, y: 56 },
  { id: 'bitexco', name: 'Bitexco Garage', status: '28 chỗ', x: 52, y: 68 },
];

export const FindParkingPage: React.FC = () => {
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLotId, setSelectedLotId] = useState<string>('lot-central');
  const [filterOpenOnly, setFilterOpenOnly] = useState(true);
  const [filterAvailableOnly, setFilterAvailableOnly] = useState(true);
  const [filterCanopyOnly, setFilterCanopyOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'price' | 'available'>('distance');
  const [showStatusStandardsModal, setShowStatusStandardsModal] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [mapPan, setMapPan] = useState({ x: 0, y: 0 });

  const activeLot = PARKING_LOTS.find((lot) => lot.id === selectedLotId) || PARKING_LOTS[0];

  const handleZoom = (delta: number) => {
    setZoomLevel((prev) => Math.min(2.0, Math.max(0.7, +(prev + delta).toFixed(1))));
  };

  const handleResetMap = () => {
    setZoomLevel(1);
    setMapPan({ x: 0, y: 0 });
  };

  const handleNavigateToLot = (lot: ParkingLotSummary) => {
    navigate(`/lots/${lot.routeId}`);
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden font-['Be_Vietnam_Pro',sans-serif] select-none">
      {/* 1. Header dùng chung bắt buộc theo chuẩn quy chuẩn AGENTS.md */}
      <LotDetailHeader activeTab="find" />

      {/* 2. Main Workspace Split: Sidebar trái + Bản đồ tương tác phải */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* SIDEBAR TÌM KIẾM BÃI XE (BÊN TRÁI) */}
        <aside className="w-[380px] lg:w-[410px] shrink-0 h-full flex flex-col bg-[var(--bg-surface)] border-r border-[var(--border-main)] z-20 shadow-xl transition-all">
          {/* A. Search Input */}
          <div className="p-4 pb-2">
            <div className="relative flex items-center bg-[var(--bg-page)] border border-[var(--border-main)] focus-within:border-[var(--primary)] rounded-2xl px-3 py-2.5 transition-all shadow-inner">
              <MapPin size={17} className="text-[var(--primary)] shrink-0 mr-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bãi xe gần bạn"
                className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden font-medium"
              />
              <div className="flex items-center gap-2 pl-2 border-l border-[var(--border-main)] shrink-0">
                <button
                  type="button"
                  title="Tìm theo vị trí hiện tại"
                  className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors p-1"
                >
                  <Navigation size={15} />
                </button>
                <button
                  type="button"
                  title="Tìm kiếm bằng giọng nói"
                  className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors p-1"
                >
                  <Mic size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* B. Quick Filters Row 1 */}
          <div className="px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setFilterOpenOnly(!filterOpenOnly)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${filterOpenOnly
                  ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
            >
              <Check size={12} className={filterOpenOnly ? 'opacity-100' : 'opacity-40'} />
              <span>Đang mở</span>
            </button>

            <button
              onClick={() => setFilterAvailableOnly(!filterAvailableOnly)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${filterAvailableOnly
                  ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
            >
              <SquareParking size={13} className="text-[var(--primary)]" />
              <span>Còn chỗ</span>
            </button>

            <button
              onClick={() => setFilterCanopyOnly(!filterCanopyOnly)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${filterCanopyOnly
                  ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
            >
              <Umbrella size={13} />
              <span>Có mái che</span>
            </button>

            <button
              title="Bộ lọc nâng cao"
              className="p-1.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors shrink-0"
            >
              <SlidersHorizontal size={13} />
            </button>
          </div>

          {/* C. Secondary Filter Pills (Hàng 2) */}
          <div className="px-4 py-1.5">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-main)] text-xs text-[var(--text-muted)] overflow-x-auto no-scrollbar font-['JetBrains_Mono',monospace]">
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--status-avail)] font-bold shrink-0">
                <span className="size-1.5 rounded-full bg-[var(--status-avail)] animate-pulse" />
                Đang...
              </span>
              <span className="px-1.5 shrink-0 text-[var(--text-main)]">Nguyễn ...</span>
              <span className="px-1.5 shrink-0">1 h 45 min</span>
              <span className="px-1.5 shrink-0 text-[var(--text-main)]">40.000 đ</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--bg-surface-2)] font-bold text-[var(--text-muted)] shrink-0">+2</span>
              <ChevronDown size={13} className="shrink-0 ml-auto mr-1 text-[var(--text-muted)]" />
            </div>
          </div>

          {/* D. Section Title: "Gần bạn" + Count + Sort */}
          <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-[var(--border-main)]">
            <div className="flex items-baseline gap-2">
              <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Gần bạn</h2>
              <span className="text-xs text-[var(--text-muted)] font-medium">2 bãi xe</span>
            </div>

            <div className="flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer font-medium">
              <span>Khoảng cách</span>
              <ArrowDownUp size={12} className="text-[var(--primary)]" />
            </div>
          </div>

          {/* E. List of 2 Parking Lots (Duy nhất 2 bãi theo yêu cầu người dùng) */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {PARKING_LOTS.map((lot) => {
              const isSelected = lot.id === selectedLotId;
              return (
                <div
                  key={lot.id}
                  onClick={() => setSelectedLotId(lot.id)}
                  className={`p-3.5 rounded-2xl cursor-pointer transition-all border ${isSelected
                      ? 'bg-[var(--bg-page)]/90 border-[var(--primary)] shadow-md shadow-[var(--primary)]/5 ring-1 ring-[var(--primary)]/30'
                      : 'bg-[var(--bg-surface-2)]/60 border-[var(--border-main)] hover:border-[var(--text-muted)]/40 hover:bg-[var(--bg-surface-2)]'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <h3 className="text-sm font-bold text-[var(--text-main)] tracking-tight">
                      {lot.name}
                    </h3>
                    <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--text-muted)] shrink-0">
                      {lot.distance}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--status-avail)]">
                      <span className="size-2 rounded-full bg-[var(--status-avail)] shadow-xs shadow-[var(--status-avail)]/50" />
                      <span>{lot.availableSpots} chỗ trống</span>
                    </div>
                    <span className="font-medium text-[var(--text-muted)] font-['JetBrains_Mono',monospace]">
                      {lot.priceDisplay}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>


        </aside>

        {/* BẢN ĐỒ TƯƠNG TÁC SỐ (BÊN PHẢI) */}
        <main className="flex-1 relative h-full bg-[#080d0c] overflow-hidden flex flex-col">
          {/* Top-Right Control Buttons */}
          <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-3 pointer-events-auto">
            {/* Nút Quy chuẩn 4 trạng thái */}
            <button
              onClick={() => setShowStatusStandardsModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] hover:border-[var(--primary)] text-xs font-bold text-[var(--text-main)] shadow-xl transition-all hover:scale-105 active:scale-95"
            >
              <SlidersHorizontal size={14} className="text-[var(--primary)]" />
              <span>Quy chuẩn 4 trạng thái</span>
            </button>

            {/* Nhóm nút Zoom + Vị trí */}
            <div className="flex flex-col rounded-xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-hidden divide-y divide-[var(--border-main)]">
              <button
                onClick={() => handleZoom(0.15)}
                title="Phóng to"
                className="p-2.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors"
              >
                <Plus size={16} />
              </button>
              <button
                onClick={() => handleZoom(-0.15)}
                title="Thu nhỏ"
                className="p-2.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors"
              >
                <Minus size={16} />
              </button>
              <button
                onClick={handleResetMap}
                title="Định vị tâm bản đồ"
                className="p-2.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-2)] transition-colors"
              >
                <Crosshair size={16} />
              </button>
            </div>
          </div>

          {/* Interactive Digital Map Canvas & Markers */}
          <div
            className="flex-1 relative w-full h-full overflow-hidden cursor-grab active:cursor-grabbing"
            style={{
              transform: `scale(${zoomLevel}) translate(${mapPan.x}px, ${mapPan.y}px)`,
              transformOrigin: 'center center',
              transition: 'transform 200ms ease-out',
            }}
          >
            {/* SVG Dark City Grid & Radar Lines */}
            <svg
              className="absolute inset-0 w-full h-full opacity-60 pointer-events-none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <radialGradient id="satelliteGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#00e575" stopOpacity="0.12" />
                  <stop offset="60%" stopColor="#00e575" stopOpacity="0.02" />
                  <stop offset="100%" stopColor="transparent" stopOpacity="0" />
                </radialGradient>
                <pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255, 255, 255, 0.04)" strokeWidth="0.8" />
                </pattern>
              </defs>

              {/* Grid Background */}
              <rect width="100%" height="100%" fill="url(#gridPattern)" />

              {/* Ambient Radar Rings */}
              <circle cx="55%" cy="50%" r="180" fill="none" stroke="rgba(0, 229, 117, 0.08)" strokeDasharray="4 6" />
              <circle cx="55%" cy="50%" r="320" fill="none" stroke="rgba(0, 229, 117, 0.05)" />

              {/* Road Network Vectors */}
              <path
                d="M 120 180 Q 400 240 680 340 T 1100 480"
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth="4"
              />
              <path
                d="M 520 80 L 580 720"
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth="5"
              />
              <path
                d="M 280 440 L 980 390"
                fill="none"
                stroke="rgba(0, 229, 117, 0.12)"
                strokeWidth="3"
                strokeDasharray="6 8"
              />
            </svg>

            {/* Faint Reference Landmarks */}
            {FAINT_LANDMARKS.map((landmark) => (
              <div
                key={landmark.id}
                className="absolute transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-[11px] text-slate-400 opacity-60 hover:opacity-100 transition-opacity pointer-events-none select-none"
                style={{ left: `${landmark.x}%`, top: `${landmark.y}%` }}
              >
                <span className="size-1.5 rounded-full bg-slate-500" />
                <span className="font-medium">{landmark.name}</span>
                <span className="text-[10px] text-slate-500 font-['JetBrains_Mono',monospace]">{landmark.status}</span>
              </div>
            ))}

            {/* PRIMARY INTERACTIVE LOT MARKERS */}
            {PARKING_LOTS.map((lot) => {
              const isSelected = lot.id === selectedLotId;
              return (
                <div
                  key={lot.id}
                  onClick={() => setSelectedLotId(lot.id)}
                  className={`absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer z-10 transition-transform duration-300 ${isSelected ? 'scale-110 z-20' : 'hover:scale-105'
                    }`}
                  style={{ left: `${lot.xPercent}%`, top: `${lot.yPercent}%` }}
                >
                  {/* Glowing Aura Effect when Selected */}
                  {isSelected && (
                    <div className="absolute -inset-6 rounded-full bg-[var(--primary)]/25 blur-xl animate-pulse pointer-events-none" />
                  )}

                  {/* Marker Pill */}
                  <div
                    className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border shadow-2xl backdrop-blur-md transition-all ${isSelected
                        ? 'bg-[#0f1715]/95 border-[var(--primary)] text-[var(--primary)] shadow-[0_0_25px_rgba(0,229,117,0.45)]'
                        : 'bg-[#151c1a]/80 border-[var(--border-main)] text-[var(--text-main)] hover:border-[var(--primary)]/60'
                      }`}
                  >
                    <span
                      className={`size-2 rounded-full ${isSelected ? 'bg-[var(--primary)] shadow-xs shadow-[var(--primary)]' : 'bg-[var(--status-avail)]'
                        }`}
                    />
                    <span className="text-xs font-bold whitespace-nowrap">{lot.name}</span>
                    <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--status-avail)] font-semibold ml-0.5">
                      {lot.availableSpots} chỗ
                    </span>
                  </div>

                  {/* Diamond Pointer Pin underneath */}
                  {isSelected && (
                    <div className="w-0 h-0 mx-auto border-x-6 border-x-transparent border-t-8 border-t-[var(--primary)] filter drop-shadow-[0_2px_4px_rgba(0,229,117,0.5)] transform -translate-y-0.5" />
                  )}
                </div>
              );
            })}
          </div>

          {/* FLOATING PREVIEW CARD (GÓC DƯỚI BÊN PHẢI) */}
          <div className="absolute bottom-6 right-6 z-30 w-[360px] md:w-[390px] p-4 rounded-3xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[var(--border-main)] shadow-2xl flex flex-col gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {/* Header: Thumbnail + Tên bãi + Địa chỉ */}
            <div className="flex gap-3 items-center">
              {/* Thumbnail with Rating Badge */}
              <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-[var(--bg-surface-2)] shrink-0 border border-[var(--border-main)]">
                <img
                  src={activeLot.thumbnail}
                  alt={activeLot.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-1 left-1 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-[10px] font-bold text-amber-400">
                  <Star size={10} className="fill-amber-400 text-amber-400" />
                  <span>{activeLot.rating}</span>
                </div>
              </div>

              {/* Lot Details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--status-avail)]">
                    <span className="size-1.5 rounded-full bg-[var(--status-avail)]" />
                    <span>{activeLot.availableSpots} chỗ khả dụng</span>
                  </div>
                  <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--text-muted)] font-medium">
                    {activeLot.distance}
                  </span>
                </div>

                <h3 className="text-base font-extrabold text-[var(--text-main)] truncate tracking-tight">
                  {activeLot.name}
                </h3>

                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {activeLot.address}
                </p>
              </div>
            </div>

            {/* 3 Metric Columns: Đơn giá | Sức chứa | Giờ mở */}
            <div className="grid grid-cols-3 divide-x divide-[var(--border-main)] py-2 px-1 rounded-2xl bg-[var(--bg-page)]/60 border border-[var(--border-main)]/50 text-center font-['JetBrains_Mono',monospace]">
              <div className="px-1">
                <div className="text-[10px] text-[var(--text-muted)] font-sans uppercase font-medium">Đơn giá</div>
                <div className="text-xs font-bold text-[var(--text-main)] mt-0.5 truncate">{activeLot.unitPrice}</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] text-[var(--text-muted)] font-sans uppercase font-medium">Sức chứa</div>
                <div className="text-xs font-bold text-[var(--text-main)] mt-0.5 truncate">{activeLot.capacityText}</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] text-[var(--text-muted)] font-sans uppercase font-medium">Giờ mở</div>
                <div className="text-xs font-bold text-[var(--text-main)] mt-0.5 truncate">{activeLot.openingHours}</div>
              </div>
            </div>

            {/* CTA Button: Xem chi tiết & Đặt chỗ */}
            <button
              onClick={() => handleNavigateToLot(activeLot)}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm tracking-wide shadow-lg shadow-[var(--primary)]/20 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Zap size={16} className="fill-current" />
              <span>Xem chi tiết & Đặt chỗ</span>
            </button>
          </div>
        </main>
      </div>

      {/* MODAL QUY CHUẨN 4 TRẠNG THÁI */}
      {showStatusStandardsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowStatusStandardsModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-2 mb-4">
              <div className="size-8 rounded-xl bg-[var(--primary)]/15 flex items-center justify-center text-[var(--primary)]">
                <Radio size={18} />
              </div>
              <h3 className="text-base font-bold text-[var(--text-main)]">
                Quy chuẩn 4 trạng thái chỗ đỗ
              </h3>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed mb-4">
              Hệ thống SPACEIN số hóa trạng thái thời gian thực dựa trên cảm biến siêu âm & camera AI theo 4 quy chuẩn màu sắc:
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                <div className="flex items-center gap-3">
                  <span className="size-3 rounded-full bg-[var(--status-avail)] shadow-xs shadow-[var(--status-avail)]" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-main)]">Còn trống (Available)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Ô đỗ xe sẵn sàng tiếp nhận phương tiện</div>
                  </div>
                </div>
                <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--status-avail)] font-semibold">Sẵn sàng</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                <div className="flex items-center gap-3">
                  <span className="size-3 rounded-full bg-[var(--status-occ)] shadow-xs shadow-[var(--status-occ)]" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-main)]">Đang đỗ (Occupied)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Xe đang đỗ trong ô có biển số nhận diện</div>
                  </div>
                </div>
                <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--status-occ)] font-semibold">Đã có xe</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                <div className="flex items-center gap-3">
                  <span className="size-3 rounded-full bg-[var(--status-res)] shadow-xs shadow-[var(--status-res)]" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-main)]">Đã đặt (Reserved)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Khách đã đặt trước và đang trên đường tới</div>
                  </div>
                </div>
                <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--status-res)] font-semibold">Giữ chỗ</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                <div className="flex items-center gap-3">
                  <span className="size-3 rounded-full bg-[var(--status-maint)]" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-main)]">Bảo trì (Maintenance)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Khu vực ô đỗ đang sửa chữa hoặc khử khuẩn</div>
                  </div>
                </div>
                <span className="text-xs font-['JetBrains_Mono',monospace] text-[var(--status-maint)] font-semibold">Tạm khóa</span>
              </div>
            </div>

            <button
              onClick={() => setShowStatusStandardsModal(false)}
              className="w-full mt-5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--border-main)] text-xs font-bold text-[var(--text-main)] transition-colors"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FindParkingPage;
