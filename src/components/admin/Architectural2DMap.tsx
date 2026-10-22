import React, { useState, useMemo } from 'react';
import { LayoutGridSpot } from '@/domain/entities';
// @ts-ignore
import { generateBuildingSlots } from '@/three-engine/building/data/buildingConfig.js';
// @ts-ignore
import { generateOutdoorSlots } from '@/three-engine/outdoor/data/outdoorLotConfig.js';

interface Architectural2DMapProps {
  spots: LayoutGridSpot[];
  activeFloorIndex?: number;
  selectedSpotId?: string | null;
  batchSelectedSpotIds?: string[];
  onSelectSpot?: (spot: LayoutGridSpot | null) => void;
  className?: string;
  isEditable?: boolean;
  // Dynamic Model Dimensions (Flexible for ANY parking lot model)
  width?: number;
  depth?: number;
  hasRamp?: boolean;
  hasElevator?: boolean;
  hasStairs?: boolean;
  isOutdoor?: boolean;
}

export const Architectural2DMap: React.FC<Architectural2DMapProps> = ({
  spots,
  activeFloorIndex = 0,
  selectedSpotId,
  batchSelectedSpotIds = [],
  onSelectSpot,
  className = '',
  width,
  depth,
  hasRamp,
  hasElevator,
  hasStairs,
  isOutdoor = false,
}) => {
  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null);

  // 0. Bảng tra cứu ô đỗ chuẩn từ mô hình 3D Digital Twin để đồng bộ vị trí kiến trúc
  const canonicalSlotMap = useMemo(() => {
    try {
      if (isOutdoor) {
        const rawSlots = generateOutdoorSlots();
        const map = new Map<string, any>();
        rawSlots.forEach((slot: any) => {
          let x = slot.position.x;
          let z = slot.position.z;

          // Thu hẹp khoảng cách trục Z (Dọc)
          if (slot.zoneCode === 'L') {
            z = -35.8;
          } else if (z < 0) {
            z = z + 5.6;
          } else {
            z = z - 5.6;
          }

          // Phân bố trục X (Ngang) cân đối tuyệt đối
          if (slot.zoneCode === 'L') {
            // Giữ nguyên tọa độ X
          } else if (['K', 'EV'].includes(slot.zoneCode)) {
            x = -43.85;
          } else if (['F', 'E'].includes(slot.zoneCode)) {
            x = 43.85;
          } else if (['J', 'A'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? -30.79 : -25.19;
          } else if (['I', 'B'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? -12.13 : -6.53;
          } else if (['H', 'C'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? 6.53 : 12.13;
          } else if (['G', 'D'].includes(slot.zoneCode)) {
            x = slot.col <= 10 ? 25.19 : 30.79;
          }

          const calibrated = {
            ...slot,
            position: { ...slot.position, x, z },
            width: slot.zoneCode === 'L' ? 2.35 : 4.75,
            length: slot.zoneCode === 'L' ? 4.75 : 2.35,
            rotationY: 0,
          };
          map.set(slot.id, calibrated);
          map.set(slot.code, calibrated);
          map.set(`${slot.zoneCode}${slot.col}`, calibrated);
          map.set(`${slot.zoneCode}${String(slot.col).padStart(2, '0')}`, calibrated);
        });
        return map;
      }

      const slots = generateBuildingSlots();
      const map = new Map<string, any>();
      slots.forEach((s: any) => {
        map.set(s.id, s);
      });
      return map;
    } catch {
      return new Map<string, any>();
    }
  }, [isOutdoor]);

  // Tính toán kích thước & bounding box linh hoạt cho BẤT KỲ mô hình bãi xe nào
  const bounds = useMemo(() => {
    let minX = -43;
    let maxX = 43;
    let minZ = -21;
    let maxZ = 21;
    let hasSlotCoords = false;

    if (spots && spots.length > 0) {
      let sMinX = Infinity;
      let sMaxX = -Infinity;
      let sMinZ = Infinity;
      let sMaxZ = -Infinity;

      for (const s of spots) {
        const canonical = canonicalSlotMap.get(s.code) || canonicalSlotMap.get(s.id);
        const hasCalibrated =
          typeof s.positionX === 'number' &&
          typeof s.positionZ === 'number' &&
          (s.positionX !== 0 || s.positionZ !== 0);

        const x = canonical?.position?.x ??
          (hasCalibrated ? s.positionX : (typeof s.position?.x === 'number' && s.position.x !== 0 ? s.position.x : undefined));

        const z = canonical?.position?.z ??
          (hasCalibrated ? s.positionZ : (typeof s.position?.z === 'number' && s.position.z !== 0 ? s.position.z : undefined));

        if (typeof x === 'number' && typeof z === 'number' && !isNaN(x) && !isNaN(z)) {
          hasSlotCoords = true;
          if (x < sMinX) sMinX = x;
          if (x > sMaxX) sMaxX = x;
          if (z < sMinZ) sMinZ = z;
          if (z > sMaxZ) sMaxZ = z;
        }
      }

      if (hasSlotCoords && isFinite(sMinX) && isFinite(sMaxX)) {
        minX = sMinX;
        maxX = sMaxX;
        minZ = sMinZ;
        maxZ = sMaxZ;
      }
    }

    const marginX = 5;
    const marginZ = 5;
    const computedWidth = width || Math.max(maxX - minX + marginX * 2, 40);
    const computedDepth = depth || Math.max(maxZ - minZ + marginZ * 2, 25);
    const centerX = width ? 0 : (minX + maxX) / 2;
    const centerZ = depth ? 0 : (minZ + maxZ) / 2;

    if (isOutdoor) {
      return {
        width: 96,
        depth: 78,
        centerX: 0,
        centerZ: -1.5,
        viewBox: '-49 -41.5 98 88.5',
        isDigitalTwinStandard: false,
      };
    }

    const isDigitalTwinStandard =
      (width === undefined || Math.abs(width - 86) < 1) &&
      (depth === undefined || Math.abs(depth - 42) < 1);

    if (isDigitalTwinStandard) {
      return {
        width: 86,
        depth: 42,
        centerX: 0,
        centerZ: 0,
        viewBox: '-50 -28 100 58',
        isDigitalTwinStandard: true,
      };
    }

    const viewBoxX = centerX - computedWidth / 2 - 5;
    const viewBoxZ = centerZ - computedDepth / 2 - 6;
    const viewBoxW = computedWidth + 10;
    const viewBoxH = computedDepth + 14;

    return {
      width: computedWidth,
      depth: computedDepth,
      centerX,
      centerZ,
      viewBox: `${viewBoxX} ${viewBoxZ} ${viewBoxW} ${viewBoxH}`,
      isDigitalTwinStandard: false,
    };
  }, [spots, width, depth, isOutdoor]);

  const showRamp = isOutdoor ? false : (hasRamp !== undefined ? hasRamp : bounds.isDigitalTwinStandard);
  const showElevator = isOutdoor ? false : (hasElevator !== undefined ? hasElevator : bounds.isDigitalTwinStandard);
  const showStairs = isOutdoor ? false : (hasStairs !== undefined ? hasStairs : bounds.isDigitalTwinStandard);

  // Tính toán màu theo trạng thái sử dụng (lot status) và chế độ vận hành (lot state)
  const getSlotVisuals = (spot: LayoutGridSpot, isSelected: boolean, isHovered: boolean) => {
    const lotStatus = spot.lotStatus || (spot.status === 'occupied' ? 'occupied' : spot.status === 'reserved' ? 'registered' : 'free');
    const lotState = spot.lotState || (spot.status === 'maintenance' ? 'maintenance' : spot.status === 'unavailable' ? 'unavailable' : 'available');
    const isPending = Boolean(spot.pendingState);

    const isUnavailable = lotState === 'unavailable' && lotStatus === 'free';
    const isMaintenance = lotState === 'maintenance' && lotStatus === 'free';
    const isOccupied = lotStatus === 'occupied';
    const isReserved = lotStatus === 'registered';

    let fillColor = '#10b981'; // Green / Trống
    let fillOpacity = 0.45;
    let textColor = 'var(--text-main, #1e293b)';

    if (isOccupied) {
      fillColor = '#f43f5e'; // Red-Coral / Đang đỗ
      textColor = '#881337';
    } else if (isReserved) {
      fillColor = '#f59e0b'; // Amber / Đã đặt
      textColor = '#78350f';
    } else if (isMaintenance) {
      fillColor = '#eab308'; // Yellow-Orange / Bảo trì
      fillOpacity = 0.85;
      textColor = '#ffffff';
    } else if (isUnavailable) {
      fillColor = '#475569'; // Slate-600 / Vô hiệu hóa
      fillOpacity = 0.55;
      textColor = '#f8fafc';
    }

    const isBatchSelected = Boolean(batchSelectedSpotIds && batchSelectedSpotIds.includes(spot.id));
    if ((isSelected || isBatchSelected) && !isMaintenance) fillOpacity = isUnavailable ? 0.75 : 0.85;

    let strokeColor = 'none';
    let strokeWidth = 0;
    let strokeDasharray: string | undefined = undefined;

    if (isSelected || isBatchSelected) {
      strokeColor = '#facc15'; // Glowing gold ring
      strokeWidth = 0.45;
    } else if (isPending) {
      strokeColor = '#f59e0b'; // Amber warning ring for safety switch pending
      strokeWidth = 0.35;
      strokeDasharray = '0.4 0.4';
    } else if (isUnavailable) {
      strokeColor = '#94a3b8';
      strokeWidth = 0.35;
      strokeDasharray = '0.6 0.6';
    } else if (isHovered) {
      strokeColor = '#38bdf8';
      strokeWidth = 0.25;
    }

    return { fillColor, fillOpacity, strokeColor, strokeWidth, strokeDasharray, textColor, isUnavailable, isPending, isOccupied, isReserved, lotState, lotStatus };
  };

  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-center p-3 select-none overflow-hidden rounded-2xl cursor-default ${className}`}
      onClick={() => onSelectSpot?.(null)}
    >
      <svg
        id="architectural-2d-svg"
        viewBox={bounds.viewBox}
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full max-h-[720px] drop-shadow-md cursor-default"
        preserveAspectRatio="xMidYMid meet"
        onClick={() => onSelectSpot?.(null)}
      >
        <defs>
          <filter id="select-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="0.4" floodColor="#facc15" floodOpacity="0.8" />
          </filter>
          <marker id="map-arrow-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted, #94a3b8)" opacity="0.6" />
          </marker>
          <marker id="map-arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
          </marker>
          <marker id="map-arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" />
          </marker>
          <marker id="map-arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#0284c7" />
          </marker>
        </defs>

        {/* ── BÃI XE NGOÀI TRỜI (OUTDOOR LOT) HOẶC TOÀ NHÀ TRONG NHÀ ── */}
        {isOutdoor ? (
          <>
            {/* ── Mặt phẳng sân bãi ngoài trời ── */}
            <rect
              data-lot-surface="true"
              x="-48"
              y="-40.5"
              width="96"
              height="78"
              fill="var(--bg-surface)"
              stroke="var(--border-main)"
              strokeWidth="0.4"
              rx="0.8"
            />

            {/* Lề đường đón trả khách & khu vực phân luồng cổng Nam */}
            <rect
              x="-48"
              y="37.5"
              width="96"
              height="8.5"
              fill="var(--bg-surface-2)"
              stroke="var(--border-main)"
              strokeWidth="0.3"
            />

            {/* WC Phía Tây */}
            <g transform="translate(-43.85, 0)">
              <rect
                x="-2.375"
                y="-1.8"
                width="4.75"
                height="3.6"
                rx="0.6"
                fill="var(--bg-surface-2)"
                stroke="var(--border-main)"
                strokeWidth="0.35"
              />
              <text
                x="0"
                y="0.45"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="1.3"
                fontWeight="800"
                letterSpacing="0.08em"
              >
                WC
              </text>
            </g>

            {/* WC Phía Đông */}
            <g transform="translate(43.85, 0)">
              <rect
                x="-2.375"
                y="-1.8"
                width="4.75"
                height="3.6"
                rx="0.6"
                fill="var(--bg-surface-2)"
                stroke="var(--border-main)"
                strokeWidth="0.35"
              />
              <text
                x="0"
                y="0.45"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="1.3"
                fontWeight="800"
                letterSpacing="0.08em"
              >
                WC
              </text>
            </g>

            {/* Vùng màu xanh biểu thị Khu Sạc Xe Điện */}
            <rect
              x="-46.6"
              y="3.2"
              width="5.5"
              height="27.4"
              rx="0.8"
              fill="#0284c7"
              fillOpacity="0.14"
              stroke="#0284c7"
              strokeWidth="0.3"
            />
            <text
              x="-43.85"
              y="33.0"
              textAnchor="middle"
              fontSize="1.5"
              fontWeight="700"
              fill="#0284c7"
              letterSpacing="0.04em"
            >
              XE ĐIỆN
            </text>

            {/* Đảo phân cách giữa 2 làn cổng */}
            <rect
              x="-0.8"
              y="31.8"
              width="1.6"
              height="11.0"
              rx="0.8"
              fill="var(--bg-surface-2)"
              stroke="var(--border-main)"
              strokeWidth="0.35"
            />

            {/* Bốt kiểm soát CỔNG VÀO */}
            <rect
              x="-11.2"
              y="31.8"
              width="9.4"
              height="4.2"
              rx="0.8"
              fill="var(--bg-surface)"
              stroke="var(--border-main)"
              strokeWidth="0.35"
            />
            <text
              x="-6.5"
              y="34.4"
              textAnchor="middle"
              fontSize="1.3"
              fontWeight="700"
              fill="var(--text-main)"
              letterSpacing="0.05em"
            >
              CỔNG VÀO
            </text>
            <line
              x1="-6.5"
              y1="41.8"
              x2="-6.5"
              y2="38.3"
              stroke="#10b981"
              strokeWidth="0.38"
              strokeLinecap="round"
            />
            <polygon points="-6.5,37.2 -7.3,38.5 -5.7,38.5" fill="#10b981" />
            <text
              x="-6.5"
              y="44.8"
              textAnchor="middle"
              fontSize="1.65"
              fontWeight="700"
              fill="#10b981"
            >
              LỐI VÀO
            </text>

            {/* Bốt kiểm soát CỔNG RA */}
            <rect
              x="1.8"
              y="31.8"
              width="9.4"
              height="4.2"
              rx="0.8"
              fill="var(--bg-surface)"
              stroke="var(--border-main)"
              strokeWidth="0.35"
            />
            <text
              x="6.5"
              y="34.4"
              textAnchor="middle"
              fontSize="1.3"
              fontWeight="700"
              fill="var(--text-main)"
              letterSpacing="0.05em"
            >
              CỔNG RA
            </text>
            <line
              x1="6.5"
              y1="37.2"
              x2="6.5"
              y2="40.7"
              stroke="#ef4444"
              strokeWidth="0.38"
              strokeLinecap="round"
            />
            <polygon points="6.5,41.8 5.7,40.5 7.3,40.5" fill="#ef4444" />
            <text
              x="6.5"
              y="44.8"
              textAnchor="middle"
              fontSize="1.65"
              fontWeight="700"
              fill="#ef4444"
            >
              LỐI RA
            </text>
          </>
        ) : (
          <>
            {/* ── 1. KHUNG SÀN TOÀ NHÀ / BÃI XE ĐỘNG THEO BOUNDS ── */}
            <rect
              x={bounds.centerX - bounds.width / 2}
              y={bounds.centerZ - bounds.depth / 2}
              width={bounds.width}
              height={bounds.depth}
              fill="var(--bg-surface, #ffffff)"
              stroke="var(--border-main, #cbd5e1)"
              strokeWidth="0.5"
              rx="1.2"
            />

            {/* ── 2. ĐƯỜNG RAMP DỐC (NẾU MÔ HÌNH CÓ RAMP) ── */}
            {showRamp && (
              <rect
                x={bounds.centerX - bounds.width / 2}
                y={bounds.centerZ + bounds.depth / 2 + 0.25}
                width={bounds.width}
                height={5.5}
                fill="var(--bg-surface-2, #f8fafc)"
                stroke="var(--border-main, #cbd5e1)"
                strokeWidth="0.3"
                rx="0.6"
              />
            )}

            {/* ── 3. HỆ THỐNG MŨI TÊN LƯU THÔNG NỘI BỘ ── */}
            {bounds.isDigitalTwinStandard && (
              <g opacity="0.45">
                {/* Làn Nam (y = 9.4) -> Hướng Đông ➔ */}
                <line x1="-20" y1="9.4" x2="-14" y2="9.4" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="-4" y1="9.4" x2="2" y2="9.4" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="12" y1="9.4" x2="18" y2="9.4" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />

                {/* Làn Đông (x = 32.5) -> Hướng Bắc ⬆ */}
                <line x1="32.5" y1="6" x2="32.5" y2="0" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="32.5" y1="-3" x2="32.5" y2="-8" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />

                {/* Làn Bắc (y = -10.3) -> Hướng Tây ⬅ */}
                <line x1="18" y1="-10.3" x2="12" y2="-10.3" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="2" y1="-10.3" x2="-4" y2="-10.3" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="-14" y1="-10.3" x2="-20" y2="-10.3" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />

                {/* Làn Tây (x = -32.5) -> Hướng Nam ⬇ */}
                <line x1="-32.5" y1="-6" x2="-32.5" y2="0" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
                <line x1="-32.5" y1="3" x2="-32.5" y2="7" stroke="var(--text-muted, #64748b)" strokeWidth="0.25" markerEnd="url(#map-arrow-slim)" />
              </g>
            )}

            {/* ── 4. KHỐI THANG MÁY & THANG BỘ ── */}
            {showElevator && (
              <g transform={`translate(${bounds.centerX - 15}, ${bounds.centerZ - bounds.depth / 2 - 1.5})`}>
                <rect x="-6.5" y="-1.8" width="13" height="3.6" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
                <text x="0" y="0.6" textAnchor="middle" fill="#0f172a" fontSize="1.5" fontWeight="bold">
                  Thang máy
                </text>
              </g>
            )}

            {showStairs && (
              <g transform={`translate(${bounds.centerX + 37}, ${bounds.centerZ - bounds.depth / 2 - 1.5})`}>
                <rect x="-6" y="-1.8" width="12" height="3.6" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
                <text x="0" y="0.6" textAnchor="middle" fill="#0f172a" fontSize="1.5" fontWeight="bold">
                  Thang bộ
                </text>
              </g>
            )}

            {/* ── 5. CỔNG VÀO / RA / CHỈ DẪN ── */}
            {showRamp && activeFloorIndex === 0 && (
              <g>
                <line x1="-38" y1="21.5" x2="-38" y2="15.5" stroke="#10b981" strokeWidth="0.4" markerEnd="url(#map-arrow-green)" />
                <text x="-38" y="24.8" textAnchor="middle" fill="#10b981" fontSize="1.6" fontWeight="bold">
                  LỐI VÀO
                </text>
                <text x="-4" y="24.8" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="1.4" fontWeight="600">
                  ĐƯỜNG RAMP LÊN CÁC TẦNG
                </text>
                <line x1="22" y1="9.4" x2="35" y2="9.4" stroke="#ef4444" strokeWidth="0.45" markerEnd="url(#map-arrow-red)" />
                <text x="37" y="10.0" fill="#ef4444" fontSize="1.7" fontWeight="bold">
                  EXIT
                </text>
              </g>
            )}

            {showRamp && (activeFloorIndex === 1 || activeFloorIndex === 2) && (
              <g>
                <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.4" markerEnd="url(#map-arrow-green)" />
                <text x="28" y="24.8" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">
                  LỐI VÀO (TỪ DỐC LÊN)
                </text>
                <line x1="-36" y1="13.0" x2="-36" y2="20.5" stroke="#0284c7" strokeWidth="0.4" markerEnd="url(#map-arrow-blue)" />
                <text x="-36" y="24.8" textAnchor="middle" fill="#0284c7" fontSize="1.3" fontWeight="bold">
                  LÊN TẦNG {activeFloorIndex + 1}
                </text>
                <text x="-4" y="24.8" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="1.3" fontWeight="600">
                  ĐƯỜNG RAMP
                </text>
              </g>
            )}

            {showRamp && activeFloorIndex === 3 && (
              <g>
                <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.4" markerEnd="url(#map-arrow-green)" />
                <text x="28" y="24.8" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">
                  LỐI VÀO SÂN THƯỢNG
                </text>
                <text x="-4" y="24.8" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="1.3" fontWeight="600">
                  ĐƯỜNG RAMP
                </text>
              </g>
            )}
          </>
        )}

        {/* ── 6. VẼ TOÀN BỘ CÁC VỊ TRÍ Ô ĐỖ XE (TỰ ĐỘNG THEO TỌA ĐỘ BẤT KỲ) ── */}
        {spots.length === 0 && (
          <g transform={`translate(${bounds.centerX}, ${bounds.centerZ})`}>
            <rect
              x="-24"
              y="-5"
              width="48"
              height="10"
              rx="2"
              fill="rgba(15, 23, 42, 0.04)"
              stroke="var(--border-main, #cbd5e1)"
              strokeWidth="0.3"
              strokeDasharray="1 1"
            />
            <text x="0" y="1" textAnchor="middle" fill="var(--text-muted, #94a3b8)" fontSize="2.4" fontWeight="600">
              Tầng này chưa có dữ liệu ô đỗ xe
            </text>
          </g>
        )}
        {spots.map((spot, idx) => {
          const canonical = canonicalSlotMap.get(spot.code) || canonicalSlotMap.get(spot.id) || (isOutdoor ? canonicalSlotMap.get(`${spot.zoneCode}${spot.col}`) : null);

          const hasCalibratedCoords =
            typeof spot.positionX === 'number' &&
            typeof spot.positionZ === 'number' &&
            (spot.positionX !== 0 || spot.positionZ !== 0);

          const x = canonical?.position?.x ??
            (hasCalibratedCoords
              ? spot.positionX!
              : (typeof spot.position?.x === 'number' && spot.position.x !== 0)
                ? spot.position.x
                : (spot.col ? (spot.col - 12) * 3.4 : 0));

          const y = canonical?.position?.z ??
            (hasCalibratedCoords
              ? spot.positionZ!
              : (typeof spot.position?.z === 'number' && spot.position.z !== 0)
                ? spot.position.z
                : (spot.row ? (spot.row - 3.5) * 5.2 : 0));

          const rotationRad = isOutdoor
            ? 0
            : (canonical?.rotationY ??
              ((typeof spot.rotationY === 'number' && spot.rotationY !== 0)
                ? spot.rotationY
                : 0));
          const rotationDeg = (rotationRad * 180) / Math.PI;

          const isSelected = selectedSpotId === spot.id;
          const isHovered = hoveredSpotId === spot.id;

          const isNorthRow = isOutdoor && spot.zoneCode === 'L';
          const defaultW = isNorthRow ? 2.35 : isOutdoor ? 4.75 : 2.5;
          const defaultH = isNorthRow ? 4.75 : isOutdoor ? 2.35 : 5.0;

          const w = (canonical?.width || defaultW) - 0.1;
          const h = (canonical?.length || defaultH) - 0.1;

          const isVerticalSlot = isNorthRow || Math.abs(Math.cos(rotationRad)) > 0.5;

          const { fillColor, fillOpacity, strokeColor, strokeWidth, strokeDasharray, textColor, isUnavailable, isPending, isOccupied, isReserved, lotState } = getSlotVisuals(
            spot,
            isSelected,
            isHovered
          );

          // Nhãn hiển thị ô đỗ: Tự động trích xuất ZoneCode + SlotNumber
          const zoneLetter =
            spot.zoneCode ||
            canonical?.zoneCode ||
            canonical?.rowCode ||
            (spot.code?.includes('-') ? spot.code.split('-')[1]?.charAt(0) : spot.code?.charAt(0)) ||
            'A';
          const slotNumStr = isOutdoor
            ? String(spot.col || canonical?.col || spot.slotNumber || 1).padStart(2, '0')
            : spot.slotNumber !== undefined
            ? String(spot.slotNumber).padStart(2, '0')
            : canonical?.col !== undefined
            ? String(canonical.col).padStart(2, '0')
            : spot.col !== undefined
            ? String(spot.col).padStart(2, '0')
            : String(idx + 1).padStart(2, '0');

          return (
            <g
              key={spot.id}
              id={`svg-slot-${spot.id}`}
              className="cursor-pointer transition-opacity duration-150"
              style={{
                opacity: isUnavailable ? 0.8 : 1,
              }}
              transform={isOutdoor ? `translate(${x}, ${y})` : `translate(${x}, ${y}) rotate(${-rotationDeg})`}
              filter={isSelected ? 'url(#select-glow)' : undefined}
              onMouseEnter={() => setHoveredSpotId(spot.id)}
              onMouseLeave={() => setHoveredSpotId(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSpot?.(spot);
              }}
            >
              <title>{`${spot.code} (${spot.type}) - ${
                isOccupied
                  ? `Có xe đỗ: ${spot.plateNumber || 'N/A'}${spot.pendingState ? ` [Khóa an toàn: Chờ ${spot.pendingState === 'maintenance' ? 'Bảo trì' : 'Vô hiệu hóa'}]` : ''}`
                  : isReserved
                  ? `Đã đặt chỗ${spot.pendingState ? ` [Khóa an toàn: Chờ ${spot.pendingState === 'maintenance' ? 'Bảo trì' : 'Vô hiệu hóa'}]` : ''}`
                  : lotState === 'maintenance'
                  ? 'Bảo trì (Maintenance)'
                  : lotState === 'unavailable'
                  ? 'Vô hiệu hóa (Unavailable)'
                  : 'Sẵn sàng (Trống)'
              }`}</title>

              {/* Thân ô đỗ */}
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                fill={fillColor}
                fillOpacity={fillOpacity}
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                rx="0.3"
              />

              {/* Chỉ báo Khóa an toàn Safety Switch (Chờ chuyển trạng thái khi xe rời đi) */}
              {isPending && (
                <g>
                  <circle
                    cx={w / 2 - 0.35}
                    cy={-h / 2 + 0.35}
                    r="0.25"
                    fill="#f59e0b"
                    stroke="#ffffff"
                    strokeWidth="0.06"
                  />
                  <line
                    x1={w / 2 - 0.35}
                    y1={-h / 2 + 0.25}
                    x2={w / 2 - 0.35}
                    y2={-h / 2 + 0.36}
                    stroke="#ffffff"
                    strokeWidth="0.06"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={w / 2 - 0.35}
                    cy={-h / 2 + 0.43}
                    r="0.03"
                    fill="#ffffff"
                  />
                </g>
              )}

              {/* Chữ hiển thị mã ô đỗ */}
              <text
                x="0"
                y="0"
                textAnchor="middle"
                dominantBaseline="central"
                fill={textColor}
                fontSize={isVerticalSlot ? '0.9' : '1.1'}
                fontWeight="700"
                style={{ userSelect: 'none' }}
                transform={isOutdoor ? undefined : `rotate(${rotationDeg})`}
              >
                {isNorthRow ? (
                  <>
                    <tspan x="0" dy="-0.4em">
                      {zoneLetter}
                    </tspan>
                    <tspan x="0" dy="1.15em">
                      {slotNumStr}
                    </tspan>
                  </>
                ) : isOutdoor ? (
                  `${zoneLetter}${slotNumStr}`
                ) : isVerticalSlot ? (
                  <>
                    <tspan x="0" dy="-0.4em">
                      {zoneLetter}
                    </tspan>
                    <tspan x="0" dy="1.1em">
                      {slotNumStr}
                    </tspan>
                  </>
                ) : (
                  `${zoneLetter}${slotNumStr}`
                )}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default Architectural2DMap;
