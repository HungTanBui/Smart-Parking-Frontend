/**
 * colors.diagonal.js - BẢNG MÀU ĐỘC QUYỀN: BÃI ĐỖ XE XẾP CHÉO (DIAGONAL HERRINGBONE PLAZA)
 * Tách biệt hoàn toàn theo kiến trúc Micro-facilities (đồng bộ quy chuẩn 3d-spec.md & AGENTS.md)
 */

export const DIAGONAL_COLORS_CONFIG = {
  EXPOSURE: 1.0,

  COLORS: {
    // 1. Mặt sân bê tông & khối đế (Chuẩn 3d-spec.md)
    diagonalFloorDeck: 0xC0B9BC,
    diagonalPodiumWall: 0x3d434d,
    diagonalCurb: 0xd2d6dc,
    diagonalGrass: 0x5a9a34,
    diagonalSidewalkPaver: 0x94a3b8,
    diagonalTactileYellow: 0xeab308,

    // 2. Vạch sơn kẻ ô chéo & mũi tên điều hướng
    diagonalMarkingWhite: 0xffffff,
    diagonalMarkingYellow: 0xf59e0b,

    // 3. Cụm cổng kiểm soát & tiện ích
    diagonalBoothBody: 0x475569,
    diagonalBoothRoof: 0x6d989a,
    diagonalBarrierCabinet: 0xeab308,
    diagonalPillarDark: 0x334155,
    diagonalWallCladding: 0xf4f4f6,

    // 4. Màu nền studio trung tính (Chuẩn AGENTS.md)
    background: 0x38393e
  },

  LIGHTS: {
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

export const COLORS = DIAGONAL_COLORS_CONFIG.COLORS;
export const LIGHTS = DIAGONAL_COLORS_CONFIG.LIGHTS;
export const CONFIG = DIAGONAL_COLORS_CONFIG;
