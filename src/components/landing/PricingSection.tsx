import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { AnimatedMascot } from '../mascot/AnimatedMascot';

gsap.registerPlugin(ScrollTrigger);

export const PricingSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    // 0. Badge reveal
    gsap.fromTo(
      '.pricing-badge',
      { y: 25, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.65,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 85%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 1. Mascot zoom & pop
    gsap.fromTo(
      '.pricing-mascot',
      { scale: 0.75, opacity: 0, x: -40 },
      {
        scale: 1,
        opacity: 1,
        x: 0,
        duration: 0.85,
        ease: 'back.out(1.5)',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 80%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 2. Right text column slide
    gsap.fromTo(
      '.pricing-content',
      { x: 45, opacity: 0 },
      {
        x: 0,
        opacity: 1,
        duration: 0.85,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 80%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );
  }, { scope: containerRef });

  return (
    <section
      ref={containerRef}
      id="bang-gia"
      className="py-20 sm:py-28 px-4 sm:px-6 bg-[#e8f7ee] text-[#0b3b2c] font-['Be_Vietnam_Pro',sans-serif]"
    >
      <div className="max-w-[1040px] mx-auto">
        {/* Chỉ đưa chữ MINH BẠCH & CÔNG KHAI ra giữa như các phần trên */}
        <div className="pricing-badge text-center mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-[9999px] bg-white border border-[#c6f6d5] text-[#10b981] text-xs font-bold uppercase tracking-wider shadow-xs">
            MINH BẠCH & CÔNG KHAI
          </div>
        </div>

        {/* Một hàng duy nhất trên nền xanh: Bên trái là animation, bên phải là tiêu đề & nội dung */}
        <div className="flex flex-col md:flex-row items-center justify-center gap-10 md:gap-16">
          {/* Bên trái: Hoạt ảnh mascot */}
          <div className="pricing-mascot shrink-0 flex items-center justify-center">
            <AnimatedMascot
              type="payment_mobile"
              size={300}
              floatDuration={3.6}
              floatDistance={8}
            />
          </div>

          {/* Bên phải: Dòng chữ giá cả minh bạch */}
          <div className="pricing-content flex-1 space-y-4 text-center md:text-left">
            <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#0b3b2c] tracking-tight leading-tight">
              Biểu phí niêm yết rõ ràng, thanh toán đặt chỗ nhanh chóng
            </h2>

            <p className="text-base sm:text-lg text-[#64748b] leading-relaxed max-w-xl">
              Mỗi bãi đỗ niêm yết mức giá công khai và hiển thị ngay trên ứng dụng trước khi bạn xác nhận đặt chỗ.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default PricingSection;
