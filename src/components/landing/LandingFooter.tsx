import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Phone, Mail, MapPin } from 'lucide-react';

export const LandingFooter: React.FC<{ customerHome?: boolean }> = ({ customerHome = false }) => {
  return (
    <footer data-theme={customerHome ? undefined : 'light'} className="relative bg-[var(--bg-surface)] text-[var(--text-muted)] border-t border-[var(--border-main)] pt-12 sm:pt-16 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-20 text-xs">
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6">

        {/* 4 Even Columns Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-12 border-b border-[var(--border-main)]">

          {/* Column 1: Brand Info */}
          <div className="space-y-3.5 flex flex-col justify-between">
            <div>
              <div className="h-8 flex items-center mb-3">
                <Link to="/" className="inline-flex items-center gap-2.5 group">
                  <img
                    src="/landing/spacein-icon.png"
                    alt="SPACEIN"
                    className="w-7 h-7 rounded-lg object-contain shadow-xs transition-transform group-hover:scale-105 shrink-0"
                  />
                  <img
                    src="/landing/spacein-logo.png"
                    alt="SPACEIN"
                    className="h-3.5 sm:h-4 w-auto object-contain transition-transform"
                  />
                </Link>
              </div>

              <p className="text-[var(--text-muted)] leading-relaxed text-xs">
                {customerHome
                  ? 'Tìm bãi, chọn ô đỗ và quản lý lượt gửi xe với SPACEIN.'
                  : 'Nền tảng mạng lưới đỗ xe thông minh hàng đầu Việt Nam — Tiết kiệm thời gian tìm chỗ, kết nối hơn 50 bãi đỗ xe trung tâm và tự động hóa toàn diện.'}
              </p>
            </div>

            <div className="pt-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--text-main)] font-medium text-[11px] shadow-xs">
                <ShieldCheck size={14} className="text-[var(--status-avail-text)] shrink-0" />
                <span>NỀN TẢNG ĐÔ THỊ THÔNG MINH</span>
              </div>
            </div>
          </div>

          {/* Column 2: Products & Features */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[var(--text-main)] text-xs uppercase tracking-wider">
                Sản phẩm & Dịch vụ
              </h4>
            </div>
            {customerHome ? <ul className="space-y-2.5">
              <li><Link to="/find" className="hover:underline">Tìm bãi đỗ xe</Link></li>
              <li><Link to="/bookings" className="hover:underline">Đặt chỗ của tôi</Link></li>
              <li><Link to="/vehicles" className="hover:underline">Xe của tôi</Link></li>
              <li><Link to="/wallet" className="hover:underline">Ví SPACEIN PAY</Link></li>
            </ul> : <ul className="space-y-2.5 text-[var(--text-muted)]">
              <li>
                <Link to="/lots/lot-central" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Bản đồ 3D ô đỗ trực quan
                </Link>
              </li>
              <li>
                <a href="#mo-phong-live" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Mạng lưới 50+ bãi đỗ xe
                </a>
              </li>
              <li>
                <Link to="/lots/lot-central" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Giữ chỗ trước 15 phút
                </Link>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Nhận diện biển số tự động
                </a>
              </li>
            </ul>}
          </div>

          {/* Column 3: Support & Policy */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[var(--text-main)] text-xs uppercase tracking-wider">
                Chính sách & Hỗ trợ
              </h4>
            </div>
            {customerHome ? <ul className="space-y-2.5">
              <li><Link to="/profile?tab=support" className="hover:underline">Hỗ trợ khách hàng</Link></li>
              <li><Link to="/profile?tab=privacy" className="hover:underline">Quyền riêng tư và dữ liệu</Link></li>
              <li><Link to="/landing" className="hover:underline">Giới thiệu SPACEIN</Link></li>
            </ul> : <ul className="space-y-2.5 text-[var(--text-muted)]">
              <li>
                <a href="#bang-gia" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Bảng giá minh bạch
                </a>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Hướng dẫn khách vãng lai
                </a>
              </li>
              <li>
                <a href="#bang-gia" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Hủy giữ chỗ 0 đ phí
                </a>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[var(--status-avail-text)] transition-colors">
                  Bảo mật dữ liệu cá nhân
                </a>
              </li>
            </ul>}
          </div>

          {/* Column 4: Contact & Emergency */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[var(--text-main)] text-xs uppercase tracking-wider">
                Liên hệ vận hành
              </h4>
            </div>
            <ul className="space-y-2.5 text-[var(--text-muted)]">
              <li className="flex items-center gap-2">
                <Phone size={14} className="text-[var(--status-avail-text)] shrink-0" />
                <span>Tổng đài: <strong className="text-[var(--text-main)] font-bold">1900 8888</strong></span>
              </li>
              <li className="flex items-center gap-2">
                <Mail size={14} className="text-[var(--status-avail-text)] shrink-0" />
                <span className="truncate">support@spacein.vn</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin size={14} className="text-[var(--status-avail-text)] shrink-0 mt-0.5" />
                <span>Trụ sở: TP. Hồ Chí Minh & Hà Nội</span>
              </li>
            </ul>
          </div>

        </div>

        {/* Copyright Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-[var(--text-muted)] gap-3 text-center sm:text-left text-[11px]">
          <p>© 2026 SPACEIN Vietnam. Nền tảng mạng lưới bãi đỗ xe thông minh toàn thành phố.</p>
          <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-2">
            <span>Bảo mật chuẩn ISO 27001</span>
            <span>•</span>
            <span>Bảo vệ quyền riêng tư</span>
            <span>•</span>
            <span>Hỗ trợ lái xe an toàn</span>
          </div>
        </div>

      </div>


    </footer>
  );
};

export default LandingFooter;
