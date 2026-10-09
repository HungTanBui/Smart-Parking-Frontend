import React from 'react';
import { motion } from 'framer-motion';

export type MascotType =
  | 'traffic_barrier'   // Điều phối giao thông & Barrier tự động
  | 'search_magnifier'  // Tra cứu và tìm kiếm chỗ trống
  | 'guide_sign'        // Xin chào & hướng dẫn giữ chỗ
  | 'booking'           // Đặt chỗ trước (Booking) qua ứng dụng
  | 'payment_mobile'    // Thanh toán tự động không chạm
  | 'network_center'    // Trung tâm điều hành Navi AI
  | 'car_hero';         // Navi lái xe thông minh

interface AnimatedMascotProps {
  type: MascotType;
  alt?: string;
  className?: string;
  size?: number | string;
  floatDelay?: number;
  floatDuration?: number;
  floatDistance?: number;
}

const MASCOT_SOURCES: Record<MascotType, { src: string; defaultAlt: string }> = {
  traffic_barrier: {
    src: '/mascot/pbot_traffic_barrier.png',
    defaultAlt: 'Trợ lý Navi điều phối làn & Barrier tự động',
  },
  search_magnifier: {
    src: '/mascot/pbot_search_magnifier.png',
    defaultAlt: 'Trợ lý Navi tra cứu vị trí & Định vị GPS 5km',
  },
  guide_sign: {
    src: '/mascot/pbot_guide_sign.png',
    defaultAlt: 'Trợ lý Navi hướng dẫn lối đỗ & Khóa giữ chỗ',
  },
  booking: {
    src: '/mascot/pbot_booking.png',
    defaultAlt: 'Trợ lý Navi đặt chỗ trước và giữ vị trí',
  },
  payment_mobile: {
    src: '/mascot/pbot_payment_mobile.png',
    defaultAlt: 'Trợ lý Navi thanh toán không chạm VietQR & PayOS',
  },
  network_center: {
    src: '/mascot/pbot_network_center.png',
    defaultAlt: 'Trợ lý ảo Navi AI điều phối trung tâm',
  },
  car_hero: {
    src: '/mascot/pbot_car_hero.png',
    defaultAlt: 'Trợ lý Navi lái xe thông minh',
  },
};

export const AnimatedMascot: React.FC<AnimatedMascotProps> = ({
  type,
  alt,
  className = '',
  size = '100%',
  floatDelay = 0,
  floatDuration = 3.5,
  floatDistance = 6,
}) => {
  const { src, defaultAlt } = MASCOT_SOURCES[type];

  return (
    <div className={`inline-block select-none pointer-events-none ${className}`}>
      <motion.img
        src={src}
        alt={alt || defaultAlt}
        draggable={false}
        style={{ width: typeof size === 'number' ? `${size}px` : size }}
        className="h-auto object-contain drop-shadow-[0_12px_24px_rgba(6,35,25,0.12)]"
        animate={{
          y: [0, -floatDistance, 0],
          rotate: [0, 0.8, -0.8, 0],
        }}
        transition={{
          duration: floatDuration,
          delay: floatDelay,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
    </div>
  );
};

export default AnimatedMascot;
