import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Phone, Mail, MapPin } from 'lucide-react';

export const LandingFooter: React.FC = () => {
  return (
    <footer className="relative bg-[#f7fdf9] text-[#64748b] border-t border-[#d1fae5] pt-16 pb-20 text-xs font-['Be_Vietnam_Pro',sans-serif]">
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6">

        {/* 4 Even Columns Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-12 border-b border-[#d1fae5]">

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

              <p className="text-[#64748b] leading-relaxed text-xs">
                Nền tảng mạng lưới đỗ xe thông minh hàng đầu Việt Nam — Tiết kiệm thời gian tìm chỗ, kết nối hơn 50 bãi đỗ xe trung tâm và tự động hóa toàn diện.
              </p>
            </div>

            <div className="pt-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-white border border-[#c6f6d5] text-[#0b3b2c] font-medium text-[11px] shadow-xs">
                <ShieldCheck size={14} className="text-[#10b981] shrink-0" />
                <span>NỀN TẢNG ĐÔ THỊ THÔNG MINH</span>
              </div>
            </div>
          </div>

          {/* Column 2: Products & Features */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[#0b3b2c] text-xs uppercase tracking-wider">
                Sản phẩm & Dịch vụ
              </h4>
            </div>
            <ul className="space-y-2.5 text-[#64748b]">
              <li>
                <Link to="/lots/lot-central" className="hover:text-[#10b981] transition-colors">
                  Bản đồ 3D ô đỗ trực quan
                </Link>
              </li>
              <li>
                <a href="#mo-phong-live" className="hover:text-[#10b981] transition-colors">
                  Mạng lưới 50+ bãi đỗ xe
                </a>
              </li>
              <li>
                <Link to="/lots/lot-central" className="hover:text-[#10b981] transition-colors">
                  Giữ chỗ trước 15 phút
                </Link>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[#10b981] transition-colors">
                  Nhận diện biển số tự động
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Support & Policy */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[#0b3b2c] text-xs uppercase tracking-wider">
                Chính sách & Hỗ trợ
              </h4>
            </div>
            <ul className="space-y-2.5 text-[#64748b]">
              <li>
                <a href="#bang-gia" className="hover:text-[#10b981] transition-colors">
                  Bảng giá minh bạch
                </a>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[#10b981] transition-colors">
                  Hướng dẫn khách vãng lai
                </a>
              </li>
              <li>
                <a href="#bang-gia" className="hover:text-[#10b981] transition-colors">
                  Hủy giữ chỗ 0 đ phí
                </a>
              </li>
              <li>
                <a href="#nang-luc-mang-luoi" className="hover:text-[#10b981] transition-colors">
                  Bảo mật dữ liệu cá nhân
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact & Emergency */}
          <div className="space-y-3.5">
            <div className="h-8 flex items-center mb-3">
              <h4 className="font-bold text-[#0b3b2c] text-xs uppercase tracking-wider">
                Liên hệ vận hành
              </h4>
            </div>
            <ul className="space-y-2.5 text-[#64748b]">
              <li className="flex items-center gap-2">
                <Phone size={14} className="text-[#10b981] shrink-0" />
                <span>Tổng đài: <strong className="text-[#0b3b2c] font-bold">1900 8888</strong></span>
              </li>
              <li className="flex items-center gap-2">
                <Mail size={14} className="text-[#10b981] shrink-0" />
                <span className="truncate">support@spacein.vn</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin size={14} className="text-[#10b981] shrink-0 mt-0.5" />
                <span>Trụ sở: TP. Hồ Chí Minh & Hà Nội</span>
              </li>
            </ul>
          </div>

        </div>

        {/* Copyright Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-[#64748b] gap-3 text-center sm:text-left text-[11px]">
          <p>© 2026 SPACEIN Vietnam. Nền tảng mạng lưới bãi đỗ xe thông minh toàn thành phố.</p>
          <div className="flex items-center gap-4">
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
