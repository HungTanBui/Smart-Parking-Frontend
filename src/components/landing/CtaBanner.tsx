import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, Sparkles, ArrowRight } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { useUserStore } from '@/stores/useUserStore';

gsap.registerPlugin(ScrollTrigger);

export const CtaBanner: React.FC = () => {
  const bannerRef = useRef<HTMLDivElement>(null);
  const ctaBtnRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const { isLoggedIn } = useUserStore();

  const handleExperienceClick = () => {
    if (isLoggedIn) {
      navigate('/lots/lot-central');
    } else {
      navigate('/login');
    }
  };

  useGSAP(() => {
    // 1. Promo banner expands smoothly
    gsap.fromTo(
      '.promo-banner',
      { y: 50, opacity: 0, scale: 0.94 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.85,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: bannerRef.current,
          start: 'top 85%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 2. Tự động kích hoạt hiệu ứng hover 1 lần nhanh chóng, mượt mà khi cuộn tới bước tải ứng dụng
    let hasAutoHovered = false;
    ScrollTrigger.create({
      trigger: bannerRef.current,
      start: 'top 80%',
      onEnter: () => {
        const btn = ctaBtnRef.current;
        if (!btn || hasAutoHovered) return;
        hasAutoHovered = true;

        // Kích hoạt ngay sau 0.25s khi banner vừa vào tầm mắt, quét nhanh trong 0.7s rồi thu lại gọn gàng
        gsap.delayedCall(0.25, () => {
          btn.classList.add('is-auto-hovering');
          gsap.delayedCall(0.7, () => {
            btn.classList.remove('is-auto-hovering');
          });
        });
      },
      onEnterBack: () => {
        const btn = ctaBtnRef.current;
        if (!btn) return;
        gsap.delayedCall(0.2, () => {
          btn.classList.add('is-auto-hovering');
          gsap.delayedCall(0.7, () => {
            btn.classList.remove('is-auto-hovering');
          });
        });
      },
      onLeaveBack: () => {
        hasAutoHovered = false;
        ctaBtnRef.current?.classList.remove('is-auto-hovering');
      },
    });
  }, { scope: bannerRef });

  return (
    <section id="tai-ung-dung" ref={bannerRef} className="py-20 px-4 sm:px-6 bg-[#e8f7ee] font-['Be_Vietnam_Pro',sans-serif]">
      <div className="max-w-[1180px] mx-auto">
        {/* Dark Emerald Promotion Banner with rich gradient */}
        <div
          className="promo-banner relative rounded-[28px] sm:rounded-[32px] border border-emerald-500/30 overflow-hidden p-8 sm:p-12 lg:p-14 shadow-[0px_25px_60px_rgba(6,35,25,0.35)]"
          style={{
            background: 'linear-gradient(135deg, #146e43 0%, #0c4d2c 45%, #042917 100%)',
          }}
        >
          {/* Ambient subtle glow background */}
          <div className="absolute -top-20 -left-20 w-80 h-80 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute top-0 right-0 w-[500px] h-[350px] bg-gradient-to-l from-emerald-400/25 via-emerald-600/15 to-transparent blur-3xl pointer-events-none" />
          <div className="absolute -bottom-10 left-10 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">

            {/* Left Content Column */}
            <div className="lg:col-span-7 space-y-6">

              {/* Badge: Ưu đãi đặc biệt thành viên mới */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-[#86efac] text-xs font-semibold shadow-xs">
                <Gift size={14} className="text-[#4ade80]" />
                <span>Ưu đãi đặc biệt thành viên mới</span>
              </div>

              {/* Headline */}
              <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-white tracking-tight leading-[1.18]">
                Tải app SPACEIN ngay.<br />
                Nhận ngay 50.000đ lượt đỗ đầu tiên!
              </h2>

              {/* Subtitle / Description */}
              <p className="text-sm sm:text-base text-emerald-100/80 font-normal leading-relaxed max-w-xl">
                Trải nghiệm tự động hóa 100% việc đỗ xe. Có mặt trên iOS và Android. Tích hợp trạm sạc điện, dẫn đường thông minh và thanh toán không tiếp xúc.
              </p>

              {/* 3 App Download Buttons with REAL LOGOS */}
              <div className="flex flex-wrap items-center gap-3 pt-2">

                {/* 1. App Store Button (Real Apple Logo) */}
                <a
                  href="#app-store"
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-[12px] bg-white text-gray-900 hover:bg-gray-100 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-md group shrink-0"
                >
                  <img
                    src="/landing/logo-apple.png"
                    alt="App Store"
                    className="w-5 h-auto object-contain shrink-0"
                  />
                  <div className="text-left leading-tight">
                    <span className="text-[10px] text-gray-500 font-medium block">Tải trên</span>
                    <span className="text-xs font-extrabold text-gray-900 block">App Store</span>
                  </div>
                </a>

                {/* 2. Google Play Button (Real Android Logo) */}
                <a
                  href="#google-play"
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-[12px] bg-white text-gray-900 hover:bg-gray-100 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-md group shrink-0"
                >
                  <img
                    src="/landing/logo-android.png"
                    alt="Google Play"
                    className="w-5 h-auto object-contain shrink-0"
                  />
                  <div className="text-left leading-tight">
                    <span className="text-[10px] text-gray-500 font-medium block">Khám phá trên</span>
                    <span className="text-xs font-extrabold text-gray-900 block">Google Play</span>
                  </div>
                </a>

                {/* 3. TRẢI NGHIỆM SPACEIN NGAY Button */}
                <button
                  ref={ctaBtnRef}
                  type="button"
                  onClick={handleExperienceClick}
                  className="btn-landing-green-sweep-white flex items-center gap-2.5 px-5 py-3 rounded-[12px] font-bold text-xs sm:text-sm tracking-wide cursor-pointer shrink-0 group shadow-lg"
                >
                  <span>TRẢI NGHIỆM SPACEIN NGAY</span>
                  <ArrowRight size={15} className="btn-arrow-icon group-hover:translate-x-1 transition-transform shrink-0" />
                </button>

              </div>

            </div>

            {/* Right Photo Column: Hand holding phone with SPACEIN App */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-full max-w-[320px] sm:max-w-[360px] aspect-[3/4] rounded-[24px] overflow-hidden shadow-2xl border border-emerald-400/30 relative group">
                <img
                  src="/landing/cta-phone-app.jpg"
                  alt="Ứng dụng SPACEIN trên smartphone"
                  className="w-full h-full object-cover object-center select-none group-hover:scale-105 transition-transform duration-500"
                />
              </div>
            </div>

          </div>

        </div>
      </div>
    </section>
  );
};

export default CtaBanner;
