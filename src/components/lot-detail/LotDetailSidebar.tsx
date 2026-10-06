import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Heart,
  Share2,
  MapPin,
  Clock,
  Car,
  ShieldCheck,
  Sparkles,
  ArrowUpDown,
  Camera,
  CheckCircle2,
} from 'lucide-react';

interface LotDetailSidebarProps {
  selectedSpotId?: string;
  onBookSpot?: (spotId: string) => void;
  activeTab: 'overview' | 'map' | 'pricing';
  onTabChange: (tab: 'overview' | 'map' | 'pricing') => void;
}

export const LotDetailSidebar: React.FC<LotDetailSidebarProps> = ({
  selectedSpotId = 'B1-A-012',
  onBookSpot,
  activeTab,
  onTabChange,
}) => {
  const navigate = useNavigate();
  const [isFavorite, setIsFavorite] = React.useState(false);

  return (
    <aside className="w-full lg:w-[410px] xl:w-[430px] h-full flex flex-col bg-[var(--bg-surface)] border-r border-[var(--border-main)] shrink-0 select-none overflow-hidden transition-colors">
      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
        {/* Top actions inside sidebar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/lots')}
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
          >
            <ChevronLeft size={16} />
            Quay lại Tìm bãi
          </button>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsFavorite(!isFavorite)}
              className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
              title="Yêu thích"
            >
              <Heart size={15} className={isFavorite ? 'text-rose-500 fill-rose-500' : ''} />
            </button>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                alert('Đã sao chép liên kết bãi xe!');
              }}
              className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
              title="Chia sẻ"
            >
              <Share2 size={15} />
            </button>
          </div>
        </div>

        {/* Title & Badge */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h2 className="text-xl font-extrabold text-[var(--text-main)] tracking-tight">
              Tòa nhà Nguyễn Huệ Plaza
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] whitespace-nowrap">
              ● Mở 24/7
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <MapPin size={14} className="text-[var(--primary)] shrink-0" />
            <span>68A Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM</span>
          </div>
        </div>

        {/* Tab switcher inside sidebar */}
        <div className="grid grid-cols-3 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-medium text-center">
          <button
            onClick={() => onTabChange('overview')}
            className={`py-1.5 rounded-lg transition-all ${
              activeTab === 'overview'
                ? 'bg-[var(--bg-surface)] text-[var(--text-main)] font-bold shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Tổng quan
          </button>
          <button
            onClick={() => onTabChange('map')}
            className={`py-1.5 rounded-lg transition-all ${
              activeTab === 'map'
                ? 'bg-[var(--bg-surface)] text-[var(--primary)] font-bold shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Sơ đồ chỗ
          </button>
          <button
            onClick={() => onTabChange('pricing')}
            className={`py-1.5 rounded-lg transition-all ${
              activeTab === 'pricing'
                ? 'bg-[var(--bg-surface)] text-[var(--text-main)] font-bold shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Bảng giá
          </button>
        </div>

        {/* Live CCTV card */}
        <div className="relative rounded-2xl overflow-hidden border border-[var(--border-main)] shadow-md group">
          <img
            src="/parking_cctv.jpg"
            alt="CCTV Bãi đỗ xe"
            className="w-full h-44 object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30 pointer-events-none" />

          {/* Badges on CCTV */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-white/90 pointer-events-none">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
              <Camera size={13} className="text-emerald-400" />
              Camera ANPR 99.8%
            </span>
            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
              Cập nhật 15s trước
            </span>
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-center">
            <div className="text-2xl font-black text-[var(--primary)] tracking-tight">12</div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Chỗ ô tô trống</div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-center">
            <div className="text-2xl font-black text-[var(--text-main)] tracking-tight">600 m</div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Từ vị trí của bạn</div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-center">
            <div className="text-2xl font-black text-[var(--text-main)] tracking-tight">5 phút</div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Thời gian lái xe</div>
          </div>
        </div>

        {/* AI Forecast Card */}
        <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-accent)] relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
              <Sparkles size={15} />
              Dự báo thông minh AI
            </div>
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Độ tin cậy 94%
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Tốc độ lấp đầy đang tăng 18%/h. Dự kiến <strong className="text-[var(--text-main)]">hết chỗ trống lúc 14:30</strong> do sự kiện tại phố đi bộ.
          </p>
        </div>

        {/* Feature Specs List */}
        <div className="space-y-2.5 pt-1 text-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <Clock size={15} className="text-[var(--primary)] shrink-0" />
              Thời gian vận hành
            </span>
            <span className="font-semibold text-[var(--text-main)]">24/7 (Cả ngày lễ)</span>
          </div>
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-[var(--primary)] shrink-0" />
              Loại bãi đỗ
            </span>
            <span className="font-semibold text-[var(--text-main)]">Tầng hầm có mái che & quạt hút</span>
          </div>
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <ArrowUpDown size={15} className="text-[var(--primary)] shrink-0" />
              Chiều cao giới hạn
            </span>
            <span className="font-semibold text-[var(--text-main)]">Tối đa 2.1 mét</span>
          </div>
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <Car size={15} className="text-[var(--primary)] shrink-0" />
              Cổng Barrier
            </span>
            <span className="font-semibold text-[var(--text-main)]">Tự động nhận diện biển số LPR</span>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Booking & Pricing Section */}
      <div className="p-4 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] space-y-3 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Tạm tính giữ chỗ:</div>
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

        <button
          onClick={() => onBookSpot?.(selectedSpotId)}
          className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black dark:text-[#0b140e] font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] hover:scale-[1.01] active:scale-[0.99]"
        >
          <CheckCircle2 size={18} />
          Tiếp tục đặt chỗ này
        </button>
      </div>
    </aside>
  );
};

export default LotDetailSidebar;
