/**
 * colors.underground.js - Bảng màu độc quyền của bãi đỗ xe ngầm (SPACEIN Tower Basement)
 * Khóa đều có tiền tố UG_ để không ghi đè màu của bãi nhiều tầng / bãi ngoài trời khi gộp vào src/data/colors.js.
 */
export const UNDERGROUND_COLORS_CONFIG = {
  COLORS: {
    UG_background: 0x38393e,

    // Sàn & kết cấu hầm
    UG_floorEpoxy: 0x7d868c,     // sàn epoxy xám xanh
    UG_slabConcrete: 0xb9bdc1,   // mặt cắt sàn bê tông
    UG_wallConcrete: 0xc9ccd0,   // tường vây bê tông
    UG_column: 0xe7e9ec,         // cột sơn trắng
    UG_ceiling: 0x9aa0a6,
    UG_pipeSprinkler: 0xc62828,  // ống chữa cháy sơn đỏ
    UG_duct: 0xaab2ba,           // ống gió tôn mạ kẽm
    UG_fluorescent: 0xf4f9ff,    // đèn tuýp

    // Màu từng khu (sơn trên cột + biển treo)
    UG_zoneA: 0xe53935,
    UG_zoneB: 0x1e88e5,
    UG_zoneC: 0x43a047,
    UG_zoneD: 0xfb8c00,
    UG_zoneE: 0x8e24aa,
    UG_zoneF: 0x00897b,
    UG_zoneG: 0x3949ab,
    UG_zoneH: 0xc0ca33,


    // Mặt đất phía trên
    UG_plaza: 0xd7d3cb,
    UG_grass: 0x5f8f4e,
    UG_road: 0x3c3f44,
    UG_curb: 0xb8b4ac,
    UG_rampRoad: 0x8c9196,
    UG_safetyYellow: 0xfacc15,
    UG_safetyBlack: 0x1f2937,

    // Tòa nhà
    UG_glass: 0x6d93b3,
    UG_glassDark: 0x2f4a63,
    UG_towerFrame: 0xeef1f4,
    UG_towerSpandrel: 0x8e9aa6,

    // Biển báo
    UG_signGreen: 0x16a34a,
    UG_signBlue: 0x1d4ed8,
    UG_signRed: 0xdc2626
  }
};

export const COLORS = UNDERGROUND_COLORS_CONFIG.COLORS;

export const ZONE_COLORS = {
  A: COLORS.UG_zoneA,
  B: COLORS.UG_zoneB,
  C: COLORS.UG_zoneC,
  D: COLORS.UG_zoneD,
  E: COLORS.UG_zoneE,
  F: COLORS.UG_zoneF,
  G: COLORS.UG_zoneG,
  H: COLORS.UG_zoneH
};
