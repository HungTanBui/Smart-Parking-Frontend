export interface Diagonal2DSlot {
  id: string;
  code: string;
  index: number;
  zoneCode: string;
  zoneName: string;
  row: number;
  col: number;
  poly: string;
  cx: number;
  cy: number;
  svgX: number;
  svgZ: number;
  isEV: boolean;
  position: { x: number; y: number; z: number };
}

export type RowCfg = { id: string; yt: number; yb: number; xL: number; xR: number; gap: number };

export const SLANT = 0.55; // Độ nghiêng chuẩn 60 độ (dx = chiều cao dãy * 0.55)
export const GROUPS = 3; // 3 cụm mỗi dãy
export const PER_GROUP = 6; // 6 ô mỗi cụm

// Bước nhảy chuẩn (pitch) cho 18 ô chia thành 3 cụm:
// Tính dựa trên chiều cao dãy đôi 11m để tất cả các hàng (kể cả hàng đơn EV/D)
// đều có các cột và đảo phân cách thẳng hàng tuyệt đối 1:1 theo trục đứng.
export const STANDARD_DOUBLE_HEIGHT = 11.0;
export const STANDARD_DX = STANDARD_DOUBLE_HEIGHT * SLANT; // 6.05
export const STANDARD_SPAN = 42.0 - STANDARD_DX - (-42.0); // 77.95
export const STANDARD_PITCH = (STANDARD_SPAN - (GROUPS - 1) * 2.5) / (GROUPS * PER_GROUP); // ~4.0528
// Cân chỉnh lùi lề X_SLOT_OFFSET (+1.51) để bù độ vát xương cá, giúp diện tích đảo cỏ 2 bên (Trái & Phải) đối xứng đều tuyệt đối
export const X_SLOT_OFFSET = 1.51;

// Cấu hình 5 dãy ô đỗ:
// - Giữ nguyên chiều cao slot chuẩn (5.5m cho hàng đơn D/EV, 11m cho hàng đôi C/B/A)
// - Thu gọn khoảng cách các làn chạy giúp bản đồ cân đối, gọn gàng
// - Hàng EV nằm sát ngay trên lối đi bộ (yb = 20.0)
// - Tăng chiều ngang slot (pitch ~4.05) để chứa vừa trọn vẹn chữ/mã ô không bị chật
export const ROWS: RowCfg[] = [
  { id: 'D', yt: -46.0, yb: -40.5, xL: -42.0, xR: 42.0, gap: 2.5 },
  { id: 'C', yt: -35.0, yb: -24.0, xL: -42.0, xR: 42.0, gap: 2.5 },
  { id: 'B', yt: -18.5, yb: -7.5, xL: -42.0, xR: 42.0, gap: 2.5 },
  { id: 'A', yt: -2.0, yb: 9.0, xL: -42.0, xR: 42.0, gap: 2.5 },
  { id: 'EV', yt: 14.5, yb: 20.0, xL: -42.0, xR: 42.0, gap: 2.5 },
];

const round2 = (num: number): number => Math.round(num * 100) / 100;

/**
 * Sinh danh sách 144 ô đỗ xe bãi D.
 * Tăng chiều ngang slot (pitch ~ 4.05) để chữ hiển thị rộng rãi, rõ nét.
 * Có khe hở trắng nhỏ slotGap / gapY giữa các ô.
 */
export const buildDiagonalSlots = (rows: RowCfg[] = ROWS): Diagonal2DSlot[] => {
  const slots: Diagonal2DSlot[] = [];
  let globalIndex = 1;
  const slotGap = 0.22; // Khoảng trắng nhỏ theo chiều ngang giữa các ô
  const gapY = 0.22; // Khoảng trắng nhỏ theo chiều dọc giữa 2 hàng đối diện

  rows.forEach((r) => {
    const isSingleRow = r.id === 'D' || r.id === 'EV';
    const isEV = r.id === 'EV';
    const zoneCode = r.id;
    const zoneName = isEV ? 'Zone EV' : `Zone ${r.id}`;

    const totalHeight = r.yb - r.yt;
    const dx = totalHeight * SLANT;
    const pitch = isSingleRow ? STANDARD_PITCH : (r.xR - dx - r.xL - (GROUPS - 1) * r.gap) / (GROUPS * PER_GROUP);

    if (isSingleRow) {
      // Hàng đơn 18 ô (Zone D hoặc Zone EV)
      const rowNum = isEV ? 8 : 1;
      for (let col = 0; col < GROUPS * PER_GROUP; col++) {
        const k = Math.floor(col / PER_GROUP);
        const bx = r.xL + X_SLOT_OFFSET + col * pitch + k * r.gap;
        const colNum = col + 1;
        const id = `${zoneCode}${String(colNum).padStart(2, '0')}`;

        // Với hàng EV: vát nghiêng sang trái (ngược hướng với hàng D) để thuận luồng xe đi từ Đông sang Tây
        const p1x = isEV ? round2(bx + slotGap / 2) : round2(bx + dx + slotGap / 2);
        const p1y = round2(r.yt);
        const p2x = isEV ? round2(bx + pitch - slotGap / 2) : round2(bx + pitch + dx - slotGap / 2);
        const p2y = round2(r.yt);
        const p3x = isEV ? round2(bx + pitch + dx - slotGap / 2) : round2(bx + pitch - slotGap / 2);
        const p3y = round2(r.yb);
        const p4x = isEV ? round2(bx + dx + slotGap / 2) : round2(bx + slotGap / 2);
        const p4y = round2(r.yb);

        const cx = round2((p1x + p2x + p3x + p4x) / 4);
        const cy = round2((r.yt + r.yb) / 2);

        slots.push({
          id,
          code: id,
          index: globalIndex++,
          zoneCode,
          zoneName,
          row: rowNum,
          col: colNum,
          poly: `${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y} ${p4x},${p4y}`,
          cx,
          cy,
          svgX: cx,
          svgZ: cy,
          isEV,
          position: { x: cx, y: 0.02, z: cy },
        });
      }
    } else {
      // Hàng đôi 36 ô (Zone C, B, A)
      const ym = (r.yt + r.yb) / 2;
      const yTopBot = ym - gapY / 2;
      const yBotTop = ym + gapY / 2;

      let topRowNum = 2;
      let botRowNum = 3;
      if (zoneCode === 'B') {
        topRowNum = 4;
        botRowNum = 5;
      } else if (zoneCode === 'A') {
        topRowNum = 6;
        botRowNum = 7;
      }

      // 1. Dãy trên (18 ô, col 1..18): từ r.yt đến yTopBot (vát chéo sang trái tạo thế xương cá đối xứng)
      for (let col = 0; col < GROUPS * PER_GROUP; col++) {
        const k = Math.floor(col / PER_GROUP);
        const bx = r.xL + X_SLOT_OFFSET + col * pitch + k * r.gap;
        const colNum = col + 1;
        const id = `${zoneCode}${String(colNum).padStart(2, '0')}`;

        const bxTop = bx + (r.yb - yTopBot) * SLANT;
        const dxTop = (yTopBot - r.yt) * SLANT;
        const p1x = round2(bxTop - dxTop + slotGap / 2);
        const p1y = round2(r.yt);
        const p2x = round2(bxTop - dxTop + pitch - slotGap / 2);
        const p2y = round2(r.yt);
        const p3x = round2(bxTop + pitch - slotGap / 2);
        const p3y = round2(yTopBot);
        const p4x = round2(bxTop + slotGap / 2);
        const p4y = round2(yTopBot);

        const cx = round2((p1x + p2x + p3x + p4x) / 4);
        const cy = round2((r.yt + yTopBot) / 2);

        slots.push({
          id,
          code: id,
          index: globalIndex++,
          zoneCode,
          zoneName,
          row: topRowNum,
          col: colNum,
          poly: `${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y} ${p4x},${p4y}`,
          cx,
          cy,
          svgX: cx,
          svgZ: cy,
          isEV: false,
          position: { x: cx, y: 0.02, z: cy },
        });
      }

      // 2. Dãy dưới (18 ô, col 19..36): từ yBotTop đến r.yb
      for (let col = 0; col < GROUPS * PER_GROUP; col++) {
        const k = Math.floor(col / PER_GROUP);
        const bx = r.xL + X_SLOT_OFFSET + col * pitch + k * r.gap;
        const colNum = col + 19;
        const id = `${zoneCode}${String(colNum).padStart(2, '0')}`;

        const bxBotTop = bx + (r.yb - yBotTop) * SLANT;
        const p1x = round2(bxBotTop + slotGap / 2);
        const p1y = round2(yBotTop);
        const p2x = round2(bxBotTop + pitch - slotGap / 2);
        const p2y = round2(yBotTop);
        const p3x = round2(bx + pitch - slotGap / 2);
        const p3y = round2(r.yb);
        const p4x = round2(bx + slotGap / 2);
        const p4y = round2(r.yb);

        const cx = round2((p1x + p2x + p3x + p4x) / 4);
        const cy = round2((yBotTop + r.yb) / 2);

        slots.push({
          id,
          code: id,
          index: globalIndex++,
          zoneCode,
          zoneName,
          row: botRowNum,
          col: colNum,
          poly: `${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y} ${p4x},${p4y}`,
          cx,
          cy,
          svgX: cx,
          svgZ: cy,
          isEV: false,
          position: { x: cx, y: 0.02, z: cy },
        });
      }
    }
  });

  return slots;
};

export const DIAGONAL_2D_SLOTS: Diagonal2DSlot[] = buildDiagonalSlots();
