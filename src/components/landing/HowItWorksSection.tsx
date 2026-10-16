import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles
} from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { AnimatedMascot } from '../mascot/AnimatedMascot';

gsap.registerPlugin(ScrollTrigger);

// 3 Major Driver Journey Steps with Prominent Navi Mascots
const JOURNEY_STEPS = [
  {
    step: '01',
    mascotType: 'search_magnifier' as const,
    mascotSize: 195,
    title: 'Tìm & Tra cứu chỗ trống',
    userTag: 'Nhanh chóng & Tiện lợi',
    desc: 'Mở ứng dụng hoặc website, nhập điểm đến hoặc để Navi tự động định vị các bãi đỗ xe đối tác gần nhất với tình trạng ô đỗ cập nhật trực tiếp theo thời gian thực.',
    highlights: ['Bản đồ trực quan toàn thành phố', 'Cập nhật số chỗ trống từng giây', 'Dẫn đường tối ưu qua Google Maps'],
  },
  {
    step: '02',
    mascotType: 'booking' as const,
    mascotSize: 195,
    title: 'Đặt trước chỗ đỗ mong muốn',
    userTag: 'Chắc chắn có chỗ',
    desc: 'Chọn vị trí đỗ thuận tiện và đặt trước để giữ làm riêng. Hệ thống sẽ giữ chỗ đẹp đó cho bạn mà không sợ bị xe khác chiếm mất.',
    highlights: ['Ghim vị trí theo biển số xe bạn', '15 phút giữ chỗ miễn phí', 'Hủy đặt chỗ linh hoạt 0 đ phí'],
  },
  {
    step: '03',
    mascotType: 'guide_sign' as const,
    mascotSize: 195,
    title: 'Check-in & Check-out',
    userTag: 'Tự động 100%',
    desc: 'Vào bãi chắc chắn sẽ có chỗ đỗ đẹp nếu đã đặt trước, lúc lấy xe ra cũng không cần phải thanh toán nữa.',
    highlights: ['Barrier nâng tự động trong tích tắc', 'Không cần lấy vé giấy hay thẻ nhựa', 'Khấu trừ tự động qua ví / VietQR'],
  },
];

export const HowItWorksSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useGSAP(() => {
    // 0. Section Header entrance & exit
    gsap.fromTo(
      '.steps-header',
      { y: 30, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.75,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 85%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 1. 3 Major Journey Cards (slide from right to left with stagger & reverse)
    gsap.fromTo(
      '.step-big-card',
      { x: 100, opacity: 0, scale: 0.95 },
      {
        x: 0,
        opacity: 1,
        scale: 1,
        duration: 0.85,
        stagger: 0.18,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 78%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );
  }, { scope: containerRef });

  return (
    <section
      ref={containerRef}
      id="mo-phong-live"
      className="py-24 px-4 sm:px-6 bg-[#f7fdf9] border-b border-[#d1fae5] font-['Be_Vietnam_Pro',sans-serif] overflow-hidden"
    >
      <div className="max-w-[1140px] mx-auto">

        {/* Section Header */}
        <div className="steps-header text-center max-w-3xl mx-auto mb-16 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-[9999px] bg-white border border-[#c6f6d5] text-[#10b981] text-xs font-bold uppercase tracking-wider shadow-xs">
            TỐI GIAN QUÁ TRÌNH
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[38px] font-extrabold tracking-tight text-[#0b3b2c] leading-tight">
            3 Bước đỗ xe nhanh chóng cùng SPACEIN
          </h2>

          <p className="text-base sm:text-lg text-[#64748b] font-normal leading-relaxed">
            Từ tra cứu chỗ trống, khóa giữ chỗ trước khi tới đến mở cổng tự động — Trợ lý Navi đồng hành giúp bạn tiết kiệm 20 phút mỗi ngày.
          </p>
        </div>

        {/* 3 Prominent Step Cards with LARGE ANIMATED MASCOTS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {JOURNEY_STEPS.map((step, idx) => (
            <div
              key={idx}
              className="step-big-card rounded-[22px] bg-white border border-[#d1fae5] p-6 sm:p-7 shadow-[0px_8px_35px_rgba(0,0,0,0.04)] hover:border-[#10b981] hover:shadow-[0px_16px_50px_rgba(16,185,129,0.14)] hover:-translate-y-2 transition-all duration-300 flex flex-col justify-between group"
            >
              <div>
                {/* Large Mascot Showcase Stage */}
                <div className="relative w-full h-56 sm:h-60 rounded-[18px] bg-gradient-to-b from-[#e8f7ee]/80 via-[#f0fbf5]/50 to-white border border-[#c6f6d5]/70 flex items-center justify-center overflow-hidden mb-6 group-hover:border-[#10b981]/50 transition-colors">
                  {/* Subtle pedestal glow */}
                  <div className="absolute inset-0 bg-radial from-emerald-400/20 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 w-36 h-4 bg-emerald-950/10 rounded-full blur-md" />

                  {/* Big Animated Mascot */}
                  <div className="relative z-10 flex justify-center items-center">
                    <AnimatedMascot
                      type={step.mascotType}
                      size={step.mascotSize}
                      floatDuration={3.4 + idx * 0.4}
                      floatDelay={idx * 0.3}
                      floatDistance={7}
                    />
                  </div>

                  {/* Step Number Top-Left Badge: Green background with white text */}
                  <div className="absolute top-3 left-3 w-8 h-8 rounded-[8px] bg-[#10b981] text-white font-extrabold text-xs flex items-center justify-center shadow-xs">
                    {step.step}
                  </div>

                  {/* Consumer-friendly Top-Right Pill */}
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-[#c6f6d5] text-[10px] font-bold text-[#0b3b2c] shadow-xs">
                    {step.userTag}
                  </div>
                </div>



                {/* Step Title */}
                <h3 className="text-xl font-bold text-[#0b3b2c] mb-2.5 leading-snug group-hover:text-[#10b981] transition-colors">
                  {step.title}
                </h3>

                {/* Description */}
                <p className="text-sm text-[#64748b] leading-relaxed mb-4">
                  {step.desc}
                </p>


              </div>


            </div>
          ))}
        </div>

      </div>
    </section>
  );
};

export default HowItWorksSection;
