/**
 * outdoorLotConfig.js - 200-Slot Outdoor Solar Parking Facility (Digital Twin)
 * Accurately modeled after the user's flycam aerial photograph:
 * - 8 Gable teal solar canopies arranged in a 4x2 grid (160 covered bays)
 * - 2 Uncovered perimeter rows on West and East borders (40 open bays)
 * - Grand central two-way boulevard (10m) with yellow divider lines
 * - Cross-aisle connecting East and West wings with pedestrian zebra crosswalks
 * - South gate plaza with dual teal-roof guard booths and automatic barrier gates
 * - Total: 200 parking stalls
 */

export const OUTDOOR_LOT_CONFIG = {
  id: 'parking-facility-outdoor-aerial-200',
  name: 'Bãi xe ngoài trời B',
  title: 'BÃI XE NGOÀI TRỜI B',
  subtitle: 'BÃI XE NGOÀI TRỜI B - 232 Ô ĐỖ (MÁI CHE SOLAR)',
  hideExplode: true,
  hotspotLabel: 'Điểm Trọng Yếu ①-⑤ (Bật)',

  dimensions: {
    lotWidth: 100,   // X: -50 to +50
    lotDepth: 120,   // Z: -56 to +64
    stallWidth: 2.7,
    stallLength: 5.2,
    boulevardWidth: 7.2,
    crossAisleWidth: 8.0,
    canopyLength: 28.0,
    canopyWidth: 12.0
  },

  // 8 Canopy Modules - Khớp 100% sơ đồ vẽ tay của người dùng:
  // Dãy Nam: A, B, C, D
  // Dãy Bắc: G, H, I, J (xếp theo chiều từ Đông sang Tây)
  canopies: [
    // South Block (Z = 22.5) - Gần cổng vào: Zone A, Zone B, Zone C, Zone D
    { id: 'C5', code: 'A', name: 'Zone A (Mái Che Tây Nam Ngoài)', x: -28.8, z: 22.5, slotsCount: 20 },
    { id: 'C6', code: 'B', name: 'Zone B (Mái Che Tây Nam Trong)', x: -9.6,  z: 22.5, slotsCount: 20 },
    { id: 'C7', code: 'C', name: 'Zone C (Mái Che Đông Nam Trong)', x: 9.6,   z: 22.5, slotsCount: 20 },
    { id: 'C8', code: 'D', name: 'Zone D (Mái Che Đông Nam Ngoài)', x: 28.8,  z: 22.5, slotsCount: 20 },

    // North Block (Z = -22.5) - Phía trong: Zone G, Zone H, Zone I, Zone J (xếp từ Đông sang Tây)
    { id: 'C4', code: 'G', name: 'Zone G (Mái Che Đông Bắc Ngoài)', x: 28.8,  z: -22.5, slotsCount: 20 },
    { id: 'C3', code: 'H', name: 'Zone H (Mái Che Đông Bắc Trong)', x: 9.6,   z: -22.5, slotsCount: 20 },
    { id: 'C2', code: 'I', name: 'Zone I (Mái Che Tây Bắc Trong)', x: -9.6,  z: -22.5, slotsCount: 20 },
    { id: 'C1', code: 'J', name: 'Zone J (Mái Che Tây Bắc Ngoài)', x: -28.8, z: -22.5, slotsCount: 20 },
  ],

  // Uncovered Perimeter Bays
  // Viền Đông: Nam là Zone E, Bắc là Zone F
  // Viền Tây: Bắc là Zone K, Nam là Khu sạc điện (EV)
  uncoveredRows: [
    {
      id: 'EDGE_W',
      code: 'W',
      name: 'Dãy Viền Tây',
      x: -44.5,
      slotsCount: 20,
      northZoneCode: 'K',
      northZoneName: 'Zone K (Dãy Viền Tây Bắc)',
      southZoneCode: 'EV',
      southZoneName: 'Khu Vực Xe Điện (EV Charging)'
    },
    {
      id: 'EDGE_E',
      code: 'E',
      name: 'Dãy Viền Đông',
      x: 44.5,
      slotsCount: 20,
      northZoneCode: 'F',
      northZoneName: 'Zone F (Dãy Viền Đông Bắc)',
      southZoneCode: 'E',
      southZoneName: 'Zone E (Dãy Viền Đông Nam)'
    }
  ],

  northRow: {
    id: 'EDGE_N',
    code: 'L',
    name: 'Zone L (Dãy Viền Bắc Trải Dài)',
    z: -48.4,
    slotsCount: 32
  },

  gates: {
    inboundBooth: { x: -7.2, z: 52.0, title: 'XIN CHÀO', subTitle: 'WELCOME' },
    outboundBooth: { x: 7.2, z: 52.0, title: 'CẢM ƠN', subTitle: 'THANK YOU' },
    centerIsland: { x: 0.0, z: 52.5, lengthZ: 12.0, widthX: 1.8 }
  },

  hotspots: [
    {
      id: 1,
      name: 'Khu vực cổng check-in, check-out',
      shortName: 'Cổng Check-in / Check-out',
      subName: 'Gate Plaza',
      description: 'Cụm cổng kiểm soát thông minh: làn vào Check-in và làn ra Check-out tích hợp bốt bảo vệ, camera nhận diện biển số ANPR tự động, barie điện tử và bảng LED hướng dẫn.',
      position: { x: 0.0, y: 4.5, z: 49.5 },
      cameraPos: { x: 0.0, y: 12.0, z: 74.0 },
      cameraTarget: { x: 0.0, y: 1.8, z: 49.0 }
    },
    {
      id: 2,
      name: 'Khu vực dưới mái tôn',
      shortName: 'Dưới Mái Tôn',
      subName: 'Under Solar Canopy',
      description: 'Không gian bên dưới hệ mái tôn canopy: các Zone từ A, B, C, D (dãy Nam) đến G, H, I, J (dãy Bắc) với biển báo 2 mặt rõ nét, dải đèn LED chiếu sáng và xe đỗ có trật tự.',
      position: { x: -9.6, y: 3.2, z: 22.0 },
      cameraPos: { x: -3.8, y: 2.2, z: 30.0 },
      cameraTarget: { x: -9.6, y: 2.0, z: 18.0 }
    },
    {
      id: 3,
      name: 'Khu vực nhà vệ sinh',
      shortName: 'Nhà Vệ Sinh',
      subName: 'Public Restroom',
      description: 'Khu tiện ích vệ sinh công cộng đạt chuẩn kiến trúc: ốp tường gạch đồng bộ, mái bê tông phẳng bo viền đá, bồn rửa tay ngoài trời, vườn hoa tiểu cảnh và lối tiếp cận xe lăn.',
      position: { x: -44.5, y: 4.8, z: 0.0 },
      cameraPos: { x: -31.0, y: 5.5, z: 7.0 },
      cameraTarget: { x: -44.5, y: 2.2, z: 0.0 }
    },
    {
      id: 4,
      name: 'Khu vực xe điện',
      shortName: 'Khu Vực Xe Điện',
      subName: 'EV Fast Charging Zone',
      description: 'Dãy 10 trạm sạc xe điện DC Fast Charging 150kW: trang bị trụ sạc thông minh với màn hình kỹ thuật số, dải LED hiển thị trạng thái và bảng chỉ dẫn EV Zone Totem.',
      position: { x: -44.5, y: 3.8, z: 24.0 },
      cameraPos: { x: -31.5, y: 7.2, z: 34.0 },
      cameraTarget: { x: -44.5, y: 1.6, z: 22.5 }
    },
    {
      id: 5,
      name: 'Khu vực toàn cảnh',
      shortName: 'Toàn Cảnh Bãi Xe',
      subName: 'Aerial Overview',
      description: 'Góc nhìn toàn cảnh bao quát toàn bộ khuôn viên bãi đỗ xe: hệ thống mái che solar năng lượng mặt trời, đại lộ trung tâm, khu cổng kiểm soát, trạm sạc EV và khu phụ trợ.',
      position: { x: 0.0, y: 15.0, z: 5.0 },
      cameraPos: { x: 0.0, y: 36.0, z: 116.0 },
      cameraTarget: { x: 0.0, y: 2.0, z: 11.0 }
    }
  ],

  floors: [
    {
      id: 'outdoor_lot_ground',
      index: 0,
      name: 'Bãi Xe Năng Lượng Mặt Trời (Mặt Đất)',
      shortName: 'Ground',
      elevation: 0,
      isRooftop: false,
      slotPrefix: 'SP'
    }
  ]
};

/**
 * Generates exactly 200 parking slots matching the reference photo layout:
 * - 8 Canopy Modules × 20 slots = 160 slots
 * - 2 Uncovered Perimeter Rows × 20 slots = 40 slots
 * Total = 200 slots
 */
export function generateOutdoorSlots() {
  const slots = [];
  const floor = OUTDOOR_LOT_CONFIG.floors[0];

  const vehicleModels = ['sedan', 'suv', 'hatchback', 'pickup'];

  const carColors = [
    // User requirement: "xe đều là màu trắng hết" (Pure & pearl automotive white)
    '#ffffff', '#fafafa', '#f8fafc', '#f1f5f9', '#ffffff'
  ];

  const plates = [
    '29A-842.19', '51G-931.25', '30F-712.83', '43A-624.91', '14B-582.40',
    '60C-319.45', '72A-443.12', '92B-891.07', '65A-332.90', '47E-124.68',
    '50H-112.34', '30E-998.42', '43C-556.71', '15A-348.90', '61B-771.22'
  ];

  let slotIndexGlobal = 1;
  const slotW = OUTDOOR_LOT_CONFIG.dimensions.stallWidth; // 2.7m

  // 1. GENERATE CANOPY MODULE SLOTS (8 modules x 20 slots = 160 slots)
  // Each module has 10 stalls along Z on the West side and 10 stalls along Z on the East side
  OUTDOOR_LOT_CONFIG.canopies.forEach((c) => {
    const numZ = 10;
    const startZ = c.z - ((numZ - 1) * slotW) / 2;

    for (let i = 0; i < numZ; i++) {
      const z = startZ + i * slotW;
      const colW = i + 1;

      // West Row of this canopy (car parked facing East into center spine)
      // X = c.x - 2.8m, rotY = -Math.PI / 2
      const slotWId = `${c.code}${String(colW).padStart(2, '0')}`;
      const hashW = (slotIndexGlobal * 37 + i * 19 + 13) % 100;
      let statusW = 'available';
      let vehicleW = null;

      if (hashW < 60) {
        statusW = 'occupied';
        vehicleW = {
          type: vehicleModels[(hashW + i) % vehicleModels.length],
          color: carColors[(hashW + slotIndexGlobal) % carColors.length],
          plate: plates[(hashW + i) % plates.length],
          parkedAt: `Today, ${String(7 + (hashW % 11)).padStart(2, '0')}:${String((hashW * 7) % 60).padStart(2, '0')}`
        };
      } else if (hashW < 78) {
        statusW = 'reserved';
      }

      slots.push({
        id: slotWId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: 0,
        floorName: floor.name,
        zoneCode: c.code,
        zoneName: c.name,
        rowCode: 'W',
        rowName: c.name,
        col: colW,
        position: { x: c.x - 2.8, y: 0.02, z },
        worldY: 0.02,
        rotationY: -Math.PI / 2, // Head into canopy center spine
        width: 2.5,
        length: 5.0,
        status: statusW,
        isHandicap: false,
        isVIP: false,
        isEV: false, // User requirement: "chừ chỗ sạc điện thôi" (chỉ duy nhất khu sạc xe điện viền Tây là có EV)
        vehicle: vehicleW,
        reservedBy: statusW === 'reserved' ? `User_ID#${8100 + hashW}` : null,
        reservedUntil: statusW === 'reserved' ? `18:${String((hashW * 3) % 60).padStart(2, '0')}` : null,
        hourlyRate: '$2.00/hr'
      });

      // East Row of this canopy (car parked facing West into center spine)
      // X = c.x + 2.8m, rotY = Math.PI / 2
      const colE = i + 11;
      const slotEId = `${c.code}${String(colE).padStart(2, '0')}`;
      const hashE = (slotIndexGlobal * 41 + i * 23 + 29) % 100;
      let statusE = 'available';
      let vehicleE = null;

      if (hashE < 58) {
        statusE = 'occupied';
        vehicleE = {
          type: vehicleModels[(hashE + i + 1) % vehicleModels.length],
          color: carColors[(hashE + slotIndexGlobal + 2) % carColors.length],
          plate: plates[(hashE + i + 5) % plates.length],
          parkedAt: `Today, ${String(8 + (hashE % 10)).padStart(2, '0')}:${String((hashE * 5) % 60).padStart(2, '0')}`
        };
      } else if (hashE < 76) {
        statusE = 'reserved';
      }

      slots.push({
        id: slotEId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: 0,
        floorName: floor.name,
        zoneCode: c.code,
        zoneName: c.name,
        rowCode: 'E',
        rowName: c.name,
        col: colE,
        position: { x: c.x + 2.8, y: 0.02, z },
        worldY: 0.02,
        rotationY: Math.PI / 2, // Head into canopy center spine
        width: 2.5,
        length: 5.0,
        status: statusE,
        isHandicap: false,
        isVIP: false,
        isEV: false,
        vehicle: vehicleE,
        reservedBy: statusE === 'reserved' ? `User_ID#${8300 + hashE}` : null,
        reservedUntil: statusE === 'reserved' ? `17:${String((hashE * 4) % 60).padStart(2, '0')}` : null,
        hourlyRate: '$2.00/hr'
      });
    }
  });

  // 2. GENERATE UNCOVERED PERIMETER ROW SLOTS (2 rows x 20 slots = 40 slots)
  // Matching user's exact hand-drawn diagram:
  // - East border: South cluster is Zone E (E-01..E-10), North cluster is Zone F (F-01..F-10)
  // - West border: North cluster is Zone K (K-01..K-10), South cluster is EV Zone (EV-01..EV-10)
  OUTDOOR_LOT_CONFIG.uncoveredRows.forEach((row) => {
    const isWest = row.code === 'W';
    const rotY = isWest ? Math.PI / 2 : -Math.PI / 2; // Facing into lot aisle
    const numZ = 10;

    // North cluster (Z center = -22.5): Zone K (West) or Zone F (East)
    const northZoneCode = row.northZoneCode;
    const northZoneName = row.northZoneName;
    const startZNorth = -22.5 - ((numZ - 1) * slotW) / 2;
    for (let i = 0; i < numZ; i++) {
      const z = startZNorth + i * slotW;
      const col = i + 1;
      const sId = `${northZoneCode}${String(col).padStart(2, '0')}`;
      const hash = (slotIndexGlobal * 47 + i * 31) % 100;
      let status = hash < 55 ? 'occupied' : (hash < 72 ? 'reserved' : 'available');
      let vehicle = null;
      if (status === 'occupied') {
        vehicle = {
          type: vehicleModels[i % vehicleModels.length],
          color: carColors[(hash + i) % carColors.length],
          plate: plates[(hash + i) % plates.length],
          parkedAt: `Today, 09:${String((i * 6) % 60).padStart(2, '0')}`
        };
      }

      slots.push({
        id: sId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: 0,
        floorName: floor.name,
        zoneCode: northZoneCode,
        zoneName: northZoneName,
        rowCode: 'N',
        rowName: northZoneName,
        col,
        position: { x: row.x, y: 0.02, z },
        worldY: 0.02,
        rotationY: rotY,
        width: 2.5,
        length: 5.0,
        status,
        isHandicap: isWest && col <= 2,
        isVIP: false,
        isEV: false,
        vehicle,
        reservedBy: status === 'reserved' ? `User_ID#${8500 + hash}` : null,
        reservedUntil: status === 'reserved' ? '18:00' : null,
        hourlyRate: '$1.50/hr'
      });
    }

    // South cluster (Z center = 22.5): Zone EV (West) or Zone E (East)
    const southZoneCode = row.southZoneCode;
    const southZoneName = row.southZoneName;
    const startZSouth = 22.5 - ((numZ - 1) * slotW) / 2;
    for (let i = 0; i < numZ; i++) {
      const z = startZSouth + i * slotW;
      const col = i + 1;
      const sId = `${southZoneCode}${String(col).padStart(2, '0')}`;
      const hash = (slotIndexGlobal * 53 + i * 37) % 100;
      let status = hash < 62 ? 'occupied' : (hash < 80 ? 'reserved' : 'available');
      let vehicle = null;
      if (status === 'occupied') {
        vehicle = {
          type: vehicleModels[(i + 2) % vehicleModels.length],
          color: carColors[(hash + i * 2) % carColors.length],
          plate: plates[(hash + i + 2) % plates.length],
          parkedAt: `Today, 08:${String((i * 5) % 60).padStart(2, '0')}`
        };
      }

      slots.push({
        id: sId,
        index: slotIndexGlobal++,
        floorId: floor.id,
        floorIndex: 0,
        floorName: floor.name,
        zoneCode: southZoneCode,
        zoneName: southZoneName,
        rowCode: 'S',
        rowName: isWest ? 'Khu Vực Xe Điện (EV Charging)' : southZoneName,
        col,
        position: { x: row.x, y: 0.02, z },
        worldY: 0.02,
        rotationY: rotY,
        width: 2.5,
        length: 5.0,
        status,
        isHandicap: false,
        isVIP: !isWest && col <= 2,
        isEV: isWest, // Khu vực sạc xe điện viền Tây Nam
        vehicle,
        reservedBy: status === 'reserved' ? `User_ID#${8700 + hash}` : null,
        reservedUntil: status === 'reserved' ? '19:30' : null,
        hourlyRate: isWest ? '$3.00/hr (EV Fast)' : '$1.50/hr'
      });
    }
  });

  // 3. GENERATE NORTH CONTINUOUS UNCOVERED ROW SLOTS (32 stalls along Z = -48.4): Zone L
  const numNorth = 32;
  const northSlotW = 2.6;
  const startXNorth = -((numNorth - 1) * northSlotW) / 2;

  for (let i = 0; i < numNorth; i++) {
    const x = startXNorth + i * northSlotW;
    const col = i + 1;
    const sId = `L${String(col).padStart(2, '0')}`;
    const hash = (slotIndexGlobal * 43 + i * 17 + 7) % 100;
    let status = hash < 60 ? 'occupied' : (hash < 78 ? 'reserved' : 'available');
    let vehicle = null;
    if (status === 'occupied') {
      vehicle = {
        type: vehicleModels[i % vehicleModels.length],
        color: carColors[(hash + i) % carColors.length],
        plate: plates[(hash + i * 2) % plates.length],
        parkedAt: `Today, 08:${String((i * 4) % 60).padStart(2, '0')}`
      };
    }

    slots.push({
      id: sId,
      index: slotIndexGlobal++,
      floorId: floor.id,
      floorIndex: 0,
      floorName: floor.name,
      zoneCode: 'L',
      zoneName: 'Zone L (Dãy Viền Bắc Trải Dài)',
      rowCode: 'N',
      rowName: 'Zone L - Dãy Bắc',
      col,
      position: { x, y: 0.02, z: -48.4 },
      worldY: 0.02,
      rotationY: 0,
      width: 2.5,
      length: 5.0,
      status,
      isHandicap: col <= 2 || col >= numNorth - 1,
      isVIP: col >= 15 && col <= 18,
      isEV: false,
      vehicle,
      reservedBy: status === 'reserved' ? `User_ID#${8900 + hash}` : null,
      reservedUntil: status === 'reserved' ? '18:30' : null,
      hourlyRate: '$1.50/hr'
    });
  }

  return slots;
}
