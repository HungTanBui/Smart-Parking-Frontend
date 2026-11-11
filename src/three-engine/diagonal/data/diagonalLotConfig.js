/**
 * diagonalLotConfig.js - 144-Slot Angled Herringbone Plaza Parking Facility
 *
 * Thiết kế kiến trúc độc lập hoàn toàn so với Bãi Ngoài Trời (Solar Campus),
 * mô phỏng sát thực tế bố cục bãi đỗ xe xếp chéo xương cá (Herringbone) từ ảnh tham chiếu:
 * - Khối đế bê tông Panorama trải ngang (116m rộng × 92m sâu × 3.5m dày)
 * - Cổng Vào (Check-in Gate) đặt tại Đại lộ Cánh Tây (X = -45.5m, Z = +35.0m)
 * - Cổng Ra (Check-out Gate) đặt tại Đại lộ Cánh Đông (X = +45.5m, Z = +35.0m)
 * - 8 Dãy đỗ xe xếp chéo hình bình hành (Parallelogram Stalls 36°) chạy ngang liên tục:
 *   Mỗi dãy gồm 3 phân đoạn × 6 ô = 18 ô/dãy, ngăn cách bởi 2 Đảo cây hình bình hành vát chéo 36°
 *   nằm xen giữa hàng xe và 2 Đảo mũi tàu bo vỉa sơn ĐỎ (Red-Curbed Angled Nose Islands) ở hai đầu dãy.
 * - Tổng cộng: 8 dãy × 18 ô = 144 ô đỗ xe xếp chéo (Zones A, B, C, D, E, F, G và EV/H).
 */

export const DIAGONAL_ANGLE = Math.PI / 5.6; // ~32.1° (0.561 rad)
export const DIAGONAL_TAN = Math.tan(DIAGONAL_ANGLE); // ~0.628

// Tọa độ X tại trục xương sống (spine) cho 18 ô đỗ mỗi dãy (chia thành 3 cụm × 6 ô, xen giữa là 2 đảo cây hình bình hành)
// Đã cân chỉnh dịch +1.65m để bù lại độ vát chéo (-3.30m) của các hàng xe, giúp hai đảo cỏ mũi tàu ở 2 đầu (Tây & Đông) cân đối tuyệt đối về kích thước & diện tích
export const ROW_SPINE_SLOT_X = [
  // Cụm Tây (Ô 01..06): X từ -31.95 đến -12.15 (tâm các ô -30.30 đến -13.80)
  -30.30, -27.00, -23.70, -20.40, -17.10, -13.80,
  // [Đảo cây hình bình hành Tây: X từ -12.15 đến -8.25, tâm -10.20, rộng 3.90m]
  // Cụm Giữa (Ô 07..12): X từ -8.25 đến +11.55 (tâm các ô -6.60 đến +9.90)
  -6.60, -3.30, 0.00, 3.30, 6.60, 9.90,
  // [Đảo cây hình bình hành Đông: X từ +11.55 đến +15.45, tâm +13.50, rộng 3.90m]
  // Cụm Đông (Ô 13..18): X từ +15.45 đến +35.25 (tâm các ô +17.10 đến +33.60)
  17.10, 20.40, 23.70, 27.00, 30.30, 33.60
];

export const MID_ISLAND_SPINE_X = [-10.20, 13.50];
export const MID_ISLAND_WIDTH_X = 3.90;
export const ROW_OUTER_SPINE_WEST_X = -31.95; // Mép ngoài cùng phía Tây tại trục spine
export const ROW_OUTER_SPINE_EAST_X = 35.25;  // Mép ngoài cùng phía Đông tại trục spine
export const ROW_OUTER_SPINE_X = 33.60;
export const ROW_DEPTH_Z = 5.30; // Chiều sâu mỗi hàng đơn theo trục Z (hàng đôi = 10.60m)

/**
 * 5 Cụm đảo/dãy xếp chéo từ Bắc xuống Nam:
 * Toàn bộ các dãy dùng chung góc nghiêng hình bình hành (slantSign = -1) giống hệt ảnh tham chiếu,
 * giúp các đảo mũi tàu bo vỉa đỏ và đảo cây hình bình hành giữa dãy song song tuyệt đối với nhau.
 */
export const DIAGONAL_BLOCKS = [
  {
    id: 'BLOCK_NORTH_SINGLE',
    isDouble: false,
    spineZ: -42.6, // Mép Bắc tại Z = -42.6, mép Nam giáp Aisle 4 tại Z = -37.3
    zMin: -42.6,
    zMax: -37.3,
    slantSign: -1,
    southRow: {
      code: 'D',
      name: 'Zone D',
      centerZ: -39.95,
      openDirZ: +1, // Mở mặt ra làn Aisle 4 phía Nam
      colOffset: 0,
      slantSign: -1
    }
  },
  {
    id: 'BLOCK_DOUBLE_3',
    isDouble: true,
    spineZ: -25.4, // Bắc: [-30.7, -25.4], Nam: [-25.4, -20.1]
    zMin: -30.7,
    zMax: -20.1,
    slantSign: -1,
    northRow: {
      code: 'C',
      name: 'Zone C',
      centerZ: -28.05,
      openDirZ: -1, // Mở mặt ra Aisle 4 phía Bắc
      colOffset: 0,
      slantSign: 1 // C01–C18 (hàng lẻ thứ 7 tính từ dưới lên): vát sang trái
    },
    southRow: {
      code: 'C',
      name: 'Zone C',
      centerZ: -22.75,
      openDirZ: +1, // Mở mặt ra Aisle 3 phía Nam
      colOffset: 18,
      slantSign: -1
    }
  },
  {
    id: 'BLOCK_DOUBLE_2',
    isDouble: true,
    spineZ: -8.4, // Bắc: [-13.7, -8.4], Nam: [-8.4, -3.1]
    zMin: -13.7,
    zMax: -3.1,
    slantSign: -1,
    northRow: {
      code: 'B',
      name: 'Zone B',
      centerZ: -11.05,
      openDirZ: -1, // Mở mặt ra Aisle 3 phía Bắc
      colOffset: 0,
      slantSign: 1 // B01–B18 (hàng lẻ thứ 5 tính từ dưới lên): vát sang trái
    },
    southRow: {
      code: 'B',
      name: 'Zone B',
      centerZ: -5.75,
      openDirZ: +1, // Mở mặt ra Aisle 2 phía Nam
      colOffset: 18,
      slantSign: -1
    }
  },
  {
    id: 'BLOCK_DOUBLE_1',
    isDouble: true,
    spineZ: 8.6, // Bắc: [3.3, 8.6], Nam: [8.6, 13.9]
    zMin: 3.3,
    zMax: 13.9,
    slantSign: -1,
    northRow: {
      code: 'A',
      name: 'Zone A',
      centerZ: 5.95,
      openDirZ: -1, // Mở mặt ra Aisle 2 phía Bắc
      colOffset: 0,
      slantSign: 1 // A01–A18 (hàng lẻ thứ 3 tính từ dưới lên): vát sang trái
    },
    southRow: {
      code: 'A',
      name: 'Zone A',
      centerZ: 11.25,
      openDirZ: +1, // Mở mặt ra Aisle 1 phía Nam
      colOffset: 18,
      slantSign: -1
    }
  },
  {
    id: 'BLOCK_SOUTH_PROMENADE',
    isDouble: false,
    spineZ: 24.8, // Mép Bắc giáp Aisle 1 tại Z = 19.5, mép Nam giáp Quảng trường tại Z = 24.8
    zMin: 19.5,
    zMax: 24.8,
    slantSign: 1, // Vát chéo sang trái (ngược hướng với các dãy A,B,C,D) để xe đi từ phía Đông vào thuận hướng
    northRow: {
      code: 'EV',
      name: 'Zone EV',
      centerZ: 22.15,
      openDirZ: -1, // Mở mặt ra Aisle 1 phía Bắc
      colOffset: 0,
      slantSign: 1
    }
  }
];

export const DIAGONAL_LOT_CONFIG = {
  id: 'lot-diagonal',
  name: 'Bãi xe ngoài trời D',
  title: 'SPACEIN DIAGONAL PLAZA',
  subtitle: '144-SLOT ANGLED HERRINGBONE DIGITAL TWIN',
  hideExplode: true,
  hotspotLabel: 'Điểm Trọng Yếu ①-⑦ (Bật)',

  dimensions: {
    lotWidth: 116,   // X: -58 to +58 (Bố cục ngang Panorama)
    lotDepth: 120,   // Z: -74 to +46 (Mở rộng về phía Bắc chứa Cụm Tòa Nhà Trung Tâm 4 Cửa Cuốn Đỏ)
    slabCenterZ: -14.0,
    stallStepX: 3.30,
    stallWidthPerp: 2.67,
    rowDepthZ: ROW_DEPTH_Z,
    diagonalAngle: DIAGONAL_ANGLE,
    diagonalTan: DIAGONAL_TAN
  },

  // Cổng Vào (Cánh Tây) và Cổng Ra (Cánh Đông) tách biệt hoàn toàn ở 2 góc đại lộ
  gates: {
    westEntrance: {
      x: -45.5,
      z: 35.5,
      title: 'CỔNG VÀO',
      subTitle: 'CHECK-IN LANE'
    },
    eastExit: {
      x: 45.5,
      z: 35.5,
      title: 'CỔNG RA',
      subTitle: 'CHECK-OUT LANE'
    }
  },

  hotspots: [
    {
      id: 1,
      name: 'Khu vực cổng check-in',
      shortName: 'Cổng Check-in',
      subName: 'Check-In Gate',
      description: 'Cổng kiểm soát lối vào thông minh đặt riêng biệt tại góc Tây Nam, tích hợp bốt bảo vệ, camera nhận diện biển số ANPR tự động, barie điện tử và đại lộ dẫn luồng vào bãi.',
      position: { x: -45.5, y: 4.2, z: 34.0 },
      cameraPos: { x: -45.5, y: 12.5, z: 56.0 },
      cameraTarget: { x: -45.5, y: 1.5, z: 26.0 }
    },
    {
      id: 2,
      name: 'Khu vực slot chéo',
      shortName: 'Khu Vực Slot Chéo',
      subName: 'Diagonal Parking Bays',
      description: 'Hệ thống các dãy đỗ xe xương cá nghiêng 36° liên tục (Zone A, B, C, D) gồm 126 ô đỗ với vạch sơn phân làn chéo, gờ chặn bánh xe và đảo cây bo viền đỏ đồng bộ.',
      position: { x: -10.0, y: 3.5, z: -12.0 },
      cameraPos: { x: -32.0, y: 20.0, z: 18.0 },
      cameraTarget: { x: 0.0, y: 1.0, z: -14.0 }
    },
    {
      id: 3,
      name: 'Khu vực xe điện',
      shortName: 'Khu Vực Xe Điện',
      subName: 'EV Fast Charging Zone',
      description: 'Dãy 18 trạm sạc xe điện nhanh DC Fast Charging 150kW (EV01–EV18) dọc vỉa hè Quảng trường mặt tiền phía Nam, trang bị trụ sạc thông minh và biển chỉ dẫn Zone EV chuyên dụng.',
      position: { x: 0.0, y: 3.8, z: 25.5 },
      cameraPos: { x: -6.0, y: 10.5, z: 42.0 },
      cameraTarget: { x: 0.0, y: 1.2, z: 22.5 }
    },
    {
      id: 4,
      name: 'Khu vực garage',
      shortName: 'Khu Vực Garage',
      subName: 'Garage & Workshop',
      description: 'Khu tổ hợp kỹ thuật dịch vụ bãi xe tại góc Đông Bắc: nhà xưởng 4 cửa cuốn đỏ, biển hiệu GARAGE nền trắng chữ đỏ, khối văn phòng phụ trợ 2 tầng và khu đỗ xe có mái che.',
      position: { x: 26.0, y: 6.5, z: -53.0 },
      cameraPos: { x: 18.0, y: 13.0, z: -28.0 },
      cameraTarget: { x: 28.0, y: 3.5, z: -56.0 }
    },
    {
      id: 5,
      name: 'Khu vực nhà vệ sinh',
      shortName: 'Nhà Vệ Sinh',
      subName: 'Public Restroom',
      description: 'Khu tiện ích vệ sinh công cộng gồm 2 tòa riêng biệt cho Nam và Nữ tại góc Tây Bắc, trang bị đầy đủ biển hiệu WC nền trắng chữ đen tiêu chuẩn và lối tiếp cận thông thoáng.',
      position: { x: -44.0, y: 4.5, z: -60.0 },
      cameraPos: { x: -26.0, y: 11.0, z: -56.0 },
      cameraTarget: { x: -48.6, y: 2.2, z: -60.0 }
    },
    {
      id: 6,
      name: 'Khu vực cổng check-out',
      shortName: 'Cổng Check-out',
      subName: 'Check-Out Gate',
      description: 'Cổng kiểm soát lối ra thông minh đặt riêng biệt tại góc Đông Nam, kết nối với đại lộ thoát xe một chiều từ các phân khu đỗ và trạm sạc ra trục đường giao thông chính.',
      position: { x: 45.5, y: 4.2, z: 34.0 },
      cameraPos: { x: 45.5, y: 12.5, z: 56.0 },
      cameraTarget: { x: 45.5, y: 1.5, z: 26.0 }
    },
    {
      id: 7,
      name: 'Khu vực toàn cảnh',
      shortName: 'Toàn Cảnh Bãi Xe',
      subName: 'Aerial Overview',
      description: 'Góc nhìn toàn cảnh bao quát toàn bộ khuôn viên bãi đỗ xe xếp chéo: hệ thống 144 slot đỗ (Zone EV, A, B, C, D), cổng Check-in, cổng Check-out, khu xưởng Garage và cụm tiện ích WC.',
      position: { x: 0.0, y: 14.0, z: -14.0 },
      cameraPos: { x: 0.0, y: 56.0, z: 98.0 },
      cameraTarget: { x: 0.0, y: 1.5, z: -14.0 }
    }
  ],

  floors: [
    {
      id: 'diagonal_lot_ground',
      index: 0,
      name: 'Bãi xe ngoài trời D (144 Chỗ)',
      shortName: 'Diagonal',
      elevation: 0,
      isRooftop: false,
      slotPrefix: 'DG'
    }
  ]
};

/**
 * Khởi tạo chính xác 144 ô đỗ xe hình bình hành (8 dãy × 18 ô/dãy = 144 ô):
 * - Mỗi dãy có 3 phân đoạn × 6 ô = 18 ô, ngăn cách bởi 2 đảo cây hình bình hành.
 * - Các ô trong cùng một dãy đôi có vạch kẻ thẳng hàng tuyệt đối qua trục xương sống (spineZ).
 */
export function generateDiagonalSlots() {
  const slots = [];
  const floor = DIAGONAL_LOT_CONFIG.floors[0];

  // User requirement: "Tôi muốn là các xe đều màu trắng hết, không có các màu khác."
  const vehicleColor = '#f5f5f5';

  const plates = [
    '29A-842.19', '51G-931.25', '30F-712.83', '43A-624.91', '14B-582.40',
    '60C-319.45', '72A-443.12', '92B-891.07', '65A-332.90', '47E-124.68',
    '50H-112.34', '30E-998.42', '43C-556.71', '15A-348.90', '61B-771.22'
  ];

  let slotIndexGlobal = 1;

  const pushRowSlots = (rowDef, block) => {
    const { centerZ, openDirZ, code, name } = rowDef;
    const { spineZ } = block;
    const slantSign = rowDef.slantSign !== undefined ? rowDef.slantSign : block.slantSign;
    const dzFromSpine = centerZ - spineZ; // -2.4m (hàng Bắc) hoặc +2.4m (hàng Nam)

    // Tính góc xoay rotationY sao cho:
    // 1. Cửa ô đỗ (local +Z) hướng về phía làn đường (openDirZ = -1 là Bắc, +1 là Nam)
    // 2. Độ dốc vạch kẻ tan(rotationY) = slantSign * tan(DIAGONAL_ANGLE)
    let rotY;
    if (openDirZ < 0) {
      // Cửa ô đỗ hướng Bắc (-Z): cos(rotY) < 0
      rotY = slantSign > 0 ? -(Math.PI - DIAGONAL_ANGLE) : (Math.PI - DIAGONAL_ANGLE);
    } else {
      // Cửa ô đỗ hướng Nam (+Z): cos(rotY) > 0
      rotY = slantSign > 0 ? DIAGONAL_ANGLE : -DIAGONAL_ANGLE;
    }

    ROW_SPINE_SLOT_X.forEach((spineX, idx) => {
      const colNum = (rowDef.colOffset || 0) + idx + 1;
      const centerX = Number((spineX + dzFromSpine * slantSign * DIAGONAL_TAN).toFixed(3));

      // Dãy mặt tiền sát vỉa hè (Zone EV): Toàn bộ 18 ô đều là trạm sạc nhanh EV01..EV18
      let actualZoneCode = code;
      let actualZoneName = name;
      let slotId;
      let isEV = false;

      if (code === 'EV' || code === 'EV_H') {
        actualZoneCode = 'EV';
        actualZoneName = 'Zone EV';
        slotId = `EV${String(colNum).padStart(2, '0')}`;
        isEV = true;
      } else {
        slotId = `${code}${String(colNum).padStart(2, '0')}`;
      }

      const status = 'available';
      const vehicle = null;

      slots.push({
        id: slotId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: 0,
        floorName: floor.name,
        zoneCode: actualZoneCode,
        zoneName: actualZoneName,
        rowCode: actualZoneCode,
        rowName: actualZoneName,
        col: colNum,
        spineX,
        spineZ,
        slantSign,
        openDirZ,
        position: { x: centerX, y: 0.02, z: centerZ },
        worldY: 0.02,
        rotationY: rotY,
        width: 2.55,
        length: 4.95,
        status,
        isHandicap: actualZoneCode === 'H' && colNum <= 14,
        isVIP: actualZoneCode === 'A' && colNum <= 3,
        isEV,
        vehicle,
        reservedBy: status === 'reserved' ? `User_ID#${9200 + hash}` : null,
        reservedUntil: status === 'reserved' ? `19:${String((hash * 3) % 60).padStart(2, '0')}` : null,
        hourlyRate: isEV ? '$3.00/hr' : '$2.00/hr'
      });
    });
  };

  DIAGONAL_BLOCKS.forEach((block) => {
    if (block.northRow) pushRowSlots(block.northRow, block);
    if (block.southRow) pushRowSlots(block.southRow, block);
  });

  return slots;
}
