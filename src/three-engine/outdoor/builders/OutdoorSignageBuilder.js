import * as THREE from 'three';

/**
 * OutdoorSignageBuilder - Facility Wayfinding & Zone Identification Signs
 *
 * User requirements:
 * - Nội dung hiển thị chỉ đơn giản là chữ cái thôi (A, B, C, D, W, E, N), không hiển thị gì khác.
 * - Tất cả các biển báo Zone đều có 2 mặt (Mặt Bắc và Mặt Nam) rõ ràng, không bị khuất sau cột.
 * - Nhóm slots phía Bắc có biển báo (chữ N) ở 2 phía bên Tây và bên Đông.
 * - Các nhóm slots bên các viền có biển báo: Viền Tây (chữ W), Viền Đông (chữ E).
 * - Bỏ tất cả các biển báo sạc điện dư thừa (chỉ có duy nhất 1 khu vực sạc điện ở góc Tây Nam).
 */
export class OutdoorSignageBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Galvanized steel sign pole
    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.8,
      roughness: 0.25
    });

    // 2. Sign backing plate
    this.plateMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.4,
      roughness: 0.4
    });

    // Tạo texture cho các chữ cái Zone đơn giản, to, rõ ràng theo đúng sơ đồ vẽ tay của người dùng:
    // Dãy Nam: A, B, C, D, E (Viền Đông Nam)
    // Dãy Bắc: F (Viền Đông Bắc), G, H, I, J, K (Viền Tây Bắc)
    // Mái che viền Bắc: L
    // Khu sạc điện (Viền Tây Nam): không dùng chữ cái
    this.texA = this._createLetterSignTexture('A');
    this.texB = this._createLetterSignTexture('B');
    this.texC = this._createLetterSignTexture('C');
    this.texD = this._createLetterSignTexture('D');
    this.texE = this._createLetterSignTexture('E');
    this.texF = this._createLetterSignTexture('F');
    this.texG = this._createLetterSignTexture('G');
    this.texH = this._createLetterSignTexture('H');
    this.texI = this._createLetterSignTexture('I');
    this.texJ = this._createLetterSignTexture('J');
    this.texK = this._createLetterSignTexture('K');
    this.texL = this._createLetterSignTexture('L');
    this.wcArrowLeftTex = this._createWCDirectionalTexture('←');

    // Shared geometries for all 26 sign posts
    const poleH = 2.5;
    this.signPoleGeo = new THREE.CylinderGeometry(0.045, 0.05, poleH, 12);
    this.signCollarGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.08, 12);
    const signW = 0.72, signH = 0.72, plateDepth = 0.10;
    this.signPlateGeo = new THREE.BoxGeometry(signW, signH, plateDepth);
    this.signFaceGeo = new THREE.PlaneGeometry(signW - 0.02, signH - 0.02);
  }

  /**
   * Builds the comprehensive outdoor signage network
   * @returns {THREE.Group}
   */
  buildSignageNetwork() {
    const group = new THREE.Group();
    group.name = 'outdoor_signage_network';

    // Toàn bộ các biển báo zone 2 mặt (cả Bắc lẫn Nam) khớp 100% bản vẽ tay người dùng:
    // A -> B -> C -> D -> E -> F -> G -> H -> I -> J -> K -> L
    const signLocations = [
      // ══════════════════════════════════════════════════════════════════════
      // ── CỤM DÃY NAM (TỪ TÂY SANG ĐÔNG): A, B, C, D, E ──
      // ══════════════════════════════════════════════════════════════════════

      // 1. Zone A: Mái che C5 (Tây Nam Ngoài, X = -28.8, Z = 22.5)
      { x: -28.8, z: 38.6,  rotY: 0, tex: this.texA }, // Đầu Nam hướng cổng vào
      { x: -28.8, z: 6.5,   rotY: 0, tex: this.texA }, // Đầu Bắc giáp đại lộ trung tâm

      // 2. Zone B: Mái che C6 (Tây Nam Trong, X = -9.6, Z = 22.5)
      { x: -9.6,  z: 38.6,  rotY: 0, tex: this.texB }, // Đầu Nam hướng cổng vào
      { x: -9.6,  z: 6.5,   rotY: 0, tex: this.texB }, // Đầu Bắc giáp đại lộ trung tâm

      // 3. Zone C: Mái che C7 (Đông Nam Trong, X = 9.6, Z = 22.5)
      { x: 9.6,   z: 38.6,  rotY: 0, tex: this.texC }, // Đầu Nam hướng cổng vào
      { x: 9.6,   z: 6.5,   rotY: 0, tex: this.texC }, // Đầu Bắc giáp đại lộ trung tâm

      // 4. Zone D: Mái che C8 (Đông Nam Ngoài, X = 28.8, Z = 22.5)
      { x: 28.8,  z: 38.6,  rotY: 0, tex: this.texD }, // Đầu Nam hướng cổng vào
      { x: 28.8,  z: 6.5,   rotY: 0, tex: this.texD }, // Đầu Bắc giáp đại lộ trung tâm

      // 5. Zone E: Dãy Viền Đông Phía Nam (X = 44.5, Z = 22.5)
      { x: 44.5,  z: 38.6,  rotY: 0, tex: this.texE }, // Đầu Nam ngoài
      { x: 44.5,  z: 6.5,   rotY: 0, tex: this.texE }, // Đầu Bắc giáp giao lộ

      // ══════════════════════════════════════════════════════════════════════
      // ── CỤM DÃY BẮC (TỪ ĐÔNG SANG TÂY): F, G, H, I, J, K ──
      // ══════════════════════════════════════════════════════════════════════

      // 6. Zone F: Dãy Viền Đông Phía Bắc (X = 44.5, Z = -22.5)
      { x: 44.5,  z: -6.5,  rotY: 0, tex: this.texF }, // Đầu Nam giáp giao lộ
      { x: 44.5,  z: -38.6, rotY: 0, tex: this.texF }, // Đầu Bắc ngoài

      // 7. Zone G: Mái che C4 (Đông Bắc Ngoài, X = 28.8, Z = -22.5)
      { x: 28.8,  z: -6.5,  rotY: 0, tex: this.texG }, // Đầu Nam giáp đại lộ trung tâm
      { x: 28.8,  z: -38.6, rotY: 0, tex: this.texG }, // Đầu Bắc ngoài cùng

      // 8. Zone H: Mái che C3 (Đông Bắc Trong, X = 9.6, Z = -22.5)
      { x: 9.6,   z: -6.5,  rotY: 0, tex: this.texH }, // Đầu Nam giáp đại lộ trung tâm
      { x: 9.6,   z: -38.6, rotY: 0, tex: this.texH }, // Đầu Bắc ngoài cùng

      // 9. Zone I: Mái che C2 (Tây Bắc Trong, X = -9.6, Z = -22.5)
      { x: -9.6,  z: -6.5,  rotY: 0, tex: this.texI }, // Đầu Nam giáp đại lộ trung tâm
      { x: -9.6,  z: -38.6, rotY: 0, tex: this.texI }, // Đầu Bắc ngoài cùng

      // 10. Zone J: Mái che C1 (Tây Bắc Ngoài, X = -28.8, Z = -22.5)
      { x: -28.8, z: -6.5,  rotY: 0, tex: this.texJ }, // Đầu Nam giáp đại lộ trung tâm
      { x: -28.8, z: -38.6, rotY: 0, tex: this.texJ }, // Đầu Bắc ngoài cùng

      // 11. Zone K: Dãy Viền Tây Phía Bắc (X = -44.5, Z = -22.5)
      { x: -44.5, z: -6.5,  rotY: 0, tex: this.texK }, // Đầu Nam giáp giao lộ
      { x: -44.5, z: -38.6, rotY: 0, tex: this.texK }, // Đầu Bắc ngoài

      // ══════════════════════════════════════════════════════════════════════
      // ── DÃY BẮC TRẢI DÀI: ZONE L ──
      // ══════════════════════════════════════════════════════════════════════

      // 12. Zone L: Mái che viền Bắc (Z = -48.4, 2 biển ở 2 phía Tây và Đông)
      { x: -42.0, z: -46.2, rotY: 0, tex: this.texL }, // Phía Tây dãy Bắc
      { x: 42.0,  z: -46.2, rotY: 0, tex: this.texL }, // Phía Đông dãy Bắc

      // ── KHU VỰC XE ĐIỆN (PHÍA TÂY NAM, X = -44.5, Z = 22.5): ĐÃ CÓ TRỤ VÀ TOTEM EV RIÊNG ──
      // ("chừ chỗ sạc điện thôi" - không đặt biển chữ để tránh nhầm lẫn với ô đỗ thường)

      // ── BIỂN CHỈ DẪN TIỆN ÍCH WC (HÔNG 2 NHÀ VỆ SINH) ──
      { x: -40.5, z: -4.5, rotY: Math.PI / 2, tex: this.wcArrowLeftTex },
      { x: 40.5,  z:  4.5, rotY: -Math.PI / 2, tex: this.wcArrowLeftTex }
    ];

    signLocations.forEach((loc) => {
      const signPost = this._createSignPost(loc.tex);
      signPost.position.set(loc.x, 0.02, loc.z);
      signPost.rotation.y = loc.rotY;
      group.add(signPost);
    });

    return group;
  }

  /**
   * Tạo trụ biển báo với 2 mặt (Bắc & Nam) hiển thị chữ cái rõ nét
   * Khung hộp 10cm bao bọc quanh cột thép để mặt trước và sau đều nổi bật, không bị cột cắt ngang
   */
  _createSignPost(tex) {
    const group = new THREE.Group();

    // 1. Cột thép mạ kẽm (chiều cao 2.5m)
    const pole = new THREE.Mesh(this.signPoleGeo, this.poleMat);
    pole.position.y = 2.5 / 2;
    pole.castShadow = true;
    group.add(pole);

    // Chân đế cột
    const collar = new THREE.Mesh(this.signCollarGeo, this.poleMat);
    collar.position.y = 0.04;
    group.add(collar);

    // 2. Khung biển báo hộp vuông (2 MẶT CẢ BẮC LẪN NAM - CHỈ HIỂN THỊ CHỮ CÁI)
    const plateDepth = 0.10;
    const plate = new THREE.Mesh(this.signPlateGeo, this.plateMat);
    plate.position.set(0, 2.05, 0);
    plate.castShadow = false;
    group.add(plate);

    if (tex) {
      const signMat = new THREE.MeshBasicMaterial({ map: tex });

      // Mặt phía Nam (+Z trong không gian chuẩn rotY = 0)
      const southFace = new THREE.Mesh(this.signFaceGeo, signMat);
      southFace.position.set(0, 2.05, plateDepth / 2 + 0.003);
      group.add(southFace);

      // Mặt phía Bắc (-Z trong không gian chuẩn rotY = 0)
      const northFace = new THREE.Mesh(this.signFaceGeo, signMat);
      northFace.rotation.y = Math.PI;
      northFace.position.set(0, 2.05, -plateDepth / 2 - 0.003);
      group.add(northFace);
    }

    return group;
  }

  /**
   * Tạo texture biển báo chỉ hiển thị duy nhất một chữ cái (A, B, C, D, W, E, N)
   * Không hiển thị bất kỳ thông tin nào khác theo yêu cầu người dùng
   */
  _createLetterSignTexture(letter, color = '#1e40af') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Nền xanh dương tiêu chuẩn biển báo đỗ xe
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 236, 24);
    ctx.fill();

    // Viền trắng sắc nét
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 236, 24);
    ctx.stroke();

    // Duy nhất một chữ cái in hoa to, đậm, rõ ràng ở chính giữa (Chữ I dùng JetBrains Mono để có gạch đầu/chân rõ nét)
    ctx.fillStyle = '#ffffff';
    ctx.font = letter === 'I'
      ? 'bold 160px "JetBrains Mono", monospace'
      : 'bold 160px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Biển chỉ dẫn nhà vệ sinh chỉ hiển thị "WC" và mũi tên hướng dẫn
   */
  _createWCDirectionalTexture(arrow = '←') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Nền xanh dương tiêu chuẩn biển báo giao thông
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 236, 24);
    ctx.fill();

    // Viền trắng sắc nét
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 236, 24);
    ctx.stroke();

    // Chữ WC màu trắng lớn, rõ ràng ở giữa phía trên
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 96px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WC', 128, 95);

    // Mũi tên chỉ hướng màu vàng nổi bật phía dưới
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 80px "Be Vietnam Pro", sans-serif';
    ctx.fillText(arrow, 128, 185);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
