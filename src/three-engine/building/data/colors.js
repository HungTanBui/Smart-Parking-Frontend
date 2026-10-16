/**
 * ==============================================================================
 * CONFIG - TRUNG TÂM CẤU HÌNH MÀU SẮC, ÁNH SÁNG & ĐỘ PHƠI SÁNG (THREE.JS)
 * ==============================================================================
 * 
 * 💡 HƯỚNG DẪN CÁCH TÙY CHỈNH MÃ MÀU:
 * ------------------------------------------------------------------------------
 * Trong file này, màu được viết dưới dạng mã Hex thập lục phân: 0xRRGGBB
 * - Cách đổi: Nếu bạn có mã màu web thông thường dạng "#a0563b",
 *   chỉ cần thay dấu "#" bằng "0x" -> thành: 0xa0563b
 * - Ví dụ:
 *     Trắng tinh:      #ffffff  ->  0xffffff
 *     Đen than:        #1a1a1a  ->  0x1a1a1a
 *     Xám bê tông:     #8e9297  ->  0x8e9297
 *     Vàng sơn kẻ ô:   #ffd700  ->  0xffd700
 *     Nâu gạch nung:   #a0563b  ->  0xa0563b
 *     Cam tươi:        #ff7b25  ->  0xff7b25
 *     Xanh dương đậm:  #1e3d59  ->  0x1e3d59
 * ==============================================================================
 */

export const CONFIG = {
  // ☀️ ĐỘ PHƠI SÁNG TOÀN CẢNH (Scene Exposure)
  // 1.0 chuẩn điện ảnh, giữ nguyên độ tương phản sáng/tối không bị cháy sáng
  EXPOSURE: 1.0,

  COLORS: {
    // ══════════════════════════════════════════════════════════════
    // I. TƯỜNG & KẾT CẤU BÊ TÔNG KIẾN TRÚC (WALLS & CONCRETE STRUCTURE)
    // ══════════════════════════════════════════════════════════════

    // 🧱 1. MẢNG TƯỜNG ỐP LỚN PHÍA TRÊN & THÁP THANG MÁY
    // Vị trí: Các mảng tường lớn nổi bật ở các tầng trên, tháp thang máy bên hông
    // Màu gốc: Nâu gạch nung kiến trúc (Terracotta / Brick Brown)
    wallCladdingUpper: 0xf4f4f6,     // #f4f4f6 Tường ốp phía trên & vách tháp thang máy
    westWallCladding: 0xf4f4f6,      // #f4f4f6 Mảng tường phía Tây đồng bộ kết cấu gạch sáng màu

    // 🏛️ 2. CHÂN ĐẾ TÒA NHÀ TẦNG TRỆT
    // Vị trí: Phần bệ đỡ tường tầng trệt tiếp giáp mặt đất
    // Màu gốc: Xám slate đậm chắc chắn, tạo cảm giác đế vững chắc tương phản với tường trên
    wallBaseLower: 0x777B82,         // #777B82 Chân đế tầng trệt xám đậm
    concreteStructureDark: 0x777B82, // #777B82 Kết cấu bê tông tối màu tầng trệt (đồng bộ wallBaseLower)

    // 🏢 3. TƯỜNG KẾT CẤU PHÍA SAU & VÁCH BUỒNG THANG BỘ
    // Vị trí: Khối tường sau lưng tòa nhà, lõi cầu thang bộ
    // Màu gốc: Xám trầm hiện đại
    wallStructureRear: 0xf0f2f5,     // #f0f2f5 Tường lưng công trình & buồng thang bộ
    concreteStructure: 0xf0f2f5,     // #f0f2f5 Khung vách bê tông chịu lực chính

    // 🏛️ 4. CỘT BÊ TÔNG CHỊU LỰC BÊN TRONG CÁC TẦNG
    // Vị trí: Hàng cột đỡ sàn bên trong khu vực đỗ xe
    // Màu gốc: Xám than tối đồng bộ vân cột có vạch cảnh báo an toàn
    concreteColumns: 0x777B82,       // #777b82 Cột bê tông màu xám than tối
    columnBase: 0x777B82,            // #777b82 Bệ chân đế cột mở rộng sát sàn

    // 🌀 5. THÀNH TƯỜNG LAN CAN ĐƯỜNG DỐC (RAMP)
    // Vị trí: Thành tường bảo vệ bo theo đường xe chạy dốc lên xuống ở mặt trước
    // Màu gốc: Xám trung tính hài hòa
    rampWall: 0xf4f4f6,              // #494d54 Tường bảo vệ đường dốc ramp

    // 🏢 6. MẢNG TƯỜNG CHE TRANG TRÍ MẶT TRƯỚC
    // Vị trí: Tường che góc Đông Nam mặt tiền
    frontFacadeWall: 0xf4f4f6,       // #f4f4f6 Tường che mặt trước đồng bộ với tường ốp gạch

    // 📐 7. MŨ NẮP DẦM / CHỈ VIỀN TRÊN ĐỈNH TƯỜNG MÁI
    // Vị trí: Viền bo đá/bê tông trên cùng của đỉnh tòa nhà (đón ánh sáng mặt trời)
    // Màu gốc: Trắng ngà/đá sáng đón sáng viền nổi khối
    wallParapetCap: 0xd8d4cc,        // #d8d4cc Mũ đá ốp viền nóc tòa nhà

    // 🏗️ 8. KHỐI KỸ THUẬT TRÊN TẦNG THƯỢNG (ROOFTOP)
    // Vị trí: Các hộp phòng máy, buồng kỹ thuật trên sân thượng
    rooftopElevatorBox: 0x777B82,    // #777B82 Tum thang máy (đồng bộ màu nâu gạch của tháp)
    rooftopMachineBox: 0x777B82,     // #777B82 Phòng máy kỹ thuật xám trung tính


    // ══════════════════════════════════════════════════════════════
    // II. MẶT SÀN, ĐƯỜNG DỐC & SÂN BÃI (FLOORS, RAMPS & PAVEMENT)
    // ══════════════════════════════════════════════════════════════

    // 🅿️ 9. BỀ MẶT SÀN ĐỖ XE CÁC TẦNG
    // Vị trí: Mặt nền bê tông nơi xe cộ đậu và di chuyển trong nhà xe
    floorDeck: 0xC0B9BC,             // #b9b9b9ff Mặt sàn bê tông các tầng

    // 🚗 10. MẶT ĐƯỜNG DỐC LÊN XUỐNG (RAMP ROAD)
    // Vị trí: Mặt đường cong/dốc dẫn xe chạy giữa các tầng
    rampRoad: 0xC0B9BC,              // #888b8e Bề mặt đường dốc ramp

    // 🌳 11. MẶT SÂN BÊN NGOÀI / ĐƯỜNG NỘI BỘ
    // Vị trí: Sân bê tông tầng trệt bao quanh tòa nhà, vỉa hè
    groundApron: 0xb4b8ba,           // #b4b8ba Mặt sân bê tông ngoại cảnh

    // ➖ 12. VẠCH SƠN KẺ Ô ĐỖ XE & CHỈ DẪN
    // Vị trí: Các line trắng/vàng phân chia ô đỗ xe và vạch tim đường dốc
    stallMarking: 0xffffff,          // #ffffff Vạch sơn ô đỗ xe (màu trắng tinh, có thể đổi thành 0xffd700 nếu thích màu vàng)
    rampMarking: 0xffffff,           // #ffffff Vạch mũi tên và kẻ sơn trên đường dốc


    // ══════════════════════════════════════════════════════════════
    // III. LAN CAN, CỘT ĐÈN & KHÔNG GIAN NỀN (RAILS, LIGHTPOSTS & BG)
    // ══════════════════════════════════════════════════════════════

    // 🛡️ 13. HỆ THỐNG LAN CAN BẢO VỆ MẶT TIỀN (GUARDRAILS)
    // Vị trí: Khung lan can đón gió quanh các tầng đỗ xe
    guardrailPlank: 0xD6EFF7,        // #767d85 Các thanh nan ngang kim loại
    guardrailPost: 0xBDD3DA,         // #2e3237 Trụ đứng đỡ lan can (xám than tối)
    guardrailFascia: 0x42454b,       // #42454b Ốp viền mép sàn ngoài tầng (dầm biên)

    // 💡 14. CỘT ĐÈN CHIẾU SÁNG NGOẠI CẢNH & TẦNG MÁI
    // Vị trí: Cột đèn đứng trên sân thượng và mặt đất
    lampPost: 0xd4d8dd,              // #d4d8dd Cột thép mạ kẽm / nhôm màu bạc kim loại sáng
    background: 0x38393e             // #38393e Nền xám studio trung tính giúp làm nổi bật công trình
  },

  LIGHTS: {
    // ══════════════════════════════════════════════════════════════
    // IV. HỆ THỐNG ÁNH SÁNG & ĐỔ BÓNG (LIGHTING SYSTEM)
    // ══════════════════════════════════════════════════════════════

    // 🌤️ 1. Ánh sáng môi trường tổng thể (Ambient Light)
    // Dịu nhẹ để giữ độ tương phản cao cho vùng bóng đổ
    ambientColor: 0xfff5e8,          // Ánh sáng ngả vàng kem ấm nhẹ
    ambientIntensity: 0.16,          // Cường độ vừa đủ để bóng không bị bệt đen

    // 🌐 2. Ánh sáng vòm trời & phản xạ đất (Hemisphere Light)
    // Tạo chuyển màu tự nhiên từ bầu trời xuống mặt đất
    hemiSky: 0xe2ecf8,               // Bầu trời ánh xanh trắng mát
    hemiGround: 0x5a5248,            // Mặt đất phản xạ tông be tối
    hemiIntensity: 0.32,             // Cường độ phản quang dịu nhẹ

    // ☀️ 3. Nguồn sáng rọi chính (Directional Light - Sun Beam)
    // Luồng sáng rọi mạnh mẽ tạo bóng đổ kiến trúc dứt khoát, rõ nét
    dirColor: 0xfffaec,              // Nắng rọi tự nhiên sắc sảo
    dirIntensity: 3.2,               // Luồng sáng rọi chính
    dirPos: [-68, 64, 52],           // Góc chiếu kiến trúc 48° [X, Y, Z]
    shadowMapSize: 4096,             // Độ phân giải bóng đổ 4K cực mịn
    shadowCameraBounds: 76,          // Frustum bám sát công trình để bóng đạt độ phân giải tối đa
    shadowBias: -0.00015,            // Khử sọc bóng không làm hở chân (no peter-panning)
    shadowNormalBias: 0.022,
    shadowRadius: 1.15,              // Viền bóng sắc sảo, dứt khoát và rõ nét

    // 🌖 4. Đèn bù sáng ngược hướng (Fill Light)
    fillColor: 0xdbe6f5,             // Ánh sáng xanh nhạt mát mẻ
    fillIntensity: 0.10,             // Cường độ bù sáng tối thiểu
    fillPos: [50, 35, 60],

    // 💡 5. Đèn trần gầm các tầng (Underfloor Point Lights)
    underfloorColor: 0xfffbf5,       // Ánh sáng vàng dịu nhẹ
    underfloorIntensity: 0.35,       // Chiếu sáng gầm sàn các tầng vừa phải
    underfloorDistance: 16           // Bán kính tỏa sáng tập trung trong lòng sàn
  }
};

export const COLORS = CONFIG.COLORS;
export const LIGHTS = CONFIG.LIGHTS;
