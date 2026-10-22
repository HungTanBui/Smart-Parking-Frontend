/**
 * buildingConfig.js - 4-Level Data Schema (Floor G, 1, 2, Rooftop), Realistic Switchback Ramp,
 * Detailed External Staircases with Fan Struts, and 8 Architectural Hotspots. (No EV, No Basement)
 *
 * Building footprint (local floor coordinates):
 *   X: -43 → +43  (width = 86m)
 *   Z: -21 → +21  (depth = 42m)
 *   North face (rear):  Z ≈ -21
 *   South face (front): Z ≈ +21  ← ramp sits here
 *
 * Ramp geometry (RampBuilder.js):
 *   frontZ = 21.5,  rampWidth = 5.5
 *   Inner wall of ramp: z ≈ 21.5 - 5.5/2 = 18.75
 *
 * Slot sizing (SlotBuilder.js):
 *   stallFrameGeo: 2.7 × 5.2 m
 *   padGeo:        2.36 × 4.8 m
 *   With rot=Math.PI, frame extends ±2.6 m in Z from slot center.
 *   → South row center: z = 18.75 - 2.6 - 0.15 ≈ 16.0 (0.15 m clearance from ramp wall)
 *
 * Ramp connections to floor (entrance openings in south wall):
 *   Right turnaround loop: center (x=+28, z=24.4) — opening in south wall x ∈ [+19, +34]
 *   Left  turnaround loop: center (x=-34, z=24.4) — opening in south wall x ∈ [-43, -27]
 *                                                    (coincides with building west corner)
 *
 * Staircase positions (PropsBuilder.js):
 *   East exterior staircase (Hotspot 6): x ≈ +36~+43, z ≈ -24 ~ -18
 *   West scissor stair tower (Hotspot 7): x ≈ -18.5 ~ -10.5, z ≈ -24 ~ -19.5
 */

export const BUILDING_CONFIG = {
  id: 'parking-facility-central',
  name: 'Central Multi-Level Parking Facility',
  dimensions: {
    width: 86,
    depth: 42,
    floorHeight: 3.8,
    slabThickness: 0.35
  },
  ramp: {
    type: 'switchback',
    length: 68,
    width: 5.5,
    frontZ: 21.25,
    wallHeight: 1.15
  },
  billboard: {
    width: 28, height: 9, x: -26, y: 7.2, z: -21.3
  },
  elevatorTowers: [
    { id: 'core-main', x: -15, z: -21.8, width: 5.2, depth: 3.8, height: 13.5 }
  ],
  columnsGrid: {
    colX: [-30.0, -18.0, -6.0, 6.0, 18.0, 30.0],
    colZ: [-17.8, -2.8, 2.8, 16.0],
    sizeX: 0.65,
    sizeZ: 0.65
  },
  hotspots: [
    {
      id: 1,
      name: 'Lối Vào (Entrance)',
      shortName: 'Lối Vào',
      subName: 'Entrance',
      description: 'Toàn cảnh khu vực cổng vào với cổng chính có biển hiệu overhead, cổng đi bộ, bốt kiểm soát, barie tự động và vạch dẫn hướng.',
      position: { x: -41.0, y: 3.2, z: 34.0 },
      cameraPos: { x: -56.0, y: 14.0, z: 54.0 },
      cameraTarget: { x: -41.0, y: 2.0, z: 32.0 }
    },
    {
      id: 2,
      name: 'Bên Trong Bãi Đỗ (Interior)',
      shortName: 'Bên Trong Bãi Đỗ',
      subName: 'Parking Deck',
      description: 'Góc nhìn rộng bên trong bãi đỗ bao quát hệ cột chịu lực sọc an toàn vàng/đen, vạch sơn sàn, các hàng xe sedan và máng đèn LED trần.',
      position: { x: -16.0, y: 2.0, z: 6.0 },
      cameraPos: { x: -34.0, y: 2.8, z: 14.0 },
      cameraTarget: { x: 2.0, y: 1.8, z: 4.0 }
    },
    {
      id: 3,
      name: 'Đường Lên Các Tầng (Ramp)',
      shortName: 'Đường Lên Các Tầng',
      subName: 'Ramp Up',
      description: 'Góc nhìn toàn cảnh mặt tiền bao quát trọn vẹn toàn bộ hệ thống 3 tầng ram dốc song song đưa xe di chuyển lên các tầng đỗ phía trên.',
      position: { x: 0.0, y: 7.0, z: 26.5 },
      cameraPos: { x: -4.0, y: 13.0, z: 74.0 },
      cameraTarget: { x: 0.0, y: 5.5, z: 23.0 }
    },
    {
      id: 4,
      name: 'Tầng Thượng (Rooftop)',
      shortName: 'Tầng Thượng',
      subName: 'Rooftop Deck',
      description: 'Góc nhìn rộng từ trên cao bao quát toàn bộ mặt sàn tầng thượng, dải phân cách trung tâm với dàn đèn đường đôi uốn cong và các ô đỗ xe.',
      position: { x: 0.0, y: 13.5, z: 0.0 },
      cameraPos: { x: 55.0, y: 44.0, z: 58.0 },
      cameraTarget: { x: 0.0, y: 11.4, z: 0.0 }
    },
    {
      id: 5,
      name: 'Lối Ra (Exit)',
      shortName: 'Lối Ra',
      subName: 'Exit',
      description: 'Toàn cảnh khu vực cổng ra với cổng xe có biển overhead, cổng đi bộ bên trái, bốt thu phí, barie kiểm soát và khúc cua thoát ra đường chính.',
      position: { x: 52.0, y: 3.5, z: 24.0 },
      cameraPos: { x: 68.0, y: 14.0, z: 46.0 },
      cameraTarget: { x: 52.0, y: 2.5, z: 22.0 }
    },
    {
      id: 6,
      name: 'Cầu Thang Thoát Hiểm (Stairs)',
      shortName: 'Cầu Thang Thoát Hiểm',
      subName: 'Escape Stairs',
      description: 'Góc nhìn rộng bao quát toàn bộ kết cấu cầu thang thoát hiểm thép 4 tầng ngoài trời từ chân thang mặt đất lên đến cửa buồng thang tầng mái.',
      position: { x: 36.0, y: 7.5, z: -22.5 },
      cameraPos: { x: 58.0, y: 14.0, z: -44.0 },
      cameraTarget: { x: 36.0, y: 6.8, z: -21.8 }
    },
    {
      id: 7,
      name: 'Thang Máy (Elevator)',
      shortName: 'Thang Máy',
      subName: 'Elevator',
      description: 'Góc nhìn rộng trực diện bao quát toàn bộ 3 tầng và tháp thang máy kính quan sát mặt sau từ mặt đất lên đến đỉnh tháp.',
      position: { x: -15.0, y: 7.5, z: -22.5 },
      cameraPos: { x: -15.0, y: 14.0, z: -52.0 },
      cameraTarget: { x: -15.0, y: 7.0, z: -21.8 }
    }
  ],
  floors: [
    { id: 'floor_0', index: 0, name: 'Floor G (Ground / Tầng Trệt)', shortName: 'G', elevation: 0, isRooftop: false, slotPrefix: 'G' },
    { id: 'floor_1', index: 1, name: 'Floor 1 (Level 1 / Tầng 1)', shortName: 'F1', elevation: 3.8, isRooftop: false, slotPrefix: '1' },
    { id: 'floor_2', index: 2, name: 'Floor 2 (Level 2 / Tầng 2)', shortName: 'F2', elevation: 7.6, isRooftop: false, slotPrefix: '2' },
    { id: 'floor_3', index: 3, name: 'Floor 3 (Rooftop Deck / Tầng Thượng)', shortName: 'Tầng thượng', elevation: 11.4, isRooftop: true, slotPrefix: '3' }
  ]
};

// ─────────────────────────────────────────────────────────────────────────────
// FORBIDDEN ZONE — chỉ bỏ slot đúng tại cửa / lối xe ra vào và cửa cầu thang
//
// [A] Bên trong slab vật lý ramp (z ≥ 18.5) — không thể đặt slot vào ramp
//
// [B] Cửa vào PHẢI từ ramp (Right Turnaround Loop, tâm x=+28):
//     → Cấm: x ∈ [+18, +34] VÀ z > 9
//
// [C] Cửa vào TRÁI từ ramp (Left Turnaround Loop, tâm x=-34):
//     → Cấm: x < -30 VÀ z > 9
//
// [D] Cầu thang bộ ngoài Đông (Hotspot 6) — footprint + 1.5m clearance
//     → Cấm: x > 33.5 VÀ z < -16
//
// [E] Tháp thang scissor Tây (Hotspot 7) — footprint + 1.5m clearance
//     → Cấm: x ∈ (-18.5, -10.5) VÀ z < -18.5
//
// [F] CỬA CẦU THANG — khoảng trống trước cửa vào mỗi buồng thang (clearance 2m)
//     Cửa mặt hướng Bắc (vào sàn xe), nằm tại z ≈ -19.8 đến -20.8
//     Slot gần nhất ở z = -17.8 → khoảng cách ~2m, vừa đủ, nhưng slot ngay trước
//     mặt cửa thì loại để tránh chắn lối thoát hiểm:
//
//     [F1] Cửa Tháp Thang Tây (x=-15, z=-21.8): gap tại x ∈ [-18.5, -11.5]
//     [F2] Cửa Cầu Thang Đông Level 1 (portal x=25.5): gap tại x ∈ [23.5, 27.5]
//     [F3] Cửa Cầu Thang Đông Level 2 (portal x=32.2): gap tại x ∈ [30.2, 34.2]
// ─────────────────────────────────────────────────────────────────────────────
function isInForbiddenZone(x, z, floorIndex = 0) {
  // [A] Bên trong slab vật lý ramp
  if (z >= 18.5) return true;

  // [B] Cửa vào phải từ ramp (Right Turnaround Loop ≈ x=+28)
  // Xe từ ramp rẽ vào sàn tại x ∈ [26.0, 36.0].
  // Khu vực x > 36.0 bố trí đúng 2 slot đỗ xe ở góc Đông Nam, bảo đảm lối vào thông thoáng.
  if (x >= 26.0 && x <= 36.0 && z > 9.0) return true;

  // [C] Cửa vào trái lên dốc (Left Turnaround Loop ≈ x=-34)
  // CHỈ CÓ TẠI TẦNG 1 VÀ TẦNG 2. Tầng Rooftop và Tầng G không có vòng rẽ lên dốc bên trái.
  // Xe rẽ lên dốc tại x <= -33.5. Khu vực x >= -32.0 (ô đỏ phía Tây Nam) an toàn để đặt slot.
  if (floorIndex === 1 || floorIndex === 2) {
    if (x < -32.0 && z > 9.0) return true;
  }

  // [D] Cầu thang bộ ngoài Đông (Hotspot 6) buồng thang & chiếu nghỉ
  if (x > 33.5 && z < -16.0) return true;

  // [E] Tháp thang máy kính Tây (Hotspot 7)
  if (x > -18.5 && x < -10.5 && z < -18.5) return true;

  // [F1] Clearance trước cửa Tháp Thang Máy Tây — không đặt slot ngay trước mặt cửa
  if (x >= -18.5 && x <= -11.5 && z >= -20.0 && z <= -15.5) return true;

  // [F2] Clearance trước cửa Cầu Thang Đông L1 (portal x=25.5) — chỉ áp dụng Tầng 1
  if (floorIndex === 1 && x >= 23.5 && x <= 27.5 && z >= -20.0 && z <= -15.5) return true;

  // [F3] Clearance trước cửa Cầu Thang Đông L2 (portal x=32.2) — chỉ áp dụng Tầng 2
  if (floorIndex === 2 && x >= 30.2 && x <= 34.2 && z >= -20.0 && z <= -15.5) return true;

  // [G] Cửa xuất xe Check-Out mặt Đông (Exit Portal x ≈ +43, z ≈ +9.5)
  // Bỏ slot chắn ngay trước cửa xuất xe ở dãy tường Đông
  if (x > 35.0 && z > 6.8 && z < 14.0) return true;

  return false;
}


/**
 * generateBuildingSlots
 *
 * Layout (nhìn từ trên xuống):
 *
 *  ┌─────────────────── TƯỜNG BẮC (z=-21) ──────────────────────┐
 *  │ [N z=-17.8] ○○○○○○─[THÁP TÂY]─○○○○○○○○○○○○○○○○○○○       │
 *  │                 ← làn xe Bắc (z ≈ -13 đến -8) →          │
 *  │ [CA z=-2.8]  ●●●●●●●●●●●●●●●●●●●●●●●●●●●●●●             │
 *  │ ─────────── dải phân cách trung tâm (z=0) ─────────────── │
 *  │ [CB z=+2.8]  ●●●●●●●●●●●●●●●●●●●●●●●●●●●●●●             │
 *  │                 ← làn xe Nam (z ≈ +5 đến +10) →          │
 *  │ [S z=+16.0] ○○○○○○○○○○○ GAP_RIGHT ○○○○                   │
 *  │                              ↑ cửa vào x≈+28              │
 *  │             ← CLEARANCE → [RAMP SLAB z≥18.75] →          │
 *  └─────────────────── TƯỜNG NAM / RAMP (z=+21) ───────────────┘
 *
 *  [W x=-38.5]: slot dọc z ∈ [-11, +8.6]
 *  [E x=+38.5]: slot dọc z ∈ [-8.2, +8.6]
 */

// ── Bảng ánh xạ 24 Zone liên tục từ A đến X theo tầng và vị trí hình học (khớp chuẩn 100% với Database) ──
export const FLOOR_ZONE_MAP = {
  0: {
    S: { code: 'A', name: 'Khu A', desc: 'Dãy tường phía Nam dọc theo ram dốc tầng G' },
    W: { code: 'B', name: 'Khu B', desc: 'Dãy tường bên trái tầng G' },
    E: { code: 'C', name: 'Khu C', desc: 'Dãy tường bên phải gần thang thoát hiểm tầng G' },
    N: { code: 'D', name: 'Khu D', desc: 'Dãy tường phía sau gần thang máy tầng G' },
    CA: { code: 'E', name: 'Khu E', desc: 'Cụm đôi trung tâm hướng Bắc tầng G' },
    CB: { code: 'F', name: 'Khu F', desc: 'Cụm đôi trung tâm hướng Nam tầng G' }
  },
  1: {
    S: { code: 'G', name: 'Khu G', desc: 'Dãy tường phía Nam dọc theo ram dốc tầng 1' },
    W: { code: 'H', name: 'Khu H', desc: 'Dãy tường bên trái tầng 1' },
    E: { code: 'I', name: 'Khu I', desc: 'Dãy tường bên phải gần thang thoát hiểm tầng 1' },
    N: { code: 'J', name: 'Khu J', desc: 'Dãy tường phía sau gần thang máy tầng 1' },
    CA: { code: 'K', name: 'Khu K', desc: 'Cụm đôi trung tâm hướng Bắc tầng 1' },
    CB: { code: 'L', name: 'Khu L', desc: 'Cụm đôi trung tâm hướng Nam tầng 1' }
  },
  2: {
    S: { code: 'M', name: 'Khu M', desc: 'Dãy tường phía Nam dọc theo ram dốc tầng 2' },
    W: { code: 'N', name: 'Khu N', desc: 'Dãy tường bên trái tầng 2' },
    E: { code: 'O', name: 'Khu O', desc: 'Dãy tường bên phải gần thang thoát hiểm tầng 2' },
    N: { code: 'P', name: 'Khu P', desc: 'Dãy tường phía sau gần thang máy tầng 2' },
    CA: { code: 'Q', name: 'Khu Q', desc: 'Cụm đôi trung tâm hướng Bắc tầng 2' },
    CB: { code: 'R', name: 'Khu R', desc: 'Cụm đôi trung tâm hướng Nam tầng 2' }
  },
  3: {
    S: { code: 'S', name: 'Khu S', desc: 'Dãy tường phía Nam ngoài trời tầng mái' },
    W: { code: 'T', name: 'Khu T', desc: 'Dãy phía Tây ngoài trời tầng mái' },
    E: { code: 'U', name: 'Khu U', desc: 'Dãy phía Đông ngoài trời tầng mái' },
    N: { code: 'V', name: 'Khu V', desc: 'Dãy phía Bắc ngoài trời tầng mái' },
    CA: { code: 'W', name: 'Khu W', desc: 'Cụm đôi trung tâm hướng Bắc tầng mái' },
    CB: { code: 'X', name: 'Khu X', desc: 'Cụm đôi trung tâm hướng Nam tầng mái' }
  }
};

export function generateBuildingSlots() {
  const slots = [];
  const floors = BUILDING_CONFIG.floors;

  // Chỉ 1 kiểu xe sedan duy nhất đồng bộ toàn bộ bãi đỗ xe theo yêu cầu
  const vehicleModels = ['sedan'];

  // Bảng màu thực tế: ~75% trắng, đen, bạc, xám; 25% màu nhấn (đỏ đậm, xanh navy, nâu, rêu)
  const carColors = [
    // 75% Neutral
    '#f8fafc', // Polar White
    '#ffffff', // Pure White
    '#f1f5f9', // Pearl White
    '#0f172a', // Obsidian Black
    '#1e293b', // Metallic Black
    '#334155', // Charcoal Gray
    '#475569', // Slate Gray
    '#64748b', // Steel Gray
    '#94a3b8', // Silver Metallic
    '#cbd5e1', // Billet Silver
    '#e2e8f0', // Glacier Silver
    '#18181b', // Phantom Black
    // 25% Accent
    '#991b1b', // Deep Crimson Red
    '#831843', // Dark Burgundy
    '#1e3a8a', // Midnight Navy Blue
    '#1d4ed8', // Royal Blue
    '#78350f', // Bronze / Earth Brown
    '#14532d', // Forest Emerald
  ];

  const plates = [
    '29A-842.19', '51G-931.25', '30F-712.83', '43A-624.91', '14B-582.40',
    '60C-319.45', '72A-443.12', '92B-891.07', '65A-332.90', '47E-124.68',
    '50H-112.34', '30E-998.42', '43C-556.71', '15A-348.90', '61B-771.22'
  ];

  let slotIndexGlobal = 1;

  // Helper: Generates 4 slot X coordinates for a bay centered at bayCenterX
  // Mỗi nhóm 4 slot rộng 4 * 2.7m = 10.8m, giữa 2 nhóm cách nhau 1.2m để đặt cột
  const get4SlotBay = (bayCenterX, slotWidth = 2.7) => [
    bayCenterX - 1.5 * slotWidth,
    bayCenterX - 0.5 * slotWidth,
    bayCenterX + 0.5 * slotWidth,
    bayCenterX + 1.5 * slotWidth
  ];

  floors.forEach((floor) => {
    const defs = [];

    if (floor.isRooftop) {
      // ════════════════════════════════════════════════════════════════════════
      // ROOFTOP SLOTS: Không bị vướng cột đỡ mái phía trên
      // → Các dãy viền xung quanh (North, South, West, East) không cần chia nhóm 4 slot,
      //   lấp đầy các khoảng trống mà vẫn bảo đảm khoảng cách an toàn,
      //   không chắn lối xe vào từ ramp (x ∈ [26.0, 34.5] phía Nam),
      //   không chắn cửa thang máy (x ∈ [-18.5, -11.5] phía Bắc),
      //   và không chắn buồng thang thoát hiểm (x > 33.5 phía Bắc/Đông).
      // ════════════════════════════════════════════════════════════════════════

      // ── 1. DÃY TƯỜNG BẮC (North Row, z = -17.8) ─────────────────────────
      // Tây buồng thang máy: 8 slots liên tục đều đặn
      const northWestSlots = [-38.9, -36.2, -33.5, -30.8, -28.1, -25.4, -22.7, -20.0];
      northWestSlots.forEach((x) => {
        defs.push({ x, z: -17.8, rot: 0, rowCode: 'N', rowName: 'North Edge' });
      });

      // Đông buồng thang máy (tránh elevator [-18.5, -11.5] và buồng thang thoát hiểm [> 33.5]):
      // 16 slots liên tục không ngắt quãng bởi cột
      const northEastSlots = [
        -9.8, -7.1, -4.4, -1.7, 1.0, 3.7, 6.4, 9.1,
        11.8, 14.5, 17.2, 19.9, 22.6, 25.3, 28.0, 30.7
      ];
      northEastSlots.forEach((x) => {
        defs.push({ x, z: -17.8, rot: 0, rowCode: 'N', rowName: 'North Edge' });
      });

      // ── 2. DÃY TƯỜNG NAM (South Row, z = 16.0) ──────────────────────────
      // Tây lối xe vào từ ramp: 22 slots liên tục lấp đầy khoảng trống phía Tây Nam và khu vực màu đỏ
      const southWestSlots = [
        -33.0, -30.3, -27.6, -24.9, -22.2, -19.5, -16.8, -14.1, -11.4, -8.7,
        -6.0, -3.3, -0.6, 2.1, 4.8, 7.5, 10.2, 12.9, 15.6,
        18.3, 21.0, 23.7
      ];
      southWestSlots.forEach((x) => {
        defs.push({ x, z: 16.0, rot: Math.PI, rowCode: 'S', rowName: 'South Edge' });
      });

      // Lối xe vào từ ramp: x ∈ [26.0, 36.0] hoàn toàn thông thoáng cho xe chạy

      // Đông lối xe vào (Góc Đông Nam): Chỉ 2 slot để thông thoáng lối xe vào
      const southEastSlots = [37.35, 40.05];
      southEastSlots.forEach((x) => {
        defs.push({ x, z: 16.0, rot: Math.PI, rowCode: 'S', rowName: 'South Edge' });
      });

      // ── 3. DÃY TƯỜNG TÂY (West Row, x = -38.5) ──────────────────────────
      // 8 slots đều đặn, không có khoảng cách chia đôi do không có cột
      const westSlotsRooftop = [-9.6, -6.9, -4.2, -1.5, 1.2, 3.9, 6.6, 9.3];
      westSlotsRooftop.forEach((z) => {
        defs.push({ x: -38.5, z, rot: Math.PI / 2, rowCode: 'W', rowName: 'West Edge' });
      });

      // ── 4. DÃY TƯỜNG ĐÔNG (East Row, x = +38.5) ──────────────────────────
      // 9 slots liên tục, mở rộng lên phía Bắc (cách buồng thang thoát hiểm an toàn)
      // và xuống phía Nam, lấp đầy các khoảng trống thừa
      const eastSlotsRooftop = [-12.4, -9.7, -7.0, -4.3, -1.6, 1.1, 3.8, 6.5, 9.2];
      eastSlotsRooftop.forEach((z) => {
        defs.push({ x: 38.5, z, rot: -Math.PI / 2, rowCode: 'E', rowName: 'East Edge' });
      });

      // ── 5. CỤM ĐÔI TRUNG TÂM (Center Double Row, Hotspot ⑤) ───────────────
      // 5 nhóm 4 slot đối xứng, dải phân cách giữa các nhóm là vị trí đặt cột đèn cao áp
      const centerBays = [-24.0, -12.0, 0.0, 12.0, 24.0];
      centerBays.forEach((bayX) => {
        get4SlotBay(bayX).forEach((x) => {
          defs.push({ x, z: -2.8, rot: Math.PI, rowCode: 'CA', rowName: 'Center North Row' });
          defs.push({ x, z: 2.8, rot: 0, rowCode: 'CB', rowName: 'Center South Row' });
        });
      });

    } else {
      // ════════════════════════════════════════════════════════════════════════
      // CÁC TẦNG DƯỚI (Ground, Floor 1, Floor 2):
      // Giữ nguyên cơ cấu nhóm 4 slot tương ứng lưới cột chịu lực
      // ════════════════════════════════════════════════════════════════════════

      // ── 1. DÃY TƯỜNG BẮC (North Row, z=-17.8) ─────────────────────────────
      const northBays = [-36.0, -24.0, -12.0, 0.0, 12.0, 24.0, 36.0];
      northBays.forEach((bayX) => {
        get4SlotBay(bayX).forEach((x) => {
          defs.push({ x, z: -17.8, rot: 0, rowCode: 'N', rowName: 'North Edge' });
        });
      });

      // ── 2. DÃY TƯỜNG NAM (South Row, z=+16.0) ─────────────────────────────
      // Bổ sung slot tại ô đỏ góc Tây Nam (x = -33.45, x = -30.75) liền kề Bay -24
      if (floor.index === 0) {
        defs.push({ x: -33.45, z: 16.0, rot: Math.PI, rowCode: 'S', rowName: 'South Edge' });
      }
      defs.push({ x: -30.75, z: 16.0, rot: Math.PI, rowCode: 'S', rowName: 'South Edge' });

      const southBays = [-24.0, -12.0, 0.0, 12.0, 24.0, 36.0];
      southBays.forEach((bayX) => {
        get4SlotBay(bayX).forEach((x) => {
          defs.push({ x, z: 16.0, rot: Math.PI, rowCode: 'S', rowName: 'South Edge' });
        });
      });

      // ── 3. DÃY TƯỜNG TÂY (West Row, x=-38.5) ─────────────────────────────
      const westSlots = [
        -9.6, -6.8, -4.0, -1.2,
        1.2, 4.0, 6.8, 9.6
      ];
      westSlots.forEach((z) => {
        defs.push({ x: -38.5, z, rot: Math.PI / 2, rowCode: 'W', rowName: 'West Edge' });
      });

      // ── 4. DÃY TƯỜNG ĐÔNG (East Row, x=+38.5) ─────────────────────────────
      // Bổ sung 2 slot tại ô đỏ góc Đông Bắc (z = -12.6, -9.8) phía trên
      const eastSlots = [-12.6, -9.8, -7.0, -4.2, -1.4, 1.4, 4.2, 7.0];
      eastSlots.forEach((z) => {
        defs.push({ x: 38.5, z, rot: -Math.PI / 2, rowCode: 'E', rowName: 'East Edge' });
      });

      // ── 5. CỤM ĐÔI TRUNG TÂM (Center Double Row, Hotspot ⑤) ──────────────
      const centerBays = [-24.0, -12.0, 0.0, 12.0, 24.0];
      centerBays.forEach((bayX) => {
        get4SlotBay(bayX).forEach((x) => {
          defs.push({ x, z: -2.8, rot: Math.PI, rowCode: 'CA', rowName: 'Center North Row' });
          defs.push({ x, z: 2.8, rot: 0, rowCode: 'CB', rowName: 'Center South Row' });
        });
      });
    }

    // ── Lọc vùng cấm & đánh số colNum liên tục theo từng dãy ──────────────
    const rowCounters = {};
    const validDefs = defs.filter((d) => !isInForbiddenZone(d.x, d.z, floor.index));
    validDefs.forEach((def) => {
      rowCounters[def.rowCode] = (rowCounters[def.rowCode] || 0) + 1;
      def.colNum = rowCounters[def.rowCode];
    });

    // ── Tạo dữ liệu slot ──────────────────────────────────────────────────
    validDefs.forEach((def, sIdx) => {
      const localY = 0.02;
      const worldY = floor.elevation + localY;
      const zoneInfo = FLOOR_ZONE_MAP[floor.index]?.[def.rowCode] || { code: def.rowCode, name: def.rowName };
      const zoneCode = zoneInfo.code;
      const zoneName = zoneInfo.name;
      const slotId = `${floor.slotPrefix}-${zoneCode}${String(def.colNum).padStart(2, '0')}`;

      const hash = (floor.index * 179 + sIdx * 37 + def.colNum * 19) % 100;
      let status = 'available';
      let vehicle = null;
      const isHandicap = (def.rowCode === 'W' && def.colNum <= 2);
      const isVIP = (def.rowCode === 'S' && def.colNum <= 2);

      if (slotId === '1-J02') {
        status = 'available';
        vehicle = null;
      } else if (hash < 55) {
        status = 'occupied';
        vehicle = {
          type: vehicleModels[(hash + sIdx) % vehicleModels.length],
          color: '#f5f5f5',
          plate: plates[(hash + floor.index + sIdx) % plates.length],
          parkedAt: `Today, ${String(7 + (hash % 11)).padStart(2, '0')}:${String((hash * 7) % 60).padStart(2, '0')}`
        };
      } else if (hash < 73) {
        status = 'reserved';
      }

      slots.push({
        id: slotId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: floor.index,
        floorName: floor.name,
        rowCode: zoneCode,
        physicalRow: def.rowCode,
        rowName: zoneName,
        col: def.colNum,
        position: { x: def.x, y: localY, z: def.z },
        worldY,
        rotationY: def.rot,
        width: 2.5,
        length: 5.0,
        status,
        isHandicap,
        isVIP,
        vehicle,
        reservedBy: status === 'reserved' ? `User_ID#${8800 + hash}` : null,
        reservedUntil: status === 'reserved' ? `18:${String((hash * 3) % 60).padStart(2, '0')}` : null,
        hourlyRate: isVIP ? '$4.00/hr' : '$2.00/hr'
      });
    });
  });

  return slots;
}
