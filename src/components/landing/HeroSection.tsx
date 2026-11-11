import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search, MapPin, UserPlus } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

// Partner marks for the social proof rail below hero
const PARTNER_LOGOS = [
  { name: 'VinFast Eco-Charge', label: 'VINFAST' },
  { name: 'VETC Giao Thông Số', label: 'VETC' },
  { name: 'ePass Viettel', label: 'ePass' },
  { name: 'MoMo Smart Pay', label: 'MoMo' },
  { name: 'VNPay QR', label: 'VNPAY' },
  { name: 'MB Bank', label: 'MB BANK' },
  { name: 'Petrolimex', label: 'PETROLIMEX' },
];

export const HeroSection: React.FC = () => {
  const navigate = useNavigate();
  const heroRef = useRef<HTMLDivElement>(null);

  // Đồng bộ ô tìm kiếm với trang tìm bãi đỗ xe qua sessionStorage
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const raw = sessionStorage.getItem('find_parking_state');
      if (raw) {
        const parsed = JSON.parse(raw);
        return parsed.searchQuery || '';
      }
    } catch {
      // ignore
    }
    return '';
  });

  // GSAP Entrance Timeline & Parallax Exit
  useGSAP(() => {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    tl.fromTo(
      '.hero-title',
      { y: 35, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.8 }
    )
      .fromTo(
        '.hero-desc',
        { y: 25, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6 },
        '-=0.45'
      )
      .fromTo(
        '.hero-actions',
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55 },
        '-=0.35'
      )
      .fromTo(
        '.hero-search-box',
        { y: 25, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6 },
        '-=0.35'
      );

    // Subtle Parallax & Exit fade when scrolling down past Hero
    gsap.to('.hero-left-content', {
      y: -50,
      opacity: 0.15,
      scale: 0.98,
      ease: 'none',
      scrollTrigger: {
        trigger: heroRef.current,
        start: 'top top',
        end: 'bottom 15%',
        scrub: 0.4,
      },
    });

    gsap.to('.hero-bg-img', {
      yPercent: 16,
      ease: 'none',
      scrollTrigger: {
        trigger: heroRef.current,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    });
  }, { scope: heroRef });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      navigate(`/find?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/find');
    }
  };

  const handleQuickLocation = (loc: string) => {
    setSearchQuery(loc);
    navigate(`/find?q=${encodeURIComponent(loc)}`);
  };

  const handleRegisterClick = () => {
    navigate('/booking');
  };

  const quickLocations = ['Quận 1', 'Sân bay TSN', 'Landmark 81', 'Vincom Đồng Khởi', 'Quận 3'];

  return (
    <section
      ref={heroRef}
      className="hero-launch-bay w-full relative min-h-[500px] sm:min-h-[540px] lg:min-h-[580px] flex flex-col justify-between pt-20 sm:pt-24 pb-0 overflow-hidden bg-black"
    >
      {/* 1. Full-width Background Image with Parallax */}
      <img
        src="/landing/hero-bg.jpg"
        alt="Mạng lưới đỗ xe thông minh SPACEIN"
        className="hero-bg-img absolute inset-0 w-full h-full object-cover object-[center_right] select-none pointer-events-none"
      />

      {/* 2. Dark Gradient Overlay on the Left: distinct smooth black vignette behind text */}
      <div className="absolute inset-y-0 left-0 w-full sm:w-[70%] lg:w-[58%] bg-gradient-to-r from-black/85 via-black/55 to-transparent pointer-events-none z-[1]" />

      {/* 3. Hero Main Content Container */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 relative z-10 flex-1 flex items-center py-6 sm:py-8">
        <div className="hero-left-content max-w-3xl flex flex-col items-start space-y-4">

          {/* HUGE Eye-Catching Headline */}
          <h1
            className="hero-title font-black text-white tracking-tight leading-[1.12] drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]"
            style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.4rem)' }}
          >
            Tìm nhanh. Đỗ gọn.{' '}
            <span className="block mt-1 text-[#4ade80] sm:text-transparent sm:bg-clip-text sm:bg-gradient-to-r sm:from-[#4ade80] sm:via-[#22c55e] sm:to-[#86efac] drop-shadow-none">
              Tiết kiệm từng phút giây
            </span>
          </h1>

          {/* Subtitle */}
          <p
            className="hero-desc font-normal leading-relaxed text-gray-100 max-w-xl text-sm sm:text-base drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]"
          >
            Kết nối với nhiều bãi đỗ. Kiểm tra chỗ trống theo thời gian thực và đặt trước vị trí để thuận tiện đỗ xe.
          </p>

          {/* Action Buttons: Đặt chỗ ngay & Xem bản đồ bãi đỗ */}
          <div className="hero-actions flex flex-wrap items-center gap-3 pt-0.5 w-full">
            <button
              onClick={handleRegisterClick}
              className="btn-landing-green-sweep-white px-7 py-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer group shadow-lg"
            >
              <span>Đặt chỗ ngay</span>
            </button>

            <button
              onClick={() => navigate('/find')}
              className="btn-landing-sweep-white px-5 sm:px-6 py-3 rounded-[12px] bg-white/15 hover:bg-white/25 border border-white/30 hover:border-white/50 text-white font-semibold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 group shadow-md transition-all"
            >
              <MapPin size={16} className="text-[#4ade80]" />
              <span>Xem bản đồ bãi đỗ</span>
            </button>
          </div>

          {/* Search Bar matching Image 1: Longer width with pill shape */}
          <div className="hero-search-box w-[720px]  max-w-[1200px] pt-3">
            <form
              onSubmit={handleSearchSubmit}
              className="p-1 sm:p-1 pl-5 sm:pl-7 rounded-2xl bg-white flex items-center gap-2 sm:gap-3 shadow-[0_12px_40px_rgba(0,0,0,0.45)] border border-white/80"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bãi đỗ ngay theo tên đường, quận, tòa nhà..."
                className="bg-transparent text-sm sm:text-base text-gray-800 placeholder-gray-400 focus:outline-none w-full"
              />
              <button
                type="submit"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#1b5e20] hover:bg-[#144718] text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-md group"
                title="Tìm bãi trống"
              >
                <Search size={18} className="group-hover:scale-110 transition-transform" />
              </button>
            </form>

            {/* Quick location chips */}
            <div className="flex items-center gap-2 pt-2 flex-wrap">
              <span className="text-xs text-gray-300 font-medium">Gợi ý nhanh:</span>
              {quickLocations.map((loc, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleQuickLocation(loc)}
                  className="text-xs px-3 py-1 rounded-full bg-black/50 border border-white/20 text-gray-200 hover:border-[#10b981] hover:text-white transition-all cursor-pointer"
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>


    </section>
  );
};

export default HeroSection;
