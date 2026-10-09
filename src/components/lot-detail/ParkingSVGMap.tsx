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
  // 1. Nguồn dữ liệu slot đồng bộ 100% với mô hình 3D
  const allSlots = useMemo(() => generateBuildingSlots(), []);

  // 2. Lọc danh sách ô đỗ theo tầng hiện tại (Nếu không chọn, mặc định là Tầng G)
  const activeFloorIndex = floorId !== null ? floorId : 0;
  const floorSlots = useMemo(() => {
    return allSlots.filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [allSlots, activeFloorIndex]);

  // 3. Kích thước toà nhà từ config
  const buildingWidth = BUILDING_CONFIG.dimensions.width; // 86m (-43 đến +43)
  const buildingDepth = BUILDING_CONFIG.dimensions.depth; // 42m (-21 đến +21)

  return (
    <div className={`parking-svg-container relative w-full h-full flex items-center justify-center p-2 bg-[var(--scene-bg)] select-none overflow-hidden ${className}`}>
      {/* 
        ViewBox bao quát toà nhà và các lối di chuyển:
        X: -50 đến +50 (rộng 100m)
        Y: -28 đến +30 (cao 58m)
      */}
      <svg
        viewBox="-50 -28 100 58"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full max-h-[88vh]"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {/* Mũi tên giao thông nhỏ và mảnh */}
          <marker id="arrow-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted)" opacity="0.45" />
          </marker>
          <marker id="arrow-red-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" />
          </marker>
          <marker id="arrow-green-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
          </marker>
          <marker id="arrow-blue-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#0284c7" />
          </marker>
        </defs>

        {/* ── 1. SÀN VÀ KHU VỰC TOÀ NHÀ ────────────────────────────────────── */}
        {/* Mặt sàn toà nhà */}
        <rect
          x={-buildingWidth / 2}
          y={-buildingDepth / 2}
          width={buildingWidth}
          height={buildingDepth}
          fill="var(--bg-surface)"
          stroke="var(--border-main)"
          strokeWidth="0.4"
          rx="0.5"
        />

        {/* Khu vực Ramp dốc phía Nam */}
        <rect
          x={-buildingWidth / 2}
          y={BUILDING_CONFIG.ramp.frontZ}
          width={buildingWidth}
          height={BUILDING_CONFIG.ramp.width}
          fill="var(--bg-page)"
          stroke="var(--border-main)"
          strokeWidth="0.25"
        />

        {/* ── 2. MŨI TÊN DẪN ĐƯỜNG NỘI BỘ (NHỎ VÀ MẢNH) ──────────────────── */}
        <g className="traffic-arrows-slim" opacity="0.4">
          {/* Làn Nam (y = 9.4) -> Hướng Đông ➔ */}
          <line x1="-20" y1="9.4" x2="-14" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="-4" y1="9.4" x2="2" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="12" y1="9.4" x2="18" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

          {/* Làn Đông (x = 32.5) -> Hướng Bắc ⬆ */}
          <line x1="32.5" y1="6" x2="32.5" y2="0" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="32.5" y1="-3" x2="32.5" y2="-8" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

          {/* Làn Bắc (y = -10.3) -> Hướng Tây ⬅ */}
          <line x1="18" y1="-10.3" x2="12" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="2" y1="-10.3" x2="-4" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="-14" y1="-10.3" x2="-20" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

          {/* Làn Tây (x = -32.5) -> Hướng Nam ⬇ */}
          <line x1="-32.5" y1="-6" x2="-32.5" y2="0" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
          <line x1="-32.5" y1="3" x2="-32.5" y2="7" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        </g>

        {/* ── 3. KHUNG TRẮNG CHỮ ĐEN: THANG MÁY & THANG BỘ (RÕ NÉT DỄ NHÌN) ── */}
        {/* Thang máy: Tọa độ X = -15, Y = -22.5 (ở giữa N08 và N09) */}
        <g transform="translate(-15, -22.5)">
          <rect
            x="-6.5"
            y="-1.8"
            width="13"
            height="3.6"
            rx="0.6"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="0.3"
          />
          <text
            x="0"
            y="0.6"
            textAnchor="middle"
            fill="#000000"
            fontSize="1.5"
            fontWeight="bold"
          >
            Thang máy
          </text>
        </g>

        {/* Thang bộ: Tọa độ X = 37.0, Y = -22.5 (bên phải N23) */}
        <g transform="translate(37, -22.5)">
          <rect
            x="-6"
            y="-1.8"
            width="12"
            height="3.6"
            rx="0.6"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="0.3"
          />
          <text
            x="0"
            y="0.6"
            textAnchor="middle"
            fill="#000000"
            fontSize="1.5"
            fontWeight="bold"
          >
            Thang bộ
          </text>
        </g>

        {/* ── 4. CHÚ THÍCH LỐI RA / VÀO VÀ ĐƯỜNG RAMP THEO TỪNG TẦNG ───────── */}
        {/* A. TẦNG G (GROUND) */}
        {activeFloorIndex === 0 && (
          <g className="ground-labels">
            {/* LỐI VÀO: Mũi tên chỉ lên, chữ ở dưới */}
            <line x1="-38" y1="21.5" x2="-38" y2="15.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
            <text x="-38" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.5" fontWeight="bold">
              LỐI VÀO
            </text>

            {/* ĐƯỜNG RAMP LÊN CÁC TẦNG */}
            <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.4" fontWeight="600">
              ĐƯỜNG RAMP LÊN CÁC TẦNG
            </text>

            {/* LỐI RA (EXIT): Đúng vị trí mũi tên đỏ sang phải */}
            <line x1="22" y1="9.4" x2="35" y2="9.4" stroke="#ef4444" strokeWidth="0.4" markerEnd="url(#arrow-red-slim)" />
            <text x="37" y="10.0" fill="#ef4444" fontSize="1.6" fontWeight="bold">
              EXIT
            </text>
          </g>
        )}

        {/* B. CÁC TẦNG KHÁC (TẦNG 1, TẦNG 2) */}
        {(activeFloorIndex === 1 || activeFloorIndex === 2) && (
          <g className="level-labels">
            {/* LỐI VÀO TỪ DỐC LÊN: Mũi tên chỉ lên qua khoảng trống, chữ ở DƯỚI (không đè lên ô đỗ) */}
            <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
            <text x="28" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">
              LỐI VÀO (TỪ DỐC LÊN)
            </text>

            {/* LỐI LÊN TẦNG TIẾP THEO: Mũi tên dọc CHỈ XUỐNG VÀ CHỮ Ở DƯỚI theo đúng yêu cầu */}
            <line x1="-36" y1="13.0" x2="-36" y2="20.5" stroke="#0284c7" strokeWidth="0.4" markerEnd="url(#arrow-blue-slim)" />
            <text x="-36" y="24.5" textAnchor="middle" fill="#0284c7" fontSize="1.3" fontWeight="bold">
              LÊN TẦNG {activeFloorIndex + 1}
            </text>

            {/* ĐƯỜNG RAMP Ở GIỮA */}
            <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.3" fontWeight="600">
              ĐƯỜNG RAMP
            </text>
          </g>
        )}

        {/* C. SÂN THƯỢNG (ROOFTOP) */}
        {activeFloorIndex === 3 && (
          <g className="rooftop-labels">
            {/* LỐI VÀO SÂN THƯỢNG: Mũi tên chỉ lên, chữ ở dưới */}
            <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
            <text x="28" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">
              LỐI VÀO SÂN THƯỢNG
            </text>

            <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.3" fontWeight="600">
              ĐƯỜNG RAMP
            </text>
          </g>
        )}

        {/* ── 5. VẼ CÁC Ô ĐỖ XE ────────────────────────────────────────────── */}
        {floorSlots.map((slot: any) => {
          let color = '#22c55e'; // Trống
          if (slot.status === 'occupied') {
            color = '#ef4444'; // Có xe
          } else if (slot.status === 'reserved') {
            color = '#eab308'; // Đã đặt
          }

          const w = (slot.width || 2.5) - 0.1;
          const h = (slot.length || 5.0) - 0.1;
          const x = slot.position.x;
          const y = slot.position.z;
          const rotationDeg = (slot.rotationY * 180) / Math.PI;

          const label = `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
          const isVerticalSlot = Math.abs(Math.cos(slot.rotationY)) > 0.5;

          return (
            <g
              key={slot.id}
              id={slot.id}
              className="cursor-pointer transition-all hover:opacity-80"
              transform={`translate(${x}, ${y}) rotate(${-rotationDeg})`}
              onClick={() => onSlotSelect?.(slot)}
            >
              {/* Khung ô đỗ xe */}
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

              {/* Tên ô đỗ */}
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
      </svg>
    </div>
  );
};

export default ParkingSVGMap;
