import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  Lock,
  Camera,
  CreditCard,
  ArrowRight
} from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { motion } from 'framer-motion';

gsap.registerPlugin(ScrollTrigger);

interface CapabilityItem {
  icon: React.ReactNode;
  title: string;
  desc: string;
  tag: string;
}

const LEFT_CAPABILITIES: CapabilityItem[] = [
  {
    icon: <Camera size={24} className="text-[#10b981]" />,
    title: 'Cập nhật trạng thái tức thì',
    desc: 'Hệ thống luôn cập nhật real-time tình trạng các bãi đỗ để người dùng có thể tìm kiếm bãi đỗ phù hợp.',
    tag: 'Không cần dừng xe',
  },
  {
    icon: <Layers size={24} className="text-[#10b981]" />,
    title: 'Bản đồ 3D/2D trực quan',
    desc: 'Quan sát trực quan toàn bộ mặt bằng và từng tầng hầm, hiển thị rõ vị trí ô còn trống cùng hướng dẫn luồng di chuyển tối ưu nhất.',
    tag: 'Sơ đồ 3D trực quan',
  },
];

const RIGHT_CAPABILITIES: CapabilityItem[] = [
  {
    icon: <Lock size={24} className="text-[#10b981]" />,
    title: 'Thuật toán tìm bãi đỗ trống và gần nhất',
    desc: 'Không lo hết chỗ, thuật toán của hệ thống sẽ tìm cho bạn chỗ đỗ trống và gần nhất, đảm bảo 100% có chỗ đỗ.',
    tag: 'Chắc chắn có chỗ',
  },
  {
    icon: <CreditCard size={24} className="text-[#10b981]" />,
    title: 'Thao tác tiện hơn với Navi AI',
    desc: 'Là một hệ thống thông minh, Navi giúp bạn tìm bãi đỗ nhanh chóng và hỗ trợ đặt chỗ dễ dàng hơn, chỉ cần một câu lệnh.',
    tag: 'Thao tác dễ dàng',
  },
];

export const FeaturesSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useGSAP(() => {
    // 0. Section Header entrance & exit
    gsap.fromTo(
      '.feature-header',
      { y: 35, opacity: 0 },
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

    // 1. Left capability cards slide in from left & reverse out
    gsap.fromTo(
      '.left-capability-card',
      { x: -60, opacity: 0, scale: 0.95 },
      {
        x: 0,
        opacity: 1,
        scale: 1,
        duration: 0.85,
        stagger: 0.16,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 78%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 2. Center mascot zooms and pops in with elastic/back ease & reverse out
    gsap.fromTo(
      '.center-mascot-img',
      { scale: 0.7, opacity: 0 },
      {
        scale: 1,
        opacity: 1,
        duration: 0.9,
        ease: 'back.out(1.6)',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 78%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 3. Right capability cards slide in from right & reverse out
    gsap.fromTo(
      '.right-capability-card',
      { x: 60, opacity: 0, scale: 0.95 },
      {
        x: 0,
        opacity: 1,
        scale: 1,
        duration: 0.85,
        stagger: 0.16,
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
      id="nang-luc-mang-luoi"
      className="py-24 px-4 sm:px-6 bg-[#e8f7ee] text-[#0b3b2c] font-['Be_Vietnam_Pro',sans-serif] overflow-hidden"
    >
      <div className="max-w-[1140px] mx-auto">

        {/* Section Header */}
        <div className="feature-header text-center max-w-3xl mx-auto mb-16 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-[9999px] bg-white border border-[#c6f6d5] text-[#10b981] text-xs font-bold uppercase tracking-wider shadow-xs">
            TRẢI NGHIỆM ĐỖ XE THẾ HỆ MỚI
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[50px] font-extrabold tracking-tight text-[#0b3b2c] leading-tight">
            Mạng lưới thông minh toàn diện
          </h2>

          <p className="text-base sm:text-lg text-[#64748b] font-normal leading-relaxed">
            Kết nối camera nhận diện, cảm biến thời gian thực và Trợ lý Navi vào một trải nghiệm đỗ xe liền mạch từ lúc xuất phát đến khi rời bãi.
          </p>
        </div>

        {/* Central Mascot Feature Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">

          {/* Left Column: 2 Product Capability Cards */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {LEFT_CAPABILITIES.map((item, idx) => (
              <div
                key={idx}
                onClick={() => navigate('/lots/lot-central')}
                className="left-capability-card rounded-[16px] bg-white p-6 sm:p-7 shadow-[0px_6px_35px_rgba(0,0,0,0.04)] border border-[#d1fae5] hover:border-[#10b981] hover:shadow-[0px_12px_45px_rgba(16,185,129,0.12)] hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">

                  </div>

                  <h3 className="text-lg sm:text-[19px] font-bold text-[#0b3b2c] mb-2 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-sm text-[#64748b] font-normal leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-[#f0fbf5] flex items-center justify-between text-xs font-bold text-[#10b981]">
                  <span>Khám phá tính năng</span>
                  <ArrowRight size={14} />
                </div>
              </div>
            ))}
          </div>

          {/* Center Column: Standalone Mascot Navi (Large prominent visual showcase) */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center py-4 lg:py-0">
            <div className="center-mascot-img relative w-full max-w-[360px] flex flex-col items-center">
              {/* Subtle emerald ambient aura */}
              <div className="absolute inset-0 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none -z-10" />

              {/* Standalone Cutout Navi */}
              <motion.img
                src="/mascot/pbot_network_center.png"
                alt="Trợ lý ảo Navi AI điều phối hệ thống SPACEIN"
                className="w-full max-w-[340px] h-auto object-contain drop-shadow-[0_20px_35px_rgba(6,35,25,0.14)] select-none"
                animate={{ y: [0, -8, 0], rotate: [0, 0.6, -0.6, 0] }}
                transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
                whileHover={{ scale: 1.04, y: -12, transition: { duration: 0.25 } }}
              />

              {/* Pill Status Badge */}
              <div className="mt-3 py-1.5 px-4 rounded-full bg-white/95 backdrop-blur-md border border-[#c6f6d5] shadow-sm flex items-center gap-2.5">
                <span className="text-xs font-bold text-[#0b3b2c]">Trợ lý Navi AI</span>
              </div>
            </div>
          </div>

          {/* Right Column: 2 Product Capability Cards */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {RIGHT_CAPABILITIES.map((item, idx) => (
              <div
                key={idx}
                onClick={() => navigate('/lots/lot-central')}
                className="right-capability-card rounded-[16px] bg-white p-6 sm:p-7 shadow-[0px_6px_40px_rgba(0,0,0,0.04)] border border-[#d1fae5] hover:border-[#10b981] hover:shadow-[0px_12px_45px_rgba(16,185,129,0.12)] hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col justify-between"
              >
                <div>


                  <h3 className="text-lg sm:text-[20px] font-bold text-[#0b3b2c] mb-2 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-sm text-[#64748b] font-normal leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-[#f0fbf5] flex items-center justify-between text-xs font-bold text-[#10b981]">
                  <span>Xem chi tiết tính năng</span>
                  <ArrowRight size={14} />
                </div>
              </div>
            ))}
          </div>

        </div>

      </div>
    </section>
  );
};

export default FeaturesSection;
