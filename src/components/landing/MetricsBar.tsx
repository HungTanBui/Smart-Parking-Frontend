import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ParkingLotService } from '@/services/api/parking-lot.service';

gsap.registerPlugin(ScrollTrigger);

/**
 * Landing metric: the number of lots, read from the public lot API (real data only, Khôi 28/11). The former user count and
 * "100%" had no source and were removed; when the count cannot be read the band is not shown rather than a made-up number.
 */
export const MetricsBar: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [lotCount, setLotCount] = useState<number | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let alive = true;
    ParkingLotService.getParkingLots({ pageSize: 1 })
      .then((res) => { if (alive && res.totalCount > 0) setLotCount(res.totalCount); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useGSAP(() => {
    if (lotCount === null) return;
    gsap.fromTo(
      '.metric-cell',
      { y: 45, opacity: 0, scale: 0.94 },
      { y: 0, opacity: 1, scale: 1, duration: 0.75, ease: 'power3.out', scrollTrigger: { trigger: containerRef.current, start: 'top 85%' } },
    );
    const counter = { value: 0 };
    ScrollTrigger.create({
      trigger: containerRef.current,
      start: 'top 85%',
      onEnter: () => gsap.to(counter, { value: lotCount, duration: 1.8, ease: 'power2.out', onUpdate: () => setShown(Math.round(counter.value)) }),
    });
  }, { scope: containerRef, dependencies: [lotCount] });

  if (lotCount === null) return null;

  return (
    <section ref={containerRef} className="py-14 px-4 sm:px-6 bg-[#f7fdf9] border-b border-[#d1fae5]">
      <div className="max-w-[1080px] mx-auto">
        <div className="metric-cell px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center space-y-1.5 group">
          <span className="text-3xl sm:text-4xl font-extrabold text-[#0b3b2c] tracking-tight group-hover:text-[#10b981] transition-colors tabular-nums">
            {shown.toLocaleString('vi-VN')}
          </span>
          <h4 className="text-sm font-bold text-[#0b3b2c]">Bãi đỗ xe trên SPACEIN</h4>
          <p className="text-xs text-[#64748b] leading-relaxed font-normal max-w-[280px]">
            Đặt chỗ trước, xem chỗ trống và giá theo thời gian thực.
          </p>
        </div>
      </div>
    </section>
  );
};

export default MetricsBar;
