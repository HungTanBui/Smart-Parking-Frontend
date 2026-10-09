import React, { useMemo } from 'react';
// @ts-ignore
import { generateBuildingSlots, BUILDING_CONFIG } from '@/three-engine/building/data/buildingConfig.js';

interface ParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
}

export const ParkingSVGMap: React.FC<ParkingSVGMapProps> = ({ 
  lotId: _lotId, 
  floorId, 
  onSlotSelect, 
  className = '' 
}) => {
  // 1. Dùng chung Nguồn dữ liệu (Single Source of Truth)
  const allSlots = useMemo(() => generateBuildingSlots(), []);
  
  // 2. Lọc danh sách ô đỗ theo tầng hiện tại (Nếu không chọn tầng, mặc định là Tầng G)
  const activeFloorIndex = floorId !== null ? floorId : 0;
  const floorSlots = useMemo(() => {
    return allSlots.filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [allSlots, activeFloorIndex]);

  // 3. Kích thước toà nhà từ config
  const buildingWidth = BUILDING_CONFIG.dimensions.width; // 86
  const buildingDepth = BUILDING_CONFIG.dimensions.depth; // 42

  return (
    <div className={`parking-svg-container relative w-full h-full flex items-center justify-center p-4 bg-[var(--scene-bg)] ${className}`}>
      {/* 
        ViewBox được tính toán để chứa toàn bộ toà nhà:
        X từ -45 đến +45 (rộng 90)
        Y từ -25 đến +25 (cao 50)
        Điều này tự động khớp với toạ độ x, z của Three.js
      */}
      <svg 
        viewBox="-45 -25 90 50" 
        xmlns="http://www.w3.org/2000/svg" 
        className="w-full h-full drop-shadow-xl"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Nền bản đồ (Mặt sàn toà nhà) */}
        <rect 
          x={-buildingWidth / 2} 
          y={-buildingDepth / 2} 
          width={buildingWidth} 
          height={buildingDepth} 
          fill="var(--bg-surface)" 
          stroke="var(--border-main)" 
          strokeWidth="0.5" 
          rx="1"
        />

        {/* Khu vực Ramp dốc (ở phía Nam z = 21.25) */}
        <rect 
          x={-buildingWidth / 2} 
          y={BUILDING_CONFIG.ramp.frontZ - BUILDING_CONFIG.ramp.width} 
          width={buildingWidth} 
          height={BUILDING_CONFIG.ramp.width} 
          fill="var(--bg-page)" 
          stroke="var(--border-main)" 
          strokeWidth="0.2"
        />

        {/* Mũi tên dẫn đường (Directional Arrows - Khớp 100% với mô hình 3D) */}
        {[
          // Làn xe phía Nam (South Aisle y = 9.4) -> Hướng Đông (rot = 0)
          { x: -16, y: 9.4, rot: 0 },
          { x: 2, y: 9.4, rot: 0 },
          { x: 18, y: 9.4, rot: 0 },
          // Góc Đông Nam (rẽ lên Bắc)
          { x: 31.5, y: 9.4, rot: 270 },

          // Làn xe phía Đông (East Aisle x = 31.5) -> Hướng Bắc (rot = 270)
          { x: 31.5, y: 14.5, rot: 270 },
          { x: 31.5, y: 1, rot: 270 },
          // Góc Đông Bắc (rẽ sang Tây)
          { x: 31.5, y: -10, rot: 180 },

          // Làn xe phía Bắc (North Aisle y = -10.3) -> Hướng Tây (rot = 180)
          { x: 20, y: -10.3, rot: 180 },
          { x: 2, y: -10.3, rot: 180 },
          { x: -16, y: -10.3, rot: 180 },
          // Góc Tây Bắc (rẽ xuống Nam)
          { x: -31.5, y: -10.3, rot: 90 },

          // Làn xe phía Tây (West Aisle x = -32.5) -> Hướng Nam (rot = 90)
          { x: -32.5, y: -1, rot: 90 },
          // Góc Tây Nam (rẽ sang Đông)
          { x: -32, y: 9.4, rot: 0 },
          // Lối rẽ xuống ramp ở các tầng dưới
          { x: -33.5, y: 12.5, rot: 90 }
        ].map((arrow, idx) => (
          <g key={`arrow-${idx}`} transform={`translate(${arrow.x}, ${arrow.y}) rotate(${arrow.rot})`} opacity="0.25">
            <path d="M -1.5,-1 L 1.5,0 L -1.5,1 Z" fill="var(--text-main)" />
            <line x1="-3.5" y1="0" x2="0" y2="0" stroke="var(--text-main)" strokeWidth="0.4" />
          </g>
        ))}

        {/* Vẽ từng ô đỗ xe */}
        {floorSlots.map((slot: any) => {
          // Màu sắc dựa trên trạng thái (Chuẩn theo 3D)
          let color = '#22c55e'; // Xanh lá (Trống)
          let bgColor = 'rgba(34, 197, 94, 0.2)';
          
          if (slot.status === 'occupied') {
            color = '#ef4444'; // Đỏ (Có xe)
            bgColor = 'rgba(239, 68, 68, 0.2)';
          } else if (slot.status === 'reserved') {
            color = '#eab308'; // Vàng (Đã đặt)
            bgColor = 'rgba(234, 179, 8, 0.2)';
          }

          // Kích thước ô đỗ
          const w = slot.width || 2.5;
          const h = slot.length || 5.0;
          
          // Trục Y trong 2D chính là trục Z trong 3D
          const x = slot.position.x;
          const y = slot.position.z;
          // Góc xoay: Three.js dùng Radian. Đổi sang Degree cho SVG.
          const rotationDeg = (slot.rotationY * 180) / Math.PI;

          // Tính toán khoảng không gian chiều ngang khả dụng cho text thẳng đứng
          // (Dựa vào hình chiếu của khung chữ nhật khi bị xoay)
          const availableWidth = w * Math.abs(Math.cos(slot.rotationY)) + h * Math.abs(Math.sin(slot.rotationY));
          
          const label = `${slot.rowCode}${slot.col}`;
          // Kích thước chữ (1.1) -> mỗi ký tự rộng khoảng ~0.65
          const estimatedTextWidth = label.length * 0.65;
          const isTooLong = estimatedTextWidth > availableWidth * 0.9; // Quá 90% chiều rộng cho phép

          return (
            <g 
              key={slot.id} 
              id={slot.id}
              className="cursor-pointer transition-all hover:opacity-80"
              transform={`translate(${x}, ${y}) rotate(${-rotationDeg})`}
              onClick={() => onSlotSelect?.(slot)}
            >
              {/* Khung ô đỗ xe (Căn giữa tại toạ độ x,y) */}
              <rect 
                x={-w / 2} 
                y={-h / 2} 
                width={w} 
                height={h} 
                fill={bgColor} 
                stroke={color} 
                strokeWidth="0.2" 
                rx="0.2"
              />
              
              {/* Tên ô đỗ (Luôn hiển thị thẳng đứng hướng về người xem bằng cách xoay ngược lại góc của thẻ <g>) */}
              <text 
                x="0" 
                y="0" 
                textAnchor="middle" 
                dominantBaseline="central"
                fill={color} 
                fontSize={isTooLong ? "0.9" : "1.1"}
                fontWeight="bold"
                style={{ userSelect: 'none' }}
                transform={`rotate(${rotationDeg})`}
              >
                {isTooLong ? (
                  <>
                    <tspan x="0" dy="-0.4em">{slot.rowCode}</tspan>
                    <tspan x="0" dy="1.1em">{slot.col}</tspan>
                  </>
                ) : (
                  label
                )}
              </text>
            </g>
          );
        })}

        {/* P-Bot đứng chào ở lối vào mặt bằng 2D */}
        <g transform="translate(-36, 17)" className="select-none pointer-events-none">
          <image href="/mascot/pbot_waving.png" x="-2.2" y="-3.2" width="4.4" height="4.4" />
          <rect x="-7.5" y="1.5" width="15" height="2.4" rx="0.6" fill="var(--bg-surface)" stroke="var(--primary)" strokeWidth="0.15" />
          <text x="0" y="3.1" textAnchor="middle" fill="var(--primary)" fontSize="1.0" fontWeight="bold">
            P-Bot Chào Bạn! 👋
          </text>
        </g>
      </svg>
    </div>
  );
};

export default ParkingSVGMap;
