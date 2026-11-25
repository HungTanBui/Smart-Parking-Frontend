import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Car,
  ShieldCheck,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Star,
  Camera,
  Maximize2,
  X,
  Clock,
  Navigation,
  Bookmark,
  Share2,
  Phone,
  CreditCard,
  Layers,
  Shuffle,
  AlertCircle,
} from 'lucide-react';
import { ParkingFacilityInfoDto, ParkingFloorSummaryDto } from '@/services/api/parking-spot.service';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { NavigationService } from '@/services/api/navigation.service';
import { useUserStore } from '@/stores/useUserStore';

interface LotDetailSidebarProps {
  selectedSpotId?: string;
  onBookSpot?: (spotId: string) => void;
  onBookRandomSpot?: () => void;
  monthlyBookingPath?: string;
  activeTab: 'overview' | 'pricing';
  onTabChange: (tab: 'overview' | 'pricing') => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  facilityInfo?: ParkingFacilityInfoDto | null;
  /** Current lot pricing loaded from Parking API; null indicates unavailable. */
  pricing?: LotPricingPolicy | null;
  onBack?: () => void;
  isStaff?: boolean;
  isGuest?: boolean;
  /** Time-filtered slot availability summary when the map time filter is active. */
  filteredAvailability?: {
    availableCount: number;
    totalCapacity: number;
    windowLabel: string;
  } | null;
}

export const LotDetailSidebar: React.FC<LotDetailSidebarProps> = ({
  selectedSpotId = 'Chưa chọn',
  onBookSpot,
  onBookRandomSpot,
  monthlyBookingPath,
  activeTab,
  onTabChange,
  isCollapsed = false,
  onToggleCollapse,
  facilityInfo,
  pricing,
  onBack,
  isStaff = false,
  isGuest: isGuestProp,
  filteredAvailability = null,
}) => {
  const userRole = useUserStore((s) => s.role);
  const isLoggedIn = useUserStore((s) => s.isLoggedIn);
  const isGuest = isGuestProp !== undefined ? isGuestProp : (isLoggedIn ? userRole === 'guest' : false);
  const pricingUnavailable = pricing === null;
  const graceMinutes = pricing?.graceMinutes ?? 15;
  const firstBlockMinutes = pricing?.firstBlockMinutes ?? 90;
  const firstBlockPrice = pricing?.firstBlockPrice ?? 30000;
  const hourlyPrice = pricing?.hourlyPrice ?? 10000;
  const extendedBlockHours = Math.max(1, Math.round((pricing?.extendedBlockMinutes ?? 720) / 60));
  const extendedBlockPrice = pricing?.extendedBlockPrice ?? 75000;
  const monthlyFee = pricing
    ? pricing.monthlyFee > 0
      ? pricing.monthlyFee
      : null
    : pricing === undefined
      ? 1600000
      : null;
  const isEffectiveStaff = isStaff || userRole === 'staff' || (typeof window !== 'undefined' && window.location.pathname.includes('/staff'));
  const isLoadingFacility = !facilityInfo;
  const lotName = facilityInfo?.name || '';
  const lotAddress = facilityInfo?.address || '';
  const isDiagonal =
    lotName.includes('ngoài trời D') ||
    lotName.toLowerCase().includes('diagonal') ||
    facilityInfo?.code === 'lot-diagonal' ||
    facilityInfo?.code === 'lot-d';
  const isUnderground =
    lotName.includes('ngầm') ||
    lotName.endsWith(' C') ||
    lotName.toLowerCase().includes('underground') ||
    facilityInfo?.code === 'lot-underground' ||
    facilityInfo?.code === 'lot-c';
  const isOutdoor =
    !isDiagonal &&
    (lotName.includes('ngoài trời') ||
      lotName.endsWith(' B') ||
      lotName.toLowerCase().includes('outdoor') ||
      facilityInfo?.code === 'lot-outdoor');
  const isCentral =
    !isDiagonal &&
    !isUnderground &&
    !isOutdoor &&
    Boolean(
      facilityInfo &&
        (facilityInfo.code === 'bai-xe-nguyen-hue' ||
          facilityInfo.code === 'lot-central' ||
          facilityInfo.code === 'lot-a' ||
          lotName.includes('nhiều tầng'))
    );
  const totalCapacity = facilityInfo?.totalCapacity ?? 0;
  const availableSlots = facilityInfo?.availableSlots ?? 0;
  const occupiedSlots = facilityInfo?.occupiedSlots ?? 0;
  const reservedSlots = facilityInfo?.reservedSlots ?? 0;
  const maintenanceSlots = facilityInfo?.maintenanceSlots ?? 0;
  const totalFloors = facilityInfo?.totalFloors ?? 0;
  const width = facilityInfo?.width ?? 0;
  const depth = facilityInfo?.depth ?? 0;
  const floorHeight = facilityInfo?.floorHeight ?? 0;
  const lotImage =
    facilityInfo?.imageUrl ||
    (isDiagonal
      ? '/lot-outdoor-d.jpg'
      : isUnderground
        ? '/lot-underground.jpg'
        : isOutdoor
          ? '/lot-outdoor-b.jpg'
          : isCentral
            ? '/parking_cctv.jpg'
            : '');
  const rating = facilityInfo?.rating ?? 5.0;
  const reviewCount = facilityInfo?.reviewCount ?? 0;
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const hasVisibleImage = Boolean(lotImage && failedImageUrl !== lotImage);
  const [isSaved, setIsSaved] = useState(false);
  const [isCopiedShare, setIsCopiedShare] = useState(false);
  const [isFloorsExpanded, setIsFloorsExpanded] = useState(true);

  const floors: ParkingFloorSummaryDto[] = facilityInfo?.floors && facilityInfo.floors.length > 0
    ? facilityInfo.floors
    : [];

  // Tính tỷ lệ phần trăm các trạng thái
  const availPercent = totalCapacity > 0 ? Math.round((availableSlots / totalCapacity) * 100) : 0;
  const occPercent = totalCapacity > 0 ? Math.round((occupiedSlots / totalCapacity) * 100) : 0;
  const resPercent = totalCapacity > 0 ? Math.round((reservedSlots / totalCapacity) * 100) : 0;
  const maintPercent = totalCapacity > 0 ? Math.round((maintenanceSlots / totalCapacity) * 100) : 0;

  return (
    <>
      {/* Mobile Drawer Backdrop when open */}
      {!isCollapsed && (
        <div
          onClick={onToggleCollapse}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      <div
        className={`${
          isCollapsed
            ? 'hidden lg:flex'
            : 'fixed inset-x-0 bottom-15 lg:bottom-0 top-15 z-50 flex flex-col justify-end lg:static lg:inset-auto'
        } lg:relative lg:h-full lg:shrink-0 lg:flex lg:z-30`}
      >
        <aside
          className={`h-full flex flex-col bg-[var(--bg-surface)] shrink-0 select-none overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[width,opacity] ${
            isCollapsed
              ? 'w-0 opacity-0 border-r-0 pointer-events-none'
              : 'w-full max-w-full lg:w-[410px] xl:w-[430px] opacity-100 border-r border-[var(--border-main)] rounded-t-2xl lg:rounded-none shadow-2xl lg:shadow-none'
          }`}
        >
          {/* Scrollable Content */}
          <div className="w-full max-w-full lg:max-w-[410px] xl:max-w-[430px] shrink-0 h-full flex flex-col overflow-y-auto p-4 md:p-5 space-y-4">
            {/* Mobile sheet handle bar */}
            <div className="w-10 h-1 bg-[var(--border-main)] rounded-full mx-auto -mt-1 mb-1 lg:hidden shrink-0" />
            {/* Header: Tên bãi xe & Địa chỉ chuẩn từ Database */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                {isLoadingFacility ? (
                  <div
                    className="h-7 w-48 rounded-lg bg-[var(--bg-surface-2)] animate-pulse"
                    aria-label="Đang tải thông tin bãi xe"
                  />
                ) : (
                  <h2 className="text-2xl font-semibold text-[var(--text-main)] tracking-tight truncate min-w-0">
                    {lotName}
                  </h2>
                )}
                <div className="flex items-center gap-2">
                  {!isEffectiveStaff && onBack && (
                    <button
                      onClick={onBack}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-main)] hover:text-[var(--primary)] transition-colors shrink-0 cursor-pointer"
                      title="Quay lại trang tìm bãi"
                    >
                      <ArrowLeft size={14} />
                      <span>Quay lại</span>
                    </button>
                  )}
                  {onToggleCollapse && (
                    <button
                      type="button"
                      onClick={onToggleCollapse}
                      className="lg:hidden p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Đóng thông tin bãi"
                      aria-label="Đóng thông tin bãi"
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              </div>


          {/* Ảnh bãi xe nằm giữa dòng địa chỉ và dòng đánh giá */}
          <div
            className={`relative w-full h-44 rounded-2xl overflow-hidden border border-[var(--border-main)] bg-[var(--bg-surface-3)] mt-2.5 mb-2.5 shadow-xs ${
              hasVisibleImage ? 'group cursor-pointer' : ''
            }`}
            onClick={() => {
              if (hasVisibleImage) setIsImageModalOpen(true);
            }}
            title={hasVisibleImage ? 'Nhấn để phóng to ảnh bãi xe' : undefined}
          >
            {hasVisibleImage ? (
              <>
                <img
                  src={lotImage}
                  alt={lotName}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  onError={() => setFailedImageUrl(lotImage)}
                />

                {/* Gradient che tối chân ảnh tạo độ tương phản */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />

                {/* Nút phóng to ở góc dưới phải */}
                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-medium backdrop-blur-md border border-white/10 group-hover:bg-black/80 transition-colors">
                  <Maximize2 size={12} />
                  <span>Phóng to</span>
                </div>
              </>
            ) : (
              <div className="w-full h-full bg-[var(--bg-surface-2)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                {lotImage ? 'Không thể tải hình ảnh bãi xe' : 'Đang tải hình ảnh bãi xe...'}
              </div>
            )}
          </div>

          {/* Dòng đánh giá - Ẩn đối với tài khoản nhân viên (Staff) */}
          {!isEffectiveStaff && (
            <div className="flex items-center justify-between text-xs pb-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[var(--text-main)] text-xs leading-none">
                  {rating.toFixed(1)}
                </span>

                {/* Dải 5 ngôi sao (Tối đa 5 sao) */}
                <div className="flex items-center gap-0.5" title={`${rating}/5.0 sao`}>
                  {[1, 2, 3, 4, 5].map((starIndex) => {
                    const isFull = starIndex <= Math.floor(rating);
                    const isHalf = !isFull && starIndex <= Math.ceil(rating);
                    return (
                      <Star
                        key={starIndex}
                        size={13}
                        className={
                          isFull
                            ? 'fill-[var(--status-res)] text-[var(--status-res-text)]'
                            : isHalf
                              ? 'fill-[var(--status-res)]/50 text-[var(--status-res-text)]'
                              : 'text-[var(--text-dim)]/30'
                        }
                      />
                    );
                  })}
                </div>

                <span className="text-[var(--text-muted)] font-medium">
                  ({reviewCount.toLocaleString('vi-VN')} đánh giá)
                </span>
              </div>
            </div>
          )}

          {/* Dải nút hành động tròn kiểu Google Maps - Ẩn đối với tài khoản nhân viên (Staff) */}
          {!isEffectiveStaff && (
          <div className="flex items-center justify-around pt-3 pb-1 border-t border-[var(--border-main)] text-center">
            <button
              onClick={() => {
                const isLotB = lotName.includes('ngoài trời') || lotName.endsWith(' B') || lotName.toLowerCase().includes('outdoor');
                const lat = isLotB ? 10.7853 : 10.7730;
                const lng = isLotB ? 106.6676 : 106.6628;
                const directionsUrl = NavigationService.getDirectionsUrl({ lat, lng, address: lotAddress });
                window.open(directionsUrl, '_blank');
              }}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--primary)] text-[var(--on-primary)] shadow-sm hover:scale-105 active:scale-95 transition-all">
                <Navigation size={16} className="rotate-45" />
              </div>
              <span className="text-[11px] font-medium text-[var(--primary)] group-hover:underline">
                Đường đi
              </span>
            </button>

            <button
              onClick={() => setIsSaved(!isSaved)}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all ${isSaved
                ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--primary)]'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)]'
                }`}>
                <Bookmark size={16} className={isSaved ? 'fill-[var(--primary)]' : ''} />
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                {isSaved ? 'Đã lưu' : 'Lưu'}
              </span>
            </button>

            <button
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                setIsCopiedShare(true);
                setTimeout(() => setIsCopiedShare(false), 2000);
              }}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)] transition-all">
                <Share2 size={16} />
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                {isCopiedShare ? 'Đã sao chép' : 'Chia sẻ'}
              </span>
            </button>

            <a
              href="tel:19006868"
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--primary)] hover:border-[var(--border-accent)] transition-all">
                <Phone size={16} />
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                Gọi điện
              </span>
            </a>
          </div>
        )}
        </div>

        {/* Tab switcher gạch chân phẳng kiểu Google Maps */}
        <div className="flex border-b border-[var(--border-main)] text-xs font-semibold">
          <button
            onClick={() => onTabChange('overview')}
            className={`flex-1 py-2.5 text-center border-b-2 transition-all cursor-pointer ${activeTab === 'overview'
              ? 'border-[var(--primary)] text-[var(--primary)] font-bold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            Tổng quan
          </button>
          <button
            onClick={() => onTabChange('pricing')}
            className={`flex-1 py-2.5 text-center border-b-2 transition-all cursor-pointer ${activeTab === 'pricing'
              ? 'border-[var(--primary)] text-[var(--primary)] font-bold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            Bảng giá dịch vụ
          </button>
        </div>

        {/* ── TAB 1: TỔNG QUAN (CÁCH NHAU BẰNG ĐƯỜNG KẺ, KHÔNG DÙNG KHUNG XÁM) ────────────────── */}
        {activeTab === 'overview' && (
          <div className="divide-y divide-[var(--border-main)] text-xs animate-in fade-in duration-200">


            {/* 2. Địa chỉ bãi xe */}
            <div className="py-3.5 flex items-start gap-3">
              <MapPin size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                  {isLoadingFacility ? (
                    <span className="inline-block h-4 w-52 rounded bg-[var(--bg-surface-2)] animate-pulse" />
                  ) : (
                    lotAddress
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {isLoadingFacility
                    ? 'Đang tải thông tin địa điểm...'
                    : isDiagonal
                      ? 'Thủ Đức, TP. Hồ Chí Minh • Bãi xe ngoài trời'
                      : isOutdoor
                        ? 'Nhiêu Lộc, TP. Hồ Chí Minh • Bãi xe ngoài trời'
                        : isUnderground
                          ? 'Quận 1, TP. Hồ Chí Minh • Bãi xe ngầm'
                          : isCentral
                            ? 'Diên Hồng, TP. Hồ Chí Minh • Tòa nhà đỗ xe'
                            : 'TP. Hồ Chí Minh'}
                </div>
              </div>
            </div>

            {/* 3. Giờ hoạt động */}
            <div className="py-3.5 flex items-start gap-3">
              <Clock size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">

                  <span className="text-xs text-[var(--text-main)] font-semibold">24/7 liên tục</span>
                </div>

              </div>
            </div>

            {/* 4. Trạng thái chỗ đỗ & Sức chứa */}
            <div className="py-3.5 flex items-start gap-3">
              <Car size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-2">
                {filteredAvailability && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[11px] font-bold text-[var(--primary)] flex items-center justify-between gap-2">
                    <span>Theo khung giờ ({filteredAvailability.windowLabel})</span>
                    <span>
                      {filteredAvailability.availableCount}/{filteredAvailability.totalCapacity} chỗ trống
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-[var(--text-main)]">
                    <span className="text-base font-black text-[var(--primary)]">{availableSlots}</span>
                    <span className="text-[var(--text-muted)] font-normal text-xs"> / {totalCapacity} chỗ ô tô còn trống</span>
                  </div>
                  <span className="text-xs font-bold text-[var(--primary)]">
                    {availPercent}% còn trống
                  </span>
                </div>

                {/* Thanh tiến độ 4 màu */}
                <div className="slot-status-palette w-full h-2 rounded-full overflow-hidden flex bg-[var(--bg-surface-2)]">
                  <div style={{ width: `${availPercent}%` }} className="bg-[var(--status-avail)] h-full" title={`Còn trống: ${availableSlots}`} />
                  <div style={{ width: `${occPercent}%` }} className="bg-[var(--status-occ)] h-full" title={`Đang đỗ: ${occupiedSlots}`} />
                  <div style={{ width: `${resPercent}%` }} className="bg-[var(--status-res)] h-full" title={`Đã đặt trước: ${reservedSlots}`} />
                  <div style={{ width: `${maintPercent}%` }} className="bg-[var(--status-maint)] h-full" title={`Bảo trì: ${maintenanceSlots}`} />
                </div>

                {/* 4 trạng thái nhỏ gọn */}
                <div className="slot-status-palette grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] pt-0.5">
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--status-avail)] shrink-0" />
                      Còn trống:
                    </span>
                    <span className="font-bold text-[var(--text-main)]">{availableSlots}</span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--status-occ)] shrink-0" />
                      Đang đỗ:
                    </span>
                    <span className="font-bold text-[var(--text-main)]">{occupiedSlots}</span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--status-res)] shrink-0" />
                      Đã đặt trước:
                    </span>
                    <span className="font-bold text-[var(--text-main)]">{reservedSlots}</span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--status-maint)] shrink-0" />
                      Bảo trì:
                    </span>
                    <span className="font-bold text-[var(--text-main)]">{maintenanceSlots}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Biểu phí & Giá cả */}
            <div
              onClick={() => onTabChange('pricing')}
              className="py-3.5 flex items-start gap-3 cursor-pointer group hover:opacity-90 transition-opacity"
            >
              <CreditCard size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[var(--text-main)]">
                      {pricingUnavailable ? (
                        'Đang cập nhật bảng giá'
                      ) : (
                        <>
                          {firstBlockPrice.toLocaleString('vi-VN')} đ{' '}
                          <span className="text-xs font-normal text-[var(--text-muted)]">/ {firstBlockMinutes} phút đầu</span>
                        </>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {pricingUnavailable
                        ? 'Vui lòng tải lại hoặc liên hệ bãi đỗ xe để biết mức giá hiện tại'
                        : monthlyFee !== null
                          ? `Miễn phí dưới ${graceMinutes} phút • Vé tháng từ ${monthlyFee.toLocaleString('vi-VN')} đ`
                          : `Miễn phí dưới ${graceMinutes} phút • Vé tháng chưa khả dụng`}
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-[var(--text-dim)] group-hover:text-[var(--primary)] transition-colors shrink-0" />
                </div>
              </div>
            </div>

            {/* 6. Quy mô & Phân tầng tòa nhà */}
            <div className="py-3.5 flex items-start gap-3">
              <Layers size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-2">
                <div
                  onClick={() => setIsFloorsExpanded(!isFloorsExpanded)}
                  className="flex items-center justify-between cursor-pointer group"
                >
                  <div>
                    <div className="text-sm font-bold text-[var(--text-main)]">
                      {totalFloors} tầng nổi • {totalCapacity} chỗ đỗ
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Mặt sàn {width}m × {depth}m • Chiều cao xe tối đa {floorHeight}m
                    </div>
                  </div>
                  <ChevronDown size={16} className={`text-[var(--text-dim)] group-hover:text-[var(--primary)] transition-transform duration-200 ${isFloorsExpanded ? 'rotate-180' : ''}`} />
                </div>

                {/* Danh sách tầng */}
                {isFloorsExpanded && (
                  <div className="space-y-1.5 pt-1">
                    {floors.map((fl) => (
                      <div
                        key={fl.floorNumber}
                        className="flex items-center justify-between py-1 text-xs"
                      >
                        <span className="text-[var(--text-main)] font-medium">{fl.name}</span>
                        <span className="font-bold text-[var(--primary)]">
                          {fl.availableSlots}/{fl.totalSlots} chỗ
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 7. Quy định an toàn & vận hành */}
            <div className="py-3.5 flex items-start gap-3">
              <ShieldCheck size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[var(--text-main)]">
                  Quy định an toàn & vận hành
                </div>
                <ul className="mt-1.5 space-y-1 text-[11px] text-[var(--text-muted)]">
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                    <span>Tốc độ lưu thông tối đa trong bãi: <strong className="text-[var(--text-main)] font-semibold">10 km/h</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                    <span>Vui lòng tắt máy khi dừng đỗ quá <strong className="text-[var(--text-main)] font-semibold">3 phút</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shrink-0" />
                    <span>Không để tài sản có giá trị trên xe khi rời khỏi bãi</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 8. Hotline hỗ trợ 24/7 */}
            <div className="py-3.5 flex items-start gap-3">
              <Phone size={18} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[var(--text-main)]">
                  Tổng đài hỗ trợ bãi đỗ: <a href="tel:19006868" className="text-[var(--primary)] hover:underline font-bold">1900 6868</a>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Đội ngũ kỹ thuật & bảo vệ trực ban tiếp nhận xử lý 24/7
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: BẢNG GIÁ DỊCH VỤ (CÁCH NHAU BẰNG ĐƯỜNG KẺ, KHÔNG DÙNG KHUNG XÁM) ───────────── */}
        {activeTab === 'pricing' && (
          <div className="divide-y divide-[var(--border-main)] text-xs animate-in fade-in duration-200">
            {/* 1. Vé lượt theo giờ */}
            <div className="py-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-[var(--primary)]" />
                <span className="text-sm font-bold text-[var(--text-main)]">Vé lượt theo giờ</span>
              </div>

              <div className="space-y-1.5 pl-6">
                <div className="flex items-center justify-between py-1">
                  <span className="text-[var(--text-muted)] font-medium">Dưới {graceMinutes} phút đầu:</span>
                  <span className="font-bold text-[var(--status-avail-text)]">Miễn phí</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[var(--text-muted)] font-medium">{firstBlockMinutes} phút đầu tiên:</span>
                  <span className="font-bold text-[var(--text-main)]">
                    {pricingUnavailable ? 'Đang cập nhật' : `${firstBlockPrice.toLocaleString('vi-VN')} đ`}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[var(--text-muted)] font-medium">Từ giờ thứ 2 trở đi:</span>
                  <span className="font-bold text-[var(--text-main)]">
                    {pricingUnavailable ? 'Đang cập nhật' : `+${hourlyPrice.toLocaleString('vi-VN')} đ/giờ`}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[var(--text-muted)] font-medium">Gửi qua đêm (sau 24h):</span>
                  <span className="font-bold text-[var(--text-main)]">
                    {pricingUnavailable ? 'Đang cập nhật' : `+${extendedBlockPrice.toLocaleString('vi-VN')} đ/${extendedBlockHours}h`}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Vé tháng */}
            <div className="py-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Car size={16} className="text-[var(--primary)]" />
                  <span className="text-sm font-bold text-[var(--text-main)]">Gói thuê bao tháng</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                  Tiết kiệm nhất
                </span>
              </div>

              <div className="pl-6 space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="font-medium text-[var(--text-muted)]">Vé tháng xe ô tô:</span>
                  <span className="text-base font-black text-[var(--primary)]">
                    {monthlyFee !== null ? (
                      <>
                        {monthlyFee.toLocaleString('vi-VN')} đ
                        <span className="text-[11px] font-normal text-[var(--text-muted)]">/tháng</span>
                      </>
                    ) : (
                      'Chưa cấu hình giá'
                    )}
                  </span>
                </div>
                <div className="space-y-1 text-[11px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-[var(--status-avail-text)] shrink-0" />
                    <span>Ra vào bãi xe không giới hạn 24/7</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check size={13} className="text-[var(--status-avail-text)] shrink-0" />
                    <span>Giá cố định, không phụ thu giờ cao điểm</span>
                  </div>
                </div>
                {monthlyBookingPath && !isEffectiveStaff && (
                  <Link
                    to={monthlyBookingPath}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--primary-soft)] px-3 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    Đặt vé tháng
                  </Link>
                )}
              </div>
            </div>

            {/* 3. Phụ thu điều tiết */}
            <div className="py-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-[var(--status-res-text)]" />
                <span className="text-sm font-bold text-[var(--text-main)]">Phụ thu phát sinh</span>
              </div>

              <div className="pl-6 space-y-1.5">
                <div className="flex items-center justify-between py-1">
                  <div>
                    <div className="text-[var(--text-main)] font-medium">Khung giờ cao điểm</div>
                    <div className="text-[10px] text-[var(--text-muted)]">07:00–09:00 & 17:00–19:00 (T2–T6)</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold text-[var(--status-res-text)] bg-[var(--status-res)]/15">
                    +20%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <div>
                    <div className="text-[var(--text-main)] font-medium">Bãi xe gần đầy</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Khi ô trống còn lại dưới 15%</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold text-[var(--status-res-text)] bg-[var(--status-res)]/15">
                    +30%
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] italic pt-1">
                  * Chỉ áp dụng đối với vé lượt theo giờ khi gửi xe trong khung giờ tương ứng.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Booking Section - Ẩn đối với tài khoản nhân viên (Staff) */}
      {!isEffectiveStaff && (
      <div className="p-4 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] space-y-3 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Biểu phí tiêu chuẩn:</div>
            <div className="text-base font-extrabold text-[var(--primary)]">
              30.000 đ <span className="text-xs font-normal text-[var(--text-muted)]">/ 90 phút</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[var(--text-muted)]">Chỗ đang chọn:</div>
            <div className="text-sm font-bold text-[var(--text-main)] tracking-wider">
              {selectedSpotId}
            </div>
          </div>
        </div>

        {isGuest ? (
          <div className="space-y-2">
            <div className="text-[11px] text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium">
              <AlertCircle size={14} className="shrink-0" />
              <span>Khách vãng lai được cấp ô ngẫu nhiên khi đặt chỗ. Đăng nhập để chọn ô này.</span>
            </div>
            <button
              type="button"
              onClick={() => (onBookRandomSpot ? onBookRandomSpot() : onBookSpot?.(selectedSpotId))}
              className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            >
              <Shuffle size={18} />
              Đặt ô ngẫu nhiên tại bãi
            </button>
          </div>
        ) : (
          <button
            onClick={() => onBookSpot?.(selectedSpotId)}
            className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
          >
            <Car size={18} />
            Tiếp tục đặt chỗ này
          </button>
        )}
      </div>
      )}

      {/* Lightbox Modal xem ảnh bãi xe phóng to */}
      {isImageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsImageModalOpen(false)}
        >
          <div
            className="relative max-w-2xl w-full rounded-2xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3.5 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <Camera size={16} className="text-[var(--primary)]" />
                <h4 className="font-bold text-sm text-[var(--text-main)]">
                  {lotName} - Hình ảnh thực tế
                </h4>
              </div>
              <button
                onClick={() => setIsImageModalOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                title="Đóng xem ảnh"
                aria-label="Đóng xem ảnh"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative aspect-video w-full bg-black">
              <img
                src={lotImage}
                alt={lotName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3.5 bg-[var(--bg-surface-2)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--text-main)]">{rating.toFixed(1)}</span>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((starIndex) => (
                    <Star
                      key={starIndex}
                      size={12}
                      className={
                        starIndex <= Math.floor(rating)
                          ? 'fill-[var(--status-res)] text-[var(--status-res-text)]'
                          : starIndex <= Math.ceil(rating)
                            ? 'fill-[var(--status-res)]/50 text-[var(--status-res-text)]'
                            : 'text-[var(--text-dim)]/30'
                      }
                    />
                  ))}
                </div>
                <span>• {reviewCount.toLocaleString('vi-VN')} lượt đánh giá</span>
              </div>
              <span className="truncate max-w-[220px]">{lotAddress}</span>
            </div>
          </div>
        </div>
      )}
    </aside>

    {/* Nút thu gọn / mở rộng ở giữa cạnh phải của sidebar card (chỉ hiện trên desktop) */}
    {onToggleCollapse && (
      <button
        onClick={onToggleCollapse}
        className="hidden lg:flex absolute top-1/2 -translate-y-1/2 left-full z-40 items-center justify-center w-6 h-12 rounded-r-xl border border-l-0 border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-surface-hover)] shadow-md transition-all cursor-pointer"
        title={isCollapsed ? 'Mở rộng thông tin tòa nhà' : 'Thu gọn thông tin tòa nhà (Mở rộng bản đồ)'}
        aria-label={isCollapsed ? 'Mở rộng thông tin tòa nhà' : 'Thu gọn thông tin tòa nhà'}
      >
        {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
    )}
  </div>
  </>
);
};

export default LotDetailSidebar;
