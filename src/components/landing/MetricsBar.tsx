import React, { useRef, useState } from 'react';
import { Clock, Cpu, ShieldCheck, Zap } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

export const MetricsBar: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [val1, setVal1] = useState(0);
  const [val2, setVal2] = useState(0);
  const [val4, setVal4] = useState(0);

  useGSAP(() => {
    // 1. Entrance and Exit transitions with dynamic toggleActions
    gsap.fromTo(
      '.metric-cell',
      { y: 45, opacity: 0, scale: 0.94 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.75,
        stagger: 0.15,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 85%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );

    // 2. GSAP Animated Numerical Counters (re-runs when scrolling back and forth)
    const counterObj = { count1: 0, count2: 0, count4: 0 };

    ScrollTrigger.create({
      trigger: containerRef.current,
      start: 'top 85%',
      end: 'bottom 15%',
      onEnter: () => {
        gsap.to(counterObj, {
          count1: 50,
          count2: 12000,
          count4: 100,
          duration: 1.8,
          ease: 'power2.out',
          overwrite: 'auto',
          onUpdate: () => {
            setVal1(Math.round(counterObj.count1));
            setVal2(Math.round(counterObj.count2));
            setVal4(Math.round(counterObj.count4));
          },
        });
      },
      onEnterBack: () => {
        gsap.to(counterObj, {
          count1: 50,
          count2: 12000,
          count4: 100,
          duration: 1.8,
          ease: 'power2.out',
          overwrite: 'auto',
          onUpdate: () => {
            setVal1(Math.round(counterObj.count1));
            setVal2(Math.round(counterObj.count2));
            setVal4(Math.round(counterObj.count4));
          },
        });
      },
      onLeave: () => {
        gsap.to(counterObj, {
          count1: 0,
          count2: 0,
          count4: 0,
          duration: 0.4,
          ease: 'power1.in',
          overwrite: 'auto',
          onUpdate: () => {
            setVal1(Math.round(counterObj.count1));
            setVal2(Math.round(counterObj.count2));
            setVal4(Math.round(counterObj.count4));
          },
        });
      },
      onLeaveBack: () => {
        gsap.to(counterObj, {
          count1: 0,
          count2: 0,
          count4: 0,
          duration: 0.4,
          ease: 'power1.in',
          overwrite: 'auto',
          onUpdate: () => {
            setVal1(Math.round(counterObj.count1));
            setVal2(Math.round(counterObj.count2));
            setVal4(Math.round(counterObj.count4));
          },
        });
      },
    });
  }, { scope: containerRef });

  const formatThousands = (num: number) => {
    return num.toLocaleString('vi-VN');
  };

  return (
    <section
      ref={containerRef}
      className="py-14 px-4 sm:px-6 bg-[#f7fdf9] border-b border-[#d1fae5] font-['Be_Vietnam_Pro',sans-serif]"
    >
      <div className="max-w-[1080px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-4 divide-y md:divide-y-0 md:divide-x divide-[#d1fae5]">

          {/* Cell 1: 50+ */}
          <div className="metric-cell pt-6 md:pt-0 px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center space-y-1.5 group">
            <div className="flex items-center justify-center gap-2.5">
              <span className="text-3xl sm:text-4xl font-extrabold text-[#0b3b2c] tracking-tight group-hover:text-[#10b981] transition-colors tabular-nums">
                {val1}+
              </span>

            </div>
            <h4 className="text-sm font-bold text-[#0b3b2c]">Bãi đỗ xe đối tác</h4>
            <p className="text-xs text-[#64748b] leading-relaxed font-normal max-w-[280px]">
              Trung tâm thương mại lớn, tòa nhà văn phòng và sân bay toàn thành phố.
            </p>
          </div>

          {/* Cell 2: 12.000+ */}
          <div className="metric-cell pt-6 md:pt-0 px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center space-y-1.5 group">
            <div className="flex items-center justify-center gap-2.5">
              <span className="text-3xl sm:text-4xl font-extrabold text-[#0b3b2c] tracking-tight group-hover:text-[#10b981] transition-colors tabular-nums">
                {formatThousands(val2)}+
              </span>

            </div>
            <h4 className="text-sm font-bold text-[#0b3b2c]">Chỗ đỗ xe trực tuyến</h4>
            <p className="text-xs text-[#64748b] leading-relaxed font-normal max-w-[280px]">
              Cập nhật tình trạng trống liên tục theo từng giây, không lo hết chỗ đột ngột.
            </p>
          </div>

          {/* Cell 3: 100% */}
          <div className="metric-cell pt-6 md:pt-0 px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center space-y-1.5 group">
            <div className="flex items-center justify-center gap-2.5">
              <span className="text-3xl sm:text-4xl font-extrabold text-[#0b3b2c] tracking-tight group-hover:text-[#10b981] transition-colors tabular-nums">
                {val4}%
              </span>

            </div>
            <h4 className="text-sm font-bold text-[#0b3b2c]">Cam kết giữ chỗ khi đặt trước</h4>
            <p className="text-xs text-[#64748b] leading-relaxed font-normal max-w-[280px]">
              Vị trí đỗ được giữ riêng cho bạn trong 15 phút, không lo bị xe khác chiếm chỗ.
            </p>
          </div>

        </div>
      </div>
    </section>
  );
};

export default MetricsBar;
