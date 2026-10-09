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
        ViewBox được tính toán để chứa toàn bộ toà nhà và các khu vực ngoại vi (ramp, cổng):
        X từ -50 đến +50 (rộng 100)
        Y từ -30 đến +30 (cao 60)
      */}
      <svg
        viewBox="-50 -30 100 60"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-xl"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Nền bản đồ (Mặt sàn toà nhà bao gồm cả khu vực phụ trợ xung quanh) */}
        <rect
          x={-48}
          y={-24.5}
          width={96}
          height={52.5}
          fill="var(--bg-surface)"
          stroke="var(--border-main)"
          strokeWidth="0.5"
          rx="1"
        />

        {/* Khu vực Ramp dốc (ở phía Nam, bắt đầu từ z = 21.25) */}
        <rect
          x={-buildingWidth / 2}
          y={BUILDING_CONFIG.ramp.frontZ}
          width={buildingWidth}
          height={BUILDING_CONFIG.ramp.width}
          fill="var(--bg-page)"
          stroke="var(--border-main)"
          strokeWidth="0.2"
        />

        {/* Mũi tên dẫn đường (Directional Arrows - Khớp 100% với mô hình 3D)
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
          <g key={`arrow-${idx}`} transform={`translate(${arrow.x}, ${arrow.y}) rotate(${arrow.rot}) scale(0.6)`} opacity="0.9">
            <path d="M -1.5,-1 L 1.5,0 L -1.5,1 Z" fill="#94a3b8" />
            <line x1="-3.5" y1="0" x2="0" y2="0" stroke="#94a3b8" strokeWidth="0.6" />
          </g>
        ))} */}

        {/* Chú thích các vị trí quan trọng (Landmarks / Hotspots) */}
        <g className="map-landmarks" fontSize="1.8" fontWeight="bold">
          {/* Thang máy (Elevator) */}
          <rect x={-17.6} y={-23.7} width={5.2} height={4.8} fill="var(--bg-surface)" stroke="var(--primary-main)" strokeWidth="0.4" rx="0.5" />
          <text x={-15} y={-21.5} textAnchor="middle" fill="var(--text-main)" fontSize="1.5">
            <tspan x={-15} dy="0">Thang</tspan>
            <tspan x={-15} dy="1.8">máy</tspan>
          </text>

          {/* Cầu thang thoát hiểm (Stairs) */}
          <rect x={35} y={-23} width={5} height={4} fill="var(--bg-surface)" stroke="var(--warning-main)" strokeWidth="0.4" rx="0.5" />
          <text x={38} y={-21.5} textAnchor="middle" fill="var(--text-main)" fontSize="1.5">
            <tspan x={38} dy="0">Thang</tspan>
            <tspan x={38} dy="1.8">bộ</tspan>
          </text>

          {/* Cổng Check-in (Lối vào) */}
          {/* <rect x={-42.8} y={22.3} width={10} height={3} fill="var(--status-avail)" opacity="0.1" rx="0.5" /> */}
          <text x={-38} y={24.5} textAnchor="middle" fill="var(--status-avail)" fontSize="1.6">LỐI VÀO</text>

          {/* Cổng Check-out (Lối ra) */}
          {/* <rect x={27.5} y={22.3} width={10} height={3} fill="var(--status-occ)" opacity="0.1" rx="0.5" /> */}
          <text x={32.5} y={24.5} textAnchor="middle" fill="var(--status-occ)" fontSize="1.6">LỐI RA</text>

          {/* Khu vực Ramp */}
          <text x={0} y={24.5} textAnchor="middle" fill="var(--text-dim)" fontSize="1.8" opacity="0.8">ĐƯỜNG RAMP LÊN / XUỐNG CÁC TẦNG</text>
        </g>

        {/* Vẽ từng ô đỗ xe */}
        {floorSlots.map((slot: any) => {
          // Màu sắc dựa trên trạng thái (Chuẩn theo 3D)
          let color = '#22c55e'; // Xanh lá (Trống)
          if (slot.status === 'occupied') {
            color = '#ef4444'; // Đỏ (Có xe)
          } else if (slot.status === 'reserved') {
            color = '#eab308'; // Vàng (Đã đặt)
          }

          // Kích thước ô đỗ (thu nhỏ 0.1 để tạo khoảng hở cực nhỏ, tránh các cạnh đè lên nhau)
          const w = (slot.width || 2.5) - 0.1;
          const h = (slot.length || 5.0) - 0.1;

          // Trục Y trong 2D chính là trục Z trong 3D
          const x = slot.position.x;
          const y = slot.position.z;
          // Góc xoay: Three.js dùng Radian. Đổi sang Degree cho SVG.
          const rotationDeg = (slot.rotationY * 180) / Math.PI;

          const label = `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
          
          // Phân loại ô đỗ dọc (đứng) hay ngang dựa trên góc xoay
          // rotationY = 0 hoặc PI (Bắc/Nam): cos = 1 hoặc -1 -> ô đỗ đứng (dọc)
          // rotationY = PI/2 (Đông/Tây): cos = 0 -> ô đỗ nằm ngang
          const isVerticalSlot = Math.abs(Math.cos(slot.rotationY)) > 0.5;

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
                fill={color}
                fillOpacity="0.15"
                stroke={color}
                strokeWidth="0.2"
                rx="0.3"
              />

              {/* Tên ô đỗ (Luôn hiển thị thẳng đứng hướng về người xem bằng cách xoay ngược lại góc của thẻ <g>) */}
              <text
                x="0"
                y="0"
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--text-main)"
                fontSize={isVerticalSlot ? "0.9" : "1.1"}
                fontWeight="600"
                style={{ userSelect: 'none' }}
                transform={`rotate(${rotationDeg})`}
              >
                {isVerticalSlot ? (
                  <>
                    <tspan x="0" dy="-0.4em">{slot.rowCode}</tspan>
                    <tspan x="0" dy="1.1em">{String(slot.col).padStart(2, '0')}</tspan>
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
