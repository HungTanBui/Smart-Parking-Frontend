import * as THREE from 'three';

/**
 * DiagonalSignageBuilder - Hệ thống biển báo phân khu chữ cái (Zone A..H) và biển chỉ dẫn WC
 * đặt trên các Đảo mũi tàu bo vỉa đỏ (Red-Curbed Nose Islands) và Quảng trường mặt tiền.
 */
export class DiagonalSignageBuilder {
  constructor() {
    this.postMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.55
    });
  }

  buildSignageNetwork() {
    const group = new THREE.Group();
    group.name = 'diagonal_signage_network';

    // Tone màu xanh dương đồng nhất cho toàn bộ các biển báo Zone trong bãi
    const UNIFIED_BLUE = '#1d4ed8';

    // Thứ tự các hàng từ Nam (mặt tiền lối vào) lên Bắc (sau xưởng): EV, A, B, C, D
    const zoneSigns = [
      // Hàng 1 - Mặt Tiền Phía Nam (Zone EV · 18 Bays)
      { code: 'EV', sub: 'ZONE EV · 18 BAYS', x: -37.2, z: 22.15, color: UNIFIED_BLUE },
      { code: 'EV', sub: 'ZONE EV · 18 BAYS', x: 37.2,  z: 22.15, color: UNIFIED_BLUE },

      // Hàng 2 (Zone A · 36 Bays)
      { code: 'A', sub: 'ZONE A · 36 BAYS', x: -37.2, z: 8.6,    color: UNIFIED_BLUE },
      { code: 'A', sub: 'ZONE A · 36 BAYS', x: 37.2,  z: 8.6,    color: UNIFIED_BLUE },

      // Hàng 3 (Zone B · 36 Bays)
      { code: 'B', sub: 'ZONE B · 36 BAYS', x: -37.2, z: -8.4,   color: UNIFIED_BLUE },
      { code: 'B', sub: 'ZONE B · 36 BAYS', x: 37.2,  z: -8.4,   color: UNIFIED_BLUE },

      // Hàng 4 (Zone C · 36 Bays)
      { code: 'C', sub: 'ZONE C · 36 BAYS', x: -37.2, z: -25.4,  color: UNIFIED_BLUE },
      { code: 'C', sub: 'ZONE C · 36 BAYS', x: 37.2,  z: -25.4,  color: UNIFIED_BLUE },

      // Hàng 5 - Phía Bắc Viền Xưởng (Zone D · 18 Bays)
      { code: 'D', sub: 'ZONE D · 18 BAYS', x: -37.2, z: -39.95, color: UNIFIED_BLUE },
      { code: 'D', sub: 'ZONE D · 18 BAYS', x: 37.2,  z: -39.95, color: UNIFIED_BLUE },

      // Biển báo 2 Nhà Vệ Sinh tại Góc Trái Phía Bắc (Biển trắng chữ đen theo yêu cầu)
      { code: 'WC', sub: 'RESTROOM ZONE',     x: -43.5, z: -60.0, color: '#ffffff' }
    ];

    zoneSigns.forEach((s) => {
      const sign = this._createZoneSignPost(s.code, s.sub, s.color);
      sign.position.set(s.x, 0.22, s.z);
      group.add(sign);
    });

    return group;
  }

  _createZoneSignPost(letter, subtitle, bgColor) {
    const group = new THREE.Group();

    // Cột trụ dừng ở đáy hộp biển báo (cao 2.04m) để không đâm xuyên qua 2 mặt biển báo
    const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.04, 12);
    const post = new THREE.Mesh(postGeo, this.postMat);
    post.position.set(0, 1.02, 0);
    post.castShadow = true;
    group.add(post);

    // Khung hộp biển báo dày 0.12m bao quanh tâm cột
    const frameDepth = 0.12;
    const frameGeo = new THREE.BoxGeometry(0.94, 1.06, frameDepth);
    const frame = new THREE.Mesh(frameGeo, this.postMat);
    frame.position.set(0, 2.55, 0);
    frame.castShadow = true;
    group.add(frame);

    const tex = this._createZoneSignTexture(letter, subtitle, bgColor);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const faceGeo = new THREE.PlaneGeometry(0.88, 1.00);

    // Mặt trước (+Z, hướng về phía Nam)
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.set(0, 2.55, frameDepth / 2 + 0.004);
    group.add(frontFace);

    // Mặt sau (-Z, hướng về phía Bắc - hiển thị rõ nét cả 2 mặt)
    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.set(0, 2.55, -frameDepth / 2 - 0.004);
    backFace.rotation.y = Math.PI;
    group.add(backFace);

    return group;
  }

  _createZoneSignTexture(letter, subtitle, bgColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 296;
    const ctx = canvas.getContext('2d');

    const isWhiteBg = bgColor === '#ffffff' || bgColor === '#fff' || letter === 'WC';
    const fillBg = isWhiteBg ? '#ffffff' : bgColor;
    const borderCol = isWhiteBg ? '#111827' : '#ffffff';
    const textCol = isWhiteBg ? '#111827' : '#ffffff';
    const subBg = isWhiteBg ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.18)';
    const subTextCol = isWhiteBg ? '#111827' : '#ffffff';

    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, 256, 296);

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 276);

    ctx.fillStyle = textCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = letter.length > 1
      ? '900 105px "Be Vietnam Pro", sans-serif'
      : '900 140px "Be Vietnam Pro", sans-serif';
    ctx.fillText(letter, 128, 124);

    ctx.fillStyle = subBg;
    ctx.fillRect(18, 212, 220, 56);

    ctx.fillStyle = subTextCol;
    ctx.font = '800 22px "Be Vietnam Pro", sans-serif';
    ctx.fillText(subtitle, 128, 240);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
