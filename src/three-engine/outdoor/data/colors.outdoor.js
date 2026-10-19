/**
 * colors.outdoor.js - BẢNG MÀU ĐỘC QUYỀN: BÃI ĐỖ XE NGOÀI TRỜI (SOLAR CAMPUS)
 * Tách biệt hoàn toàn theo kiến trúc Micro-facilities (không ảnh hưởng tới các bãi xe khác)
 */

export const OUTDOOR_COLORS_CONFIG = {
  EXPOSURE: 1.0,

  COLORS: {
    // 🅿️ 1. Mặt sân bê tông & vạch sơn (Đồng bộ quy chuẩn frontend & AGENTS.md)
    floorDeck: 0xC0B9BC,             // #b9b9b9ff Mặt sàn bê tông các tầng / bãi xe
    rampRoad: 0xC0B9BC,              // #888b8e Bề mặt đường dốc ramp / luồng xe
    groundApron: 0xb4b8ba,           // #b4b8ba Mặt sân bê tông ngoại cảnh
    outdoorAsphalt: 0xC0B9BC,        // Sàn bê tông kiến trúc tự nhiên (đồng bộ frontend)
    outdoorAsphaltLane: 0xC0B9BC,    // Sàn bê tông khu vực cổng vào/ra (đồng bộ frontend)
    outdoorGrass: 0x5a9a34,          // Thảm cỏ xanh tươi tự nhiên
    outdoorSurroundGround: 0x617f4b, // Nền cỏ bao quanh khuôn viên bãi xe
    outdoorCurb: 0x8a9099,           // Bó vỉa bê tông xám đá tự nhiên
    outdoorSidewalkPaver: 0x94a3b8,  // Gạch lát vỉa hè người đi bộ hai bên cổng
    outdoorTactileYellow: 0xeab308,  // Gạch xúc giác dẫn hướng màu vàng
    outdoorDrainGrate: 0x1e293b,     // Nắp cống song chắn rác gang đúc
    outdoorSpeedBumpYellow: 0xfacc15,// Gờ giảm tốc sọc vàng
    outdoorSpeedBumpBlack: 0x18181b, // Gờ giảm tốc sọc đen

    // ➖ 2. Vạch sơn kẻ ô & tim đường
    outdoorMarkingWhite: 0xf8fafc,   // Vạch sơn trắng kẻ ô & phân làn
    outdoorMarkingYellow: 0xf59e0b,  // Vạch sơn vàng đại lộ trung tâm & vạch tim đường

    // ☀️ 3. Hệ thống mái che Solar Canopy (Gable 2 dốc)
    outdoorCanopyTeal: 0x82a9ab,     // Mái che gable 2 dốc màu xanh ngọc nhạt
    outdoorCanopyTealDark: 0x648a8c, // Mặt gầm mái tôn xanh ngọc
    outdoorCanopyTrim: 0xeef2f6,     // Viền máng xối và nẹp nóc mái màu trắng sáng
    outdoorCanopyFrame: 0x333b45,    // Khung cột và dầm chữ Y thép màu xám than tối
    outdoorSolarPanel: 0x162235,     // Dải tấm pin mặt trời màu xám xanh photovoltaic
    outdoorLedWarm: 0xfff7ed,        // Dải đèn LED tuyến tính dưới mái che

    // 🚪 4. Cụm cổng kiểm soát Check-in & Check-out
    outdoorBoothBody: 0x475569,      // Thân bốt kiểm soát màu xám slate đậm
    outdoorBoothRoof: 0x6d989a,      // Mái bốt kiểm soát màu xanh ngọc đồng bộ mái che
    outdoorBarrierCabinet: 0xeab308, // Tủ điều khiển barie tự động màu vàng công nghiệp
    outdoorPillarDark: 0x334155,     // Cột trụ camera ANPR và đầu đọc thẻ xám đậm
    outdoorConeOrange: 0xea580c,     // Cọc tiêu phân làn màu cam phản quang

    // 🌌 5. Màu nền không gian Three.js (Chuẩn AGENTS.md)
    background: 0x38393e
  },

  LIGHTS: {
    // IV. HỆ THỐNG ÁNH SÁNG & ĐỔ BÓNG (Đồng bộ chuẩn LightingSystem frontend)
    ambientColor: 0xfff5e8,
    ambientIntensity: 0.16,
    hemiSky: 0xeae7e1,
    hemiGround: 0x5a5248,
    hemiIntensity: 0.32,
    dirColor: 0xfffaec,
    dirIntensity: 3.2,
    dirPos: [-68, 64, 52],
    shadowMapSize: 4096,
    shadowCameraBounds: 76,
    shadowBias: -0.00015,
    shadowNormalBias: 0.022,
    shadowRadius: 1.15,
    fillColor: 0xf2efe9,
    fillIntensity: 0.10
  }
};

export const COLORS = OUTDOOR_COLORS_CONFIG.COLORS;
export const LIGHTS = OUTDOOR_COLORS_CONFIG.LIGHTS;
export const CONFIG = OUTDOOR_COLORS_CONFIG;

