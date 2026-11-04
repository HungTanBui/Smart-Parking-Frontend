/**
 * undergroundConfig.js - SPACEIN Tower: bãi đỗ xe ngầm 2 tầng (B1, B2) dưới một tòa văn phòng.
 *
 * Hệ trục: X Tây → Đông, Z Bắc → Nam (cổng vào/ra ở phía Nam, +Z), Y hướng lên. Mặt đất Y = 0.
 *
 * Mặt bằng mỗi tầng hầm (bên trong tường vây): X -44..44, Z -30..19.2 (88 × 49.2 m)
 *   Z -30.0 .. -24.8  Dãy A (sát tường Bắc, giữa là lõi thang máy của tòa nhà)
 *   Z -24.8 .. -18.8  Làn 1 (đi Đông)
 *   Z -18.8 .. -13.6  Dãy B ┐ quay lưng vào nhau, hàng cột ở Z = -13.6
 *   Z -13.6 ..  -8.4  Dãy C ┘
 *   Z  -8.4 ..  -2.4  Làn 2 (đi Tây)
 *   Z  -2.4 ..   2.8  Dãy D ┐ nửa Tây; nửa Đông là ramp nội bộ (X 8.8..32.8), giữa là làn cắt ngang X 2.8..8.8
 *   Z   2.8 ..   8.0  Dãy E ┘
 *   Z   8.0 ..  14.0  Làn 3 (đi Tây; 2 ramp ngoài trời đổ xuống làn này ở B1)
 *   Z  14.0 ..  19.2  Dãy F sát tường Nam (B1 chừa 2 miệng ramp)
 *   X -44..-38.8 Dãy G sát tường Tây, X -38.8..-32.8 làn Tây (đi Bắc)
 *   X 32.8..38.8 làn Đông (đi Nam), X 38.8..44 Dãy H sát tường Đông
 *   4 góc: phòng kỹ thuật, thang bộ thoát hiểm.
 *
 * Lưu thông 1 chiều theo chiều kim đồng hồ (nhìn từ trên xuống):
 *   vào ở ramp Tây Nam (X = -24), ra ở ramp Đông Nam (X = 24), xuống/lên tầng bằng ramp nội bộ cạnh làn Đông.
 */

const STALL_W = 2.7;

export const UG_DIMENSIONS = {
  minX: -44, maxX: 44,
  minZ: -30, maxZ: 19.2,
  floorHeight: 3.6,
  slabThickness: 0.3,
  wallThickness: 0.4,
  stallWidth: STALL_W,
  stallLength: 5.2,

  // Tâm các làn xe (dùng cho mũi tên, vệt dẫn đường, đèn trần)
  aisles: { north: -21.8, middle: -5.4, south: 11.0, west: -35.8, east: 35.8, cross: 5.8 },

  // Lõi thang máy / cầu thang của tòa nhà (đi xuyên xuống hầm)
  core: { minX: -4.05, maxX: 4.05, minZ: -30, maxZ: -24.8 },

  // Ramp nội bộ 2 làn (làn Bắc đi xuống, làn Nam đi lên): đầu cao ở X = 32.8 (cạnh làn Đông), đầu thấp ở X = 8.8
  innerRamp: { minX: 8.8, maxX: 32.8, minZ: -2.4, maxZ: 8.0, medianZ: 2.8 },

  // Ramp ngoài trời: từ mép tường Nam hầm (Z = 19.2, cao độ B1) lên mặt đất (Z = 43.2)
  outerRamps: {
    entrance: { centerX: -24, laneWidth: 5.0, label: 'LỐI VÀO', subLabel: 'ENTRANCE' },
    exit: { centerX: 24, laneWidth: 5.0, label: 'LỐI RA', subLabel: 'EXIT' },
    lowZ: 19.2,
    highZ: 43.2,
    openingHalf: 3.2 // nửa bề rộng miệng hầm ở tường Nam B1
  },

  // Khu đất (có hàng rào bao quanh), kết thúc ngay sau cổng check-in / check-out
  site: { minX: -58, maxX: 58, minZ: -42, maxZ: 54 },

  // Tòa văn phòng (nhỏ, lùi về phía Bắc để không che tầng hầm)
  tower: { minX: -14, maxX: 14, minZ: -29.5, maxZ: -17.5, lobbyHeight: 5.0, floorHeight: 3.6, floors: 5 }
};

/**
 * Các dãy đỗ. axis 'x': dãy chạy dọc trục X tại z cố định; axis 'z': dãy chạy dọc trục Z tại x cố định.
 * start = mép ô đầu tiên, count = số ô.
 */
export const UG_ROWS = [
  { code: 'A', name: 'Khu A – Sát tường Bắc', axis: 'x', z: -27.4, rotationY: 0, start: -31.05, count: 23 },
  { code: 'B', name: 'Khu B – Giữa phía Bắc', axis: 'x', z: -16.2, rotationY: Math.PI, start: -31.05, count: 23 },
  { code: 'C', name: 'Khu C – Giữa phía Nam', axis: 'x', z: -11.0, rotationY: 0, start: -31.05, count: 23 },
  { code: 'D', name: 'Khu D – Cạnh ramp (Bắc)', axis: 'x', z: 0.2, rotationY: Math.PI, start: -31.05, count: 12 },
  { code: 'E', name: 'Khu E – Cạnh ramp (Nam)', axis: 'x', z: 5.4, rotationY: 0, start: -31.05, count: 12 },
  { code: 'F', name: 'Khu F – Sát tường Nam', axis: 'x', z: 16.6, rotationY: Math.PI, start: -31.05, count: 23 },
  { code: 'G', name: 'Khu G – Trạm sạc EV phía Tây', axis: 'z', x: -41.4, rotationY: Math.PI / 2, start: -24.3, count: 14 },
  { code: 'H', name: 'Khu H – Trạm sạc EV phía Đông', axis: 'z', x: 41.4, rotationY: -Math.PI / 2, start: -24.3, count: 14 }
];

export const UNDERGROUND_CONFIG = {
  id: 'lot-underground',
  name: 'SPACEIN Tower – Bãi đỗ xe ngầm B1/B2',
  title: 'SPACEIN TOWER',
  subtitle: 'BASEMENT PARKING B1 · B2',

  dimensions: UG_DIMENSIONS,

  floors: [
    { id: 'basement_b1', index: 0, name: 'Tầng hầm B1', shortName: 'B1', elevation: -3.6, slotPrefix: 'B1' },
    { id: 'basement_b2', index: 1, name: 'Tầng hầm B2', shortName: 'B2', elevation: -7.2, slotPrefix: 'B2' }
  ],

  hotspots: [
    {
      id: 1,
      name: 'Lối vào hầm (Check-in)',
      shortName: 'Lối Vào',
      subName: 'Entrance Ramp',
      description: 'Cổng vào ở góc Tây Nam: camera nhận diện biển số, barie tự động, bốt bảo vệ check-in và thanh giới hạn chiều cao 2.2 m. Ramp dốc 15% đưa xe xuống thẳng làn phía Nam của B1.',
      position: { x: -24, y: 5.6, z: 44 },
      cameraPos: { x: -46, y: 11, z: 72 },
      cameraTarget: { x: -24, y: 0, z: 36 }
    },
    {
      id: 2,
      name: 'Lối ra hầm (Check-out)',
      shortName: 'Lối Ra',
      subName: 'Exit Ramp',
      description: 'Ramp đi lên tách riêng ở góc Đông Nam: thu phí tại bốt check-out, barie mở khi biển số khớp phiên gửi xe.',
      position: { x: 24, y: 5.6, z: 44 },
      cameraPos: { x: 46, y: 11, z: 72 },
      cameraTarget: { x: 24, y: 0, z: 36 }
    },
    {
      id: 3,
      name: 'Bên trong tầng hầm B1',
      shortName: 'Hầm B1',
      subName: 'Basement B1',
      description: 'Tầng đỗ xe chính trang bị 2 phân khu sạc xe điện EV Charging Hub hiện đại dọc theo hai bên tường Tây (Khu G) và tường Đông (Khu H). Bảng chỉ dẫn EV tối giản, mũi tên sơn trắng chỉ vòng lưu thông một chiều theo chiều kim đồng hồ.',
      position: { x: -14, y: -1.4, z: 11 },
      cameraPos: { x: -35.5, y: -1.5, z: 12.5 },
      cameraTarget: { x: 0, y: -2.9, z: -10 }
    },
    {
      id: 4,
      name: 'Ramp nội bộ giữa các tầng',
      shortName: 'Ramp Nội Bộ',
      subName: 'Inner Ramp',
      description: 'Ramp 2 làn có dải phân cách nối các tầng hầm: làn phía Bắc đi xuống, làn phía Nam đi lên.',
      position: { x: 22, y: -1.6, z: 2.8 },
      cameraPos: { x: 36.5, y: -1.4, z: 12.5 },
      cameraTarget: { x: 14, y: -4.8, z: 2 }
    },
    {
      id: 5,
      name: 'Bên trong tầng hầm B2',
      shortName: 'Hầm B2',
      subName: 'Basement B2',
      description: 'Tầng đỗ xe ngầm mở rộng tích hợp phân khu sạc xe điện EV thông minh dọc hai bên tường vây; lõi thang máy ở giữa tường Bắc kết nối trực tiếp lên sảnh chính tòa nhà.',
      position: { x: -14, y: -5.0, z: -5.4 },
      cameraPos: { x: -35.5, y: -5.1, z: -4 },
      cameraTarget: { x: 5, y: -6.6, z: -14 }
    },
    {
      id: 6,
      name: 'Toàn cảnh khu hầm',
      shortName: 'Toàn Cảnh',
      subName: 'Overview',
      description: 'Mặt đất phía trên hầm được làm trong suốt để nhìn xuyên xuống cả 2 tầng; tòa văn phòng nằm ở phía Bắc, cổng vào/ra tách riêng ở phía Nam.',
      position: { x: 0, y: 28, z: -23.5 },
      cameraPos: { x: 0, y: 52, z: 88 },
      cameraTarget: { x: 0, y: 0, z: 0 }
    }
  ]
};

/** Vị trí tâm từng ô của một dãy (tọa độ cục bộ của tầng). */
export function rowStallCenters(row) {
  const centers = [];
  for (let k = 0; k < row.count; k++) {
    const along = row.start + STALL_W * (k + 0.5);
    centers.push(row.axis === 'x' ? { x: along, z: row.z } : { x: row.x, z: along });
  }
  return centers;
}

/** Vị trí trụ biển "EV ZONE" ở B1: chiếm ô cuối dãy G (phía Nam). */
export const EV_TOTEM_SPOT = { floorIndex: 0, rowCode: 'G', minZ: 11 };
export const EV_TOTEM_SPOTS = [
  { floorIndex: 0, rowCode: 'G', minZ: 11 },
  { floorIndex: 0, rowCode: 'H', minZ: 11 },
  { floorIndex: 1, rowCode: 'G', minZ: 11 },
  { floorIndex: 1, rowCode: 'H', minZ: 11 }
];

/** Ô có bị bỏ không (trùng lõi thang máy, miệng ramp ngoài trời ở B1, hoặc chỗ đặt trụ biển EV). */
export function isBlocked(row, x, floorIndex, z = 0) {
  const half = STALL_W / 2 - 0.01;
  const { core, outerRamps } = UG_DIMENSIONS;
  if (row.code === 'A' && x + half > core.minX && x - half < core.maxX) return true;
  if (EV_TOTEM_SPOTS.some((s) => s.rowCode === row.code && s.floorIndex === floorIndex && z > s.minZ)) return true;
  if (row.code === 'F' && floorIndex === 0) {
    return [outerRamps.entrance.centerX, outerRamps.exit.centerX]
      .some((cx) => Math.abs(x - cx) < outerRamps.openingHalf + half);
  }
  return false;
}

/**
 * Sinh 275 ô đỗ cho 2 tầng hầm (B1: 134, B2: 141). Vị trí là tọa độ cục bộ của tầng (sàn tầng Y = 0);
 * worldY = cao độ tầng + 0.02.
 */
export function generateUndergroundSlots() {
  const slots = [];
  const plates = [
    '51G-999.99', '30F-712.83', '29A-842.19', '51K-123.45', '43A-624.91',
    '60C-319.45', '72A-443.12', '92B-891.07', '65A-332.90', '47E-124.68',
    '50H-112.34', '30E-998.42', '15A-348.90', '61B-771.22', '36A-434.30'
  ];
  const occupiedLimits = [64, 50]; // B1 đông nhất, B2 vắng hơn
  let index = 1;

  UNDERGROUND_CONFIG.floors.forEach((floor) => {
    UG_ROWS.forEach((row) => {
      let col = 0;
      rowStallCenters(row).forEach(({ x, z }) => {
        if (isBlocked(row, x, floor.index, z)) return;
        col += 1;

        const hash = (index * 37 + col * 17 + floor.index * 53 + row.code.charCodeAt(0) * 7) % 100;
        const occupiedLimit = occupiedLimits[floor.index];
        let status = hash < occupiedLimit ? 'occupied' : (hash < occupiedLimit + 14 ? 'reserved' : 'available');
        if (hash % 23 === 0) status = 'maintenance';

        const vehicle = status === 'occupied'
          ? {
              type: 'sedan',
              color: '#f5f5f5', // cùng màu xe với bãi nhiều tầng
              plate: plates[(hash + col) % plates.length],
              parkedAt: `Today, ${String(7 + (hash % 11)).padStart(2, '0')}:${String((hash * 7) % 60).padStart(2, '0')}`
            }
          : null;

        const isEV = row.code === 'G' || row.code === 'H';

        const zoneCode = floor.index === 0
          ? row.code
          : String.fromCharCode('I'.charCodeAt(0) + (row.code.charCodeAt(0) - 'A'.charCodeAt(0)));
        const slotId = `${zoneCode}${String(col).padStart(2, '0')}`;

        slots.push({
          id: slotId,
          index: index++,
          floorId: floor.id,
          floorIndex: floor.index,
          floorName: floor.name,
          zoneCode: zoneCode,
          zoneName: `${floor.shortName} · ${row.name}`,
          rowCode: row.code,
          rowName: row.name,
          col,
          position: { x, y: 0.02, z },
          worldY: floor.elevation + 0.02,
          rotationY: row.rotationY,
          width: 2.5,
          length: 5.0,
          status,
          isHandicap: false,
          isVIP: false,
          isEV,
          vehicle,
          reservedBy: status === 'reserved' ? `User_ID#${9100 + hash}` : null,
          reservedUntil: status === 'reserved' ? `18:${String((hash * 3) % 60).padStart(2, '0')}` : null,
          hourlyRate: isEV ? '25.000đ/giờ (EV)' : '20.000đ/giờ'
        });
      });
    });
  });

  return slots;
}
