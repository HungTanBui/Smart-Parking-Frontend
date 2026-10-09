import React from 'react';
import {
  MapPin,
  Clock,
  Car,
  ShieldCheck,
  Sparkles,
  ArrowUpDown,
  Camera,
  CreditCard,
  Building,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
} from 'lucide-react';
import PBotSticker from '@/components/common/PBotSticker';

interface LotDetailSidebarProps {
  selectedSpotId?: string;
  onBookSpot?: (spotId: string) => void;
  activeTab: 'overview' | 'map' | 'pricing';
  onTabChange: (tab: 'overview' | 'map' | 'pricing') => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const LotDetailSidebar: React.FC<LotDetailSidebarProps> = ({
  selectedSpotId = 'B1-A-012',
  onBookSpot,
  activeTab,
  onTabChange,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  return (
    <aside
      className={`h-full flex flex-col bg-[var(--bg-surface)] shrink-0 select-none overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[width,opacity] ${isCollapsed
        ? 'w-0 opacity-0 border-r-0 pointer-events-none'
        : 'w-full lg:w-[410px] xl:w-[430px] opacity-100 border-r border-[var(--border-main)]'
        }`}
    >
      {/* Scrollable Content */}
      <div className="w-[410px] xl:w-[430px] shrink-0 h-full flex flex-col overflow-y-auto p-4 md:p-5 space-y-4">
        {/* Title & Badge */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-xl font-extrabold text-[var(--text-main)] tracking-tight truncate">
                Bãi xe Nguyễn Huệ
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] whitespace-nowrap shrink-0">
                ● Đang mở
              </span>
            </div>
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-surface-hover)] transition-all shrink-0"
                title="Thu gọn thông tin tòa nhà (Mở rộng bản đồ 3D)"
                aria-label="Thu gọn thông tin tòa nhà"
              >
                <ChevronLeft size={16} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <MapPin size={14} className="text-[var(--primary)] shrink-0" />
            <span className="truncate">68A Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM</span>
          </div>
        </div>

        {/* Tab switcher inside sidebar */}
        <div className="grid grid-cols-3 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-medium text-center">
          <button
            onClick={() => onTabChange('overview')}
            className={`py-1.5 rounded-lg transition-all ${activeTab === 'overview'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            Tổng quan
          </button>
          <button
            onClick={() => onTabChange('map')}
            className={`py-1.5 rounded-lg transition-all ${activeTab === 'map'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            Sơ đồ chỗ
          </button>
          <button
            onClick={() => onTabChange('pricing')}
            className={`py-1.5 rounded-lg transition-all ${activeTab === 'pricing'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
          >
            Bảng giá
          </button>
        </div>

        {/* ── TAB 1: SƠ ĐỒ CHỖ (MẶC ĐỊNH) ──────────────────────────────── */}
        {activeTab === 'map' && (
          <div className="space-y-4 animate-in fade-in duration-200">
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
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] text-center shadow-xs">
                <div className="text-2xl font-black text-[var(--primary)] tracking-tight">12</div>
                <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Chỗ ô tô trống</div>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] text-center shadow-xs">
                <div className="text-2xl font-black text-[var(--text-main)] tracking-tight">600 m</div>
                <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Từ vị trí của bạn</div>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] text-center shadow-xs">
                <div className="text-2xl font-black text-[var(--text-main)] tracking-tight">5 phút</div>
                <div className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">Thời gian lái xe</div>
              </div>
            </div>

            {/* AI Forecast Card with P-Bot sticker */}
            <div className="p-3.5 pr-16 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-accent)] relative overflow-visible">
              {/* P-Bot Sticker nằm nhích xuống giữa thẻ */}
              <div className="absolute top-1/2 -translate-y-1/2 right-2.5 z-10">
                <PBotSticker pose="showing_app" size={48} tilt={4} />
              </div>

              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                  <Sparkles size={15} />
                  Dự báo thông minh AI
                </div>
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
                <span className="font-semibold text-emerald-500">Đang mở</span>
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
        )}

        {/* ── TAB 2: TỔNG QUAN (HIỂN THỊ TRONG SIDEBAR) ──────────────────── */}
        {activeTab === 'overview' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Live CCTV card */}
            <div className="relative rounded-2xl overflow-hidden border border-[var(--border-main)] shadow-md">
              <img
                src="/parking_cctv.jpg"
                alt="CCTV Bãi đỗ xe"
                className="w-full h-36 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-white/95 pointer-events-none">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
                  <Building size={12} className="text-emerald-400" />
                  Quy mô 4 Tầng nổi
                </span>
                <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10">
                  Sức chứa 240 xe ô tô
                </span>
              </div>
            </div>

            {/* Thông số cơ bản */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
              <h3 className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <Building size={14} className="text-[var(--primary)]" />
                Cấu trúc phân tầng nhà xe
              </h3>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]">
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs">
                  <div className="font-bold text-[var(--text-main)]">Tầng G</div>
                  <div>Cổng vào/ra & Khách vãng lai</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs">
                  <div className="font-bold text-[var(--text-main)]">Tầng F1</div>
                  <div>Sảnh TTTM & Đỗ ưu tiên</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs">
                  <div className="font-bold text-[var(--text-main)]">Tầng F2</div>
                  <div>Khu xe lưu thông dài hạn</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs">
                  <div className="font-bold text-[var(--text-main)]">Rooftop</div>
                  <div>Tầng mái ngoài trời thoáng mát</div>
                </div>
              </div>
            </div>

            {/* Danh sách tiện ích */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2.5 text-xs">
              <h3 className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-[var(--primary)]" />
                Tiện ích & Dịch vụ nổi bật
              </h3>
              <ul className="space-y-2 text-[11px] text-[var(--text-muted)]">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] mt-1.5 shrink-0" />
                  <span><strong className="text-[var(--text-main)] font-semibold">Barrier LPR tự động:</strong> Nhận dạng biển số đa góc trong 0.8 giây.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] mt-1.5 shrink-0" />
                  <span><strong className="text-[var(--text-main)] font-semibold">Thang máy trung tâm:</strong> Kết nối trực tiếp khu mua sắm và ẩm thực.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] mt-1.5 shrink-0" />
                  <span><strong className="text-[var(--text-main)] font-semibold">Hệ thống PCCC tự động:</strong> Sprinkler & cảm biến nhiệt độ chuẩn quốc tế.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] mt-1.5 shrink-0" />
                  <span><strong className="text-[var(--text-main)] font-semibold">An ninh giám sát 24/7:</strong> Camera AI quét liên tục chống va quẹt.</span>
                </li>
              </ul>
            </div>

            {/* Quy định bãi đỗ / an toàn tách biệt hẳn với nhóm tiện ích */}
            <div className="p-3.5 rounded-2xl bg-[var(--warning-card-bg)] border border-[var(--warning-card-border)] space-y-1.5 text-[11px] text-[var(--warning-card-text)]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--warning-card-title)]">
                <AlertCircle size={14} className="text-[var(--warning-card-title)] shrink-0" />
                Quy định an toàn
              </div>
              <p className="leading-relaxed">Tốc độ lưu thông tối đa trong nhà xe là 10 km/h. Vui lòng tắt máy xe khi đỗ quá 3 phút và khóa cửa cẩn thận.</p>
            </div>
          </div>
        )}

        {/* ── TAB 3: BẢNG GIÁ (HIỂN THỊ TRONG SIDEBAR) ────────────────────── */}
        {activeTab === 'pricing' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Biểu phí lượt */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                  <CreditCard size={15} className="text-[var(--primary)]" />
                  Biểu phí khách vãng lai
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-semibold">
                  Niêm yết 2025
                </span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[var(--border-main)]">
                  <span className="text-[var(--text-muted)]">90 phút đầu tiên (tiêu chuẩn):</span>
                  <span className="font-extrabold text-[var(--text-main)]">30.000 đ</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[var(--border-main)]">
                  <span className="text-[var(--text-muted)]">Mỗi 60 phút tiếp theo:</span>
                  <span className="font-extrabold text-[var(--text-main)]">20.000 đ</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[var(--border-main)]">
                  <span className="text-[var(--text-muted)]">Gửi qua đêm (22:00 - 06:00):</span>
                  <span className="font-extrabold text-[var(--text-main)]">100.000 đ</span>
                </div>
                <div className="flex justify-between py-1 text-[11px] text-[var(--text-muted)]">
                  <span>Miễn phí 15 phút đầu cho đón trả khách nhanh.</span>
                </div>
              </div>
            </div>

            {/* Gói thuê bao tháng */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                <Car size={15} className="text-[var(--primary)]" />
                Gói vé thuê bao tháng
              </div>
              <div className="space-y-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold text-[var(--text-main)]">Ô tô cố định vị trí</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Giữ riêng 1 ô đỗ cá nhân</div>
                  </div>
                  <div className="text-right font-extrabold text-[var(--primary)]">
                    2.200.000 đ<span className="text-[10px] font-normal text-[var(--text-muted)]">/tháng</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-3)] border border-[var(--border-main)] shadow-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold text-[var(--text-main)]">Ô tô linh hoạt</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Tự do vào đỗ vị trí trống</div>
                  </div>
                  <div className="text-right font-extrabold text-[var(--primary)]">
                    1.800.000 đ<span className="text-[10px] font-normal text-[var(--text-muted)]">/tháng</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Phương thức thanh toán */}
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-1.5 text-[11px] text-[var(--text-muted)]">
              <div className="font-semibold text-xs text-[var(--text-main)]">Phương thức thanh toán hỗ trợ:</div>
              <p>Tự động trừ tiền thẻ ETC (VETC / ePass), quét mã VietQR, MoMo, ZaloPay hoặc thanh toán trực tiếp qua App.</p>
            </div>
          </div>
        )}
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
          className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] hover:scale-[1.01] active:scale-[0.99]"
        >
          <Car size={18} />
          Tiếp tục đặt chỗ này
        </button>
      </div>
    </aside>
  );
};

export default LotDetailSidebar;
