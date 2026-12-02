import React from 'react';
import { slotCodeMatchesTarget } from '@/services/api/booking.service';

export const PENALTY_SLOT_BOOKING_TOOLTIP = 'Ô thuộc khu vực phạt, không đặt được';
export const OWN_PENALTY_SLOT_TOOLTIP =
  'Xe của bạn đang đỗ tại đây • Ô thuộc khu vực phạt, không đặt được';

export function isSlotInList(
  slotId: string,
  codes?: string[] | null,
  floorNumber?: number | null
): boolean {
  if (!codes || codes.length === 0 || !slotId) return false;
  return codes.some((code) => slotCodeMatchesTarget(code, slotId, floorNumber));
}

export interface PenaltyRectItem {
  x: number;
  y: number;
  w: number;
  h: number;
  groupKey: string;
}

export interface PenaltyZoneGroupBox {
  key: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  topY: number;
}

/**
 * Groups penalty slots by zone/row key so each penalty section receives one
 * dashed purple outline and one crisp "Khu phạt" tag without overlapping slot text.
 */
export function computePenaltyZoneLabels(items: PenaltyRectItem[]): PenaltyZoneGroupBox[] {
  if (!items.length) return [];
  const groups = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>();

  for (const item of items) {
    const key = item.groupKey || 'penalty';
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        minX: item.x,
        minY: item.y,
        maxX: item.x + item.w,
        maxY: item.y + item.h,
      });
    } else {
      existing.minX = Math.min(existing.minX, item.x);
      existing.minY = Math.min(existing.minY, item.y);
      existing.maxX = Math.max(existing.maxX, item.x + item.w);
      existing.maxY = Math.max(existing.maxY, item.y + item.h);
    }
  }

  return Array.from(groups.entries()).map(([key, box]) => ({
    key,
    ...box,
    cx: (box.minX + box.maxX) / 2,
    topY: box.minY,
  }));
}

interface OccupiedCarGlyphProps {
  cx: number;
  cy: number;
  w: number;
  h: number;
  horizontal?: boolean;
}

/**
 * Compact top-down car silhouette rendered inside occupied penalty slots on 2D maps
 * so drivers and staff still see occupancy when the slot keeps its penalty purple fill.
 */
export const OccupiedCarGlyph: React.FC<OccupiedCarGlyphProps> = ({
  cx,
  cy,
  w,
  h,
  horizontal = false,
}) => {
  const shortSide = Math.min(w, h);
  const scale = Math.max(0.45, Math.min(1.05, shortSide / 2.6));
  const rotation = horizontal ? 90 : 0;

  return (
    <g
      transform={`translate(${cx}, ${cy}) rotate(${rotation}) scale(${scale})`}
      pointerEvents="none"
      data-slot-car-icon="true"
      aria-hidden="true"
    >
      <rect
        x="-0.68"
        y="-1.25"
        width="1.36"
        height="2.5"
        rx="0.28"
        fill="var(--slot-penalty-text, var(--text-main))"
        fillOpacity="0.26"
        stroke="var(--slot-penalty-text, var(--text-main))"
        strokeWidth="0.12"
      />
      <path
        d="M -0.5 -0.45 Q 0 -0.62 0.5 -0.45 L 0.42 -0.15 Q 0 -0.26 -0.42 -0.15 Z"
        fill="var(--slot-penalty-text, var(--text-main))"
        fillOpacity="0.58"
      />
      <path
        d="M -0.5 0.62 Q 0 0.76 0.5 0.62 L 0.42 0.38 Q 0 0.5 -0.42 0.38 Z"
        fill="var(--slot-penalty-text, var(--text-main))"
        fillOpacity="0.58"
      />
    </g>
  );
};

interface PenaltyZoneLabelsOverlayProps {
  boxes: PenaltyZoneGroupBox[];
  scale?: number;
}

export const PenaltyZoneLabelsOverlay: React.FC<PenaltyZoneLabelsOverlayProps> = ({
  boxes,
  scale = 1,
}) => {
  if (!boxes.length) return null;
  const pillWidth = 6.2 * scale;
  const pillHeight = 1.9 * scale;
  const fontSize = 1.05 * scale;
  const pad = 0.4 * scale;

  return (
    <g pointerEvents="none" className="penalty-zone-labels">
      {boxes.map((box) => (
        <g key={box.key} data-penalty-zone-label="true">
          <rect
            x={box.minX - pad}
            y={box.minY - pad}
            width={box.maxX - box.minX + pad * 2}
            height={box.maxY - box.minY + pad * 2}
            rx={0.55 * scale}
            fill="none"
            stroke="var(--status-penalty)"
            strokeWidth={0.22 * scale}
            strokeDasharray={`${0.9 * scale} ${0.6 * scale}`}
            strokeOpacity={0.85}
          />
          <rect
            x={box.cx - pillWidth / 2}
            y={box.topY - pillHeight - pad * 0.45}
            width={pillWidth}
            height={pillHeight}
            rx={pillHeight / 2}
            fill="var(--bg-surface)"
            stroke="var(--status-penalty)"
            strokeWidth={0.2 * scale}
          />
          <text
            x={box.cx}
            y={box.topY - pillHeight / 2 - pad * 0.45}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={fontSize}
            fontWeight="800"
            fill="var(--status-penalty-text)"
          >
            Khu phạt
          </text>
        </g>
      ))}
    </g>
  );
};
