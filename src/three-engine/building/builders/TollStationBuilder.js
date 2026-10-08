import * as THREE from 'three';

/**
 * TollStationBuilder - Clean, Minimalist Campus Enclosure & One-Way Access System
 * Exactly matching user requirements:
 * 
 * 1. CHECK-IN ENTRANCE CORRIDOR (Hàng rào chỉ để 1 lối duy nhất đi tới cổng):
 *    - Continuous safety guardrail fences on both sides of the inbound lane (X = -45.5 & X = -36.5)
 *      from outside (Z = 40.5) leading directly into the Check-In booth.
 * 
 * 2. CHECK-IN BOOTH & BARRIER (Bục check-in & Barrier bên tay phải của bục):
 *    - Booth island at X ≈ -44.2, Z ≈ 31.0.
 *    - Boom barrier mounted on the RIGHT side of the booth (X = -43.2, Z = 30.5),
 *      extending to the right across the lane (X = -43.2 to -38.4) with boom arm across the road.
 *    - RFID card reader / ticket dispenser at driver window.
 * 
 * 3. DIRECTIONAL ARROWS BEFORE & AFTER CHECK-IN (Mũi tên chỉ dẫn trước & sau khi check-in):
 *    - Before check-in: Continuous straight arrows & road text "LỐI VÀO CHECK-IN ⬆" leading to barrier.
 *    - After check-in:
 *      * Straight arrow & text "TẦNG G / GROUND ⬆" leading to ground floor aisles.
 *      * Curved turn-right arrow & text "LÊN TẦNG 1-2-3 / UP RAMP ➔" leading directly onto the ascending ramp!
 * 
 * 4. CHECK-OUT & EXACT CURVED ROAD (Mặt Đông - Cung đường cong uốn lượn đúng nét vẽ đỏ):
 *    - Check-out booth & barrier at building exit portal.
 *    - Smooth 90° curved roadway sweeping around South-East corner to front Exit Gate at X ∈ [45, 55].
 *    - 5 directional arrows and road text "LỐI RA ➔" and "EXIT ⬇".
 * 
 * 5. PERIMETER BOUNDARY WALL (Tường bao 1.8m quanh mô hình & 2 cổng thông thoáng).
 */
export class TollStationBuilder {
  constructor(materials) {
    this.materials = materials;

    // Materials - Đổi toàn bộ viền và tường quanh nền sang màu bê tông kết cấu (bỏ navy)
    this.wallBaseMat = this.materials.concreteWallDark || this.materials.concreteWall;
    this.wallBodyMat = this.materials.concreteWall;
    this.wallCopingMat = this.materials.concreteWall;
    this.gatePylonMat = this.materials.concreteWall;
    this.boothBodyMat = this.materials.concreteWall;

    this.boothAccentMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7, // Clean blue accent
      roughness: 0.3,
      metalness: 0.5
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.5,
      roughness: 0.1,
      metalness: 0.1,
      transmission: 0.6,
      ior: 1.5
    });

    this.steelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.35,
      metalness: 0.8
    });

    this.fenceMat = this.materials.weatheredWhiteRail || new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.48,
      metalness: 0.22
    });

    this.barrierOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.4,
      metalness: 0.3
    });

    this.islandCurbMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.7,
      metalness: 0.1
    });

    this.roadAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.92,
      metalness: 0.05
    });

    this.whiteMarkingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    this.yellowMarkingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
  }

  /**
   * Helper: High-contrast booth sign texture
   */
  _createSignTexture(title, subTitle, accentColor, titleColor = '#ffffff') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');

    // Dark sleek container
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    ctx.fillStyle = accentColor;
    ctx.fillRect(6, 6, canvas.width - 12, 10);

    // Title: PARKING BUILDING
    ctx.fillStyle = titleColor;
    ctx.font = 'bold 36px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 60);

    // Badge for subtitle
    const badgeW = 340;
    const badgeH = 65;
    const badgeX = (canvas.width - badgeW) / 2;
    const badgeY = 105;
    ctx.fillStyle = accentColor;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 8);
      ctx.fill();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Arial, Helvetica, sans-serif';
    ctx.fillText(subTitle, 256, badgeY + badgeH / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    return tex;
  }

  /**
   * Helper: Large Gate Portal Billboard Sign Texture - Ultra High Contrast & Razor Sharp
   */
  _createBillboardSignTexture(title, subTitle, accentColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');

    // Deep modern architectural slate background
    const grad = ctx.createLinearGradient(0, 0, 1600, 480);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.5, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Glowing illuminated outer border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

    // Top bright LED ribbon strip
    ctx.fillStyle = accentColor;
    ctx.fillRect(16, 16, canvas.width - 32, 18);

    // Main brand title: PARKING BUILDING (Large, crisp, high-visibility)
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.98)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.fillText(title, 800, 140);

    // Subtitle badge: LỐI VÀO ⬆ or LỐI RA ⬇ (Vivid high-contrast badge)
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    const badgeW = 720;
    const badgeH = 145;
    const badgeX = (canvas.width - badgeW) / 2;
    const badgeY = 265;
    const radius = 20;

    ctx.fillStyle = accentColor;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, radius);
      ctx.fill();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    }

    // Outer subtle border around badge
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, radius);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subTitle, 800, badgeY + badgeH / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    return tex;
  }

  /**
   * Helper: Pedestrian Signboard Texture - Ultra High Contrast
   */
  _createPedestrianSignTexture(label, accentColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

    ctx.fillStyle = accentColor;
    ctx.fillRect(10, 10, canvas.width - 20, 14);

    // Accent background badge for text
    const badgeW = canvas.width - 40;
    const badgeH = 140;
    const badgeX = 20;
    const badgeY = 45;
    ctx.fillStyle = accentColor;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 14);
      ctx.fill();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 56px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, badgeY + badgeH / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    return tex;
  }

  /**
   * Helper: Painted road text texture
   */
  _createRoadTextTexture(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    return tex;
  }

  /**
   * Helper: Barrier hazard stripes
   */
  _createHazardStripeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ef4444';
    const stripeW = 32;
    for (let x = -64; x < canvas.width + 64; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW - 24, canvas.height);
      ctx.lineTo(x - 24, canvas.height);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    return tex;
  }

  /**
   * Master builder
   */
  buildAllStations() {
    const masterGroup = new THREE.Group();
    masterGroup.name = 'campus_access_system';

    // 1. Perimeter Wall & Clean Gates (Cổng vào & Cổng ra)
    const enclosure = this.buildPerimeterEnclosure();
    masterGroup.add(enclosure);

    // 2. CHECK-IN (Bục tại đúng ô đỏ, barrier bên phải bục, hàng rào chỉ 1 lối đi, mũi tên trước & sau check-in)
    const checkIn = this.buildCheckInStation(-44.2, 31.0);
    masterGroup.add(checkIn);

    // 3. CHECK-OUT & CURVED ROAD (Cổng ra và đường cong khớp đúng hình vẽ)
    const checkOut = this.buildCheckOutStation(46.5, 9.5);
    masterGroup.add(checkOut);

    return masterGroup;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. PERIMETER BOUNDARY WALL & TWO GATES
  // ═══════════════════════════════════════════════════════════════════════════
  buildPerimeterEnclosure() {
    const group = new THREE.Group();
    group.name = 'perimeter_wall';

    const wallH = 1.8;
    const wallThick = 0.35;
    const minX = -64.0;
    const maxX = 64.0;
    const minZ = -40.0;
    const maxZ = 37.5; // Front perimeter wall

    // Wall segment helper
    const addWallSegment = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const angle = Math.atan2(x2 - x1, z2 - z1);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;

      const seg = new THREE.Group();

      // Footing
      const plinthGeo = new THREE.BoxGeometry(wallThick + 0.1, 0.35, len);
      const plinth = new THREE.Mesh(plinthGeo, this.wallBaseMat);
      plinth.position.y = 0.35 / 2;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      seg.add(plinth);

      // Body
      const bodyGeo = new THREE.BoxGeometry(wallThick, wallH - 0.45, len);
      const body = new THREE.Mesh(bodyGeo, this.wallBodyMat);
      body.position.y = 0.35 + (wallH - 0.45) / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      seg.add(body);

      // Coping cap
      const capGeo = new THREE.BoxGeometry(wallThick + 0.12, 0.12, len + 0.05);
      const cap = new THREE.Mesh(capGeo, this.wallCopingMat);
      cap.position.y = wallH - 0.06;
      cap.castShadow = true;
      seg.add(cap);

      seg.position.set(midX, 0, midZ);
      seg.rotation.y = angle;
      group.add(seg);
    };

    // Clean architectural gate posts
    // Architectural Gate Portal with Overhead Gantry & Billboard Sign
    const addGatePortalWithSign = (x1, z1, x2, z2, title, subTitle, accentColor) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const angle = Math.atan2(x2 - x1, z2 - z1);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;

      const portalGroup = new THREE.Group();

      // 1. Two tall architectural gate columns/pylons
      [ { x: x1, z: z1 }, { x: x2, z: z2 } ].forEach((pt) => {
        // Base plinth
        const baseGeo = new THREE.BoxGeometry(0.95, 0.4, 0.95);
        const base = new THREE.Mesh(baseGeo, this.wallBaseMat);
        base.position.set(pt.x, 0.2, pt.z);
        base.castShadow = true;
        base.receiveShadow = true;
        portalGroup.add(base);

        // Column shaft
        const pylonGeo = new THREE.BoxGeometry(0.8, 4.3, 0.8);
        const pylon = new THREE.Mesh(pylonGeo, this.gatePylonMat);
        pylon.position.set(pt.x, 0.4 + 2.15, pt.z);
        pylon.castShadow = true;
        pylon.receiveShadow = true;
        portalGroup.add(pylon);

        // Capital cap
        const capGeo = new THREE.BoxGeometry(1.05, 0.2, 1.05);
        const cap = new THREE.Mesh(capGeo, this.wallCopingMat);
        cap.position.set(pt.x, 4.7 + 0.1, pt.z);
        cap.castShadow = true;
        portalGroup.add(cap);
      });

      // 2. Overhead structural crossbeam/gantry spanning across the gate (UNDER the billboard)
      const gantryGroup = new THREE.Group();

      // Structural beam (Y = 3.85m to 4.35m, clear passage underneath = 3.85m)
      const beamGeo = new THREE.BoxGeometry(0.45, 0.5, len + 0.1);
      const beam = new THREE.Mesh(beamGeo, this.steelMat);
      beam.position.set(0, 4.1, 0);
      beam.castShadow = true;
      beam.receiveShadow = true;
      gantryGroup.add(beam);

      // Coping trim under billboard
      const beamTrimGeo = new THREE.BoxGeometry(0.55, 0.1, len + 0.2);
      const beamTrim = new THREE.Mesh(beamTrimGeo, this.wallCopingMat);
      beamTrim.position.set(0, 4.35, 0);
      gantryGroup.add(beamTrim);

      // 3. Central Billboard Signboard (Mounted ON TOP of crossbeam: Y = 4.4m to 6.0m - ZERO overlap!)
      const signW = Math.min(8.6, len - 1.2);
      const signH = 1.6;
      const signD = 0.22;
      const signCenterY = 4.4 + signH / 2; // Y = 5.2m

      // Dark structural sign housing
      const signBoxGeo = new THREE.BoxGeometry(signD, signH, signW);
      const signHousingMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.4,
        metalness: 0.6
      });
      const signBox = new THREE.Mesh(signBoxGeo, signHousingMat);
      signBox.position.set(0, signCenterY, 0);
      signBox.castShadow = true;
      gantryGroup.add(signBox);

      // Top protective canopy coping
      const signCapGeo = new THREE.BoxGeometry(signD + 0.15, 0.1, signW + 0.2);
      const signCap = new THREE.Mesh(signCapGeo, this.wallCopingMat);
      signCap.position.set(0, 4.4 + signH + 0.05, 0);
      gantryGroup.add(signCap);

      // Sign face textures
      const billboardTex = this._createBillboardSignTexture(title, subTitle, accentColor);
      const signFaceGeo = new THREE.PlaneGeometry(signW - 0.1, signH - 0.1);
      const signFaceMat = new THREE.MeshBasicMaterial({
        map: billboardTex,
        side: THREE.DoubleSide
      });

      // Front sign plane (facing South towards approach road - clearly visible)
      const frontPlane = new THREE.Mesh(signFaceGeo, signFaceMat);
      frontPlane.position.set(-(signD / 2 + 0.015), signCenterY, 0);
      frontPlane.rotation.y = -Math.PI / 2;
      gantryGroup.add(frontPlane);

      // Back sign plane (facing North towards facility interior)
      const backPlane = new THREE.Mesh(signFaceGeo, signFaceMat);
      backPlane.position.set(signD / 2 + 0.015, signCenterY, 0);
      backPlane.rotation.y = Math.PI / 2;
      gantryGroup.add(backPlane);

      gantryGroup.position.set(midX, 0, midZ);
      gantryGroup.rotation.y = angle;
      portalGroup.add(gantryGroup);

      group.add(portalGroup);
    };

    // Helper: Small Dedicated Pedestrian Gate (Cổng nhỏ dành cho người đi bộ kế bên cổng xe)
    const addPedestrianGate = (x1, z1, x2, z2, label, accentColor) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const angle = Math.atan2(x2 - x1, z2 - z1);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;

      const pGateGroup = new THREE.Group();

      // Pylons on each side of pedestrian gate (Height = 2.7m)
      [ { x: x1, z: z1 }, { x: x2, z: z2 } ].forEach((pt) => {
        const pylonGeo = new THREE.BoxGeometry(0.55, 2.5, 0.55);
        const pylon = new THREE.Mesh(pylonGeo, this.gatePylonMat);
        pylon.position.set(pt.x, 1.25, pt.z);
        pylon.castShadow = true;
        pGateGroup.add(pylon);

        const capGeo = new THREE.BoxGeometry(0.7, 0.12, 0.7);
        const cap = new THREE.Mesh(capGeo, this.wallCopingMat);
        cap.position.set(pt.x, 2.56, pt.z);
        pGateGroup.add(cap);
      });

      // Paved walkway ground threshold
      const walkGeo = new THREE.BoxGeometry(0.8, 0.12, len);
      const walkMat = this.materials.concreteFloor;
      const walk = new THREE.Mesh(walkGeo, walkMat);
      walk.position.set(midX, 0.06, midZ);
      pGateGroup.add(walk);

      // Steel turnstile / pedestrian barrier gate
      const barrierGroup = new THREE.Group();
      const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.2, 12);
      const post = new THREE.Mesh(postGeo, this.steelMat);
      post.position.set(0, 0.6, -len / 2 + 0.3);
      barrierGroup.add(post);

      const railGeo = new THREE.BoxGeometry(0.04, 0.04, len - 0.6);
      const topRail = new THREE.Mesh(railGeo, this.steelMat);
      topRail.position.set(0, 1.05, 0);
      barrierGroup.add(topRail);

      const midRail = topRail.clone();
      midRail.position.y = 0.55;
      barrierGroup.add(midRail);

      // Overhead pedestrian lintel beam with sign (Height = 2.4m)
      const lintelGeo = new THREE.BoxGeometry(0.25, 0.25, len);
      const lintel = new THREE.Mesh(lintelGeo, this.steelMat);
      lintel.position.set(0, 2.4, 0);
      barrierGroup.add(lintel);

      // Pedestrian sign board
      const pedSignTex = this._createPedestrianSignTexture(label, accentColor);
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(len * 0.85, 0.45),
        new THREE.MeshBasicMaterial({ map: pedSignTex, side: THREE.DoubleSide })
      );
      signFace.position.set(-0.14, 2.4, 0);
      signFace.rotation.y = -Math.PI / 2;
      barrierGroup.add(signFace);

      barrierGroup.position.set(midX, 0, midZ);
      barrierGroup.rotation.y = angle;
      pGateGroup.add(barrierGroup);

      group.add(pGateGroup);
    };

    // North, West, East perimeter walls
    addWallSegment(minX, minZ, maxX, minZ);
    addWallSegment(minX, minZ, minX, maxZ);
    addWallSegment(maxX, minZ, maxX, maxZ);

    // Front South Wall with CAR GATES & DEDICATED PEDESTRIAN GATES:
    // 1. CỔNG VÀO (Entrance):
    // Tường từ góc Tây đến cổng đi bộ
    addWallSegment(minX, maxZ, -48.8, maxZ);
    // CỔNG NHỎ ĐI BỘ VÀO KẾ BÊN CỔNG XE: X ∈ [-48.8, -46.0] (nằm ngay sát trụ cổng xe)
    addPedestrianGate(-48.8, maxZ, -46.0, maxZ, '🚶 LỐI ĐI BỘ VÀO', '#10b981');
    // Cổng xe hơi vào: X ∈ [-46.0, -36.0] (width 10m)
    addGatePortalWithSign(-46.0, maxZ, -36.0, maxZ, 'PARKING BUILDING', 'LỐI VÀO ⬆', '#10b981');

    // Tường giữa 2 cổng: từ X = -36.0 đến cổng đi bộ ra X = +49.8
    addWallSegment(-36.0, maxZ, 49.8, maxZ);

    // 2. CỔNG RA (Exit):
    // CỔNG NHỎ ĐI BỘ RA (NẰM BÊN TAY TRÁI CỦA CỔNG XE RA): X ∈ [49.8, 52.5]
    addPedestrianGate(49.8, maxZ, 52.5, maxZ, '🚶 LỐI ĐI BỘ RA', '#ef4444');

    // Cổng xe hơi ra: X ∈ [52.5, 62.5] (width 10m)
    addGatePortalWithSign(52.5, maxZ, 62.5, maxZ, 'PARKING BUILDING', 'LỐI RA ⬇', '#ef4444');

    // Tường từ trụ phải cổng xe ra đến góc Đông
    addWallSegment(62.5, maxZ, maxX, maxZ);

    return group;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. CHECK-IN STATION WITH APPROACH FENCE, BARRIER ON RIGHT, & BEFORE/AFTER ARROWS
  // ═══════════════════════════════════════════════════════════════════════════
  buildCheckInStation(boothX = -44.2, boothZ = 31.0) {
    const group = new THREE.Group();
    group.name = 'station_check_in_exact';

    const laneCenterX = -40.5;

    // A. Concrete Curb Island (Bục bê tông đặt bốt trực)
    const islandGeo = new THREE.BoxGeometry(1.8, 0.22, 5.2);
    const island = new THREE.Mesh(islandGeo, this.islandCurbMat);
    island.position.set(boothX, 0.11, boothZ);
    island.castShadow = true;
    island.receiveShadow = true;
    group.add(island);

    // B. Check-in Booth (Bốt trực nhỏ gọn, hiện đại)
    const booth = this._createCompactBooth(1.5, 2.6, 2.4);
    booth.position.set(boothX, 0.22, boothZ);
    group.add(booth);

    // C. Clean Sign on top of the booth: "PARKING BUILDING / LỐI VÀO"
    const signTex = this._createSignTexture('PARKING BUILDING', 'LỐI VÀO ⬆', '#059669', '#ffffff');
    const signGeo = new THREE.PlaneGeometry(1.8, 0.72);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(boothX, 2.95, boothZ);
    group.add(sign);

    const bracketGeo = new THREE.BoxGeometry(0.08, 0.35, 0.08);
    const bracket = new THREE.Mesh(bracketGeo, this.steelMat);
    bracket.position.set(boothX, 2.7, boothZ);
    group.add(bracket);

    // D. AUTOMATIC BOOM BARRIER ON THE RIGHT OF THE BOOTH (BARRIER NẰM BÊN TAY PHẢI BỤC CHECK-IN)
    // Cabinet sits on the right-hand edge of the island (X = -43.2), boom extends to the right (+X) across the lane
    const barrier = this._createBarrier(4.8, '+X');
    barrier.position.set(boothX + 1.0, 0.22, boothZ - 0.2);
    group.add(barrier);

    // Barrier receiver catch post on the right side of the lane (X = -36.5)
    const catchPostGeo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    const catchPost = new THREE.Mesh(catchPostGeo, this.steelMat);
    catchPost.position.set(-36.6, 0.5, boothZ - 0.2);
    group.add(catchPost);

    // E. RFID Card Tap / Ticket Dispenser Pedestal (placed next to driver window on right of booth)
    const dispenser = this._createCardPedestal(true);
    dispenser.position.set(boothX + 1.0, 0.22, boothZ + 1.2);
    dispenser.rotation.y = Math.PI / 2; // Faces driver window
    group.add(dispenser);

    // F. Stop Line on Road before barrier
    const stopLineGeo = new THREE.PlaneGeometry(4.2, 0.35);
    stopLineGeo.rotateX(-Math.PI / 2);
    const stopLine = new THREE.Mesh(stopLineGeo, this.whiteMarkingMat);
    stopLine.position.set(laneCenterX, 0.026, boothZ + 0.5);
    group.add(stopLine);

    // G. HÀNG RÀO ĐI TỚI CỔNG (MÀU BẠC, NẰM TRỌN BÊN TRONG CỔNG CHÍNH TỪ Z = 37.0 ĐẾN BỤC CHECK-IN Z = 30.8)
    // Left fence: từ mép cổng chính (Z = 37.0) tới bục Check-In tại Z = 30.8 (không đi ra khỏi cổng chính)
    const leftFence = this._createApproachFence(-45.5, 37.0, -45.5, 30.8);
    group.add(leftFence);

    // Right fence: từ mép cổng chính (Z = 37.0) tới cột đón barie tại Z = 30.8 (không đi ra khỏi cổng chính)
    const rightFence = this._createApproachFence(-36.5, 37.0, -36.5, 30.8);
    group.add(rightFence);

    // H. HƯỚNG MŨI TÊN CHỈ DẪN DƯỚI ĐƯỜNG ĐỂ VÀO CỔNG CHECK-IN (BEFORE CHECK-IN)
    // Đúng một mũi tên chỉ hướng đi thẳng ngay trước barrier (ShapeGeometry sắc nét, không có khung chữ nhật)
    const inStraightArrow = this._createStraightArrow(laneCenterX, 34.2, 0.95);
    group.add(inStraightArrow);

    // I. HƯỚNG MŨI TÊN CHỈ DẪN DƯỚI ĐƯỜNG SAU KHI CHECK-IN (AFTER CHECK-IN)
    // Đúng một mũi tên 2 chiều (đi thẳng & rẽ phải lên dốc) sau khi mở barrier, khớp đúng ảnh thực tế
    const bifurcationArrow = this._createBifurcationArrow(laneCenterX, 26.5, 0.9);
    group.add(bifurcationArrow);

    return group;
  }

  /**
   * Helper: Creates continuous approach safety guardrail fence
   */
  _createApproachFence(x1, z1, x2, z2, height = 1.15) {
    const group = new THREE.Group();
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;

    const postSpacing = 2.0;
    const count = Math.max(1, Math.floor(len / postSpacing));
    const step = len / count;

    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, height, 12);
    const capGeo = new THREE.SphereGeometry(0.05, 12, 8);

    // Upright posts in silver
    for (let i = 0; i <= count; i++) {
      const t = -len / 2 + i * step;
      const post = new THREE.Mesh(postGeo, this.fenceMat);
      post.position.set(0, height / 2, t);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(capGeo, this.fenceMat);
      cap.position.set(0, height, t);
      group.add(cap);
    }

    // 3 Horizontal silver rails
    [0.3, 0.65, 1.0].forEach((ry) => {
      const railGeo = new THREE.CylinderGeometry(0.025, 0.025, len, 10);
      railGeo.rotateX(Math.PI / 2);
      const rail = new THREE.Mesh(railGeo, this.fenceMat);
      rail.position.set(0, ry, 0);
      group.add(rail);
    });

    group.position.set(midX, 0, midZ);
    group.rotation.y = angle;
    return group;
  }

  /**
   * Helper: Geometric 90-degree curved turn-right arrow
   */
  _createTurnRightArrow(x, z, rotY = 0) {
    const shape = new THREE.Shape();
    const halfShaft = 0.22;
    const halfHead = 0.58;
    const radius = 1.6;
    const rIn = radius - halfShaft;
    const rOut = radius + halfShaft;

    // Start heading North (+Y in 2D shape)
    shape.moveTo(-halfShaft, -0.8);
    shape.lineTo(halfShaft, -0.8);
    shape.lineTo(halfShaft, 0);

    // Curve right: arc around center (+radius, 0) from PI down to PI/2
    shape.absarc(radius, 0, rIn, Math.PI, Math.PI / 2, true);

    // Arrowhead pointing East (+X in 2D)
    shape.lineTo(radius, radius - halfHead);
    shape.lineTo(radius + 0.9, radius);
    shape.lineTo(radius, radius + halfHead);

    // Outer curve from PI/2 back to PI
    shape.absarc(radius, 0, rOut, Math.PI / 2, Math.PI, false);
    shape.lineTo(-halfShaft, 0);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.center();
    geo.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(geo, this.whiteMarkingMat);
    mesh.scale.set(0.7, 1.0, 0.7);
    mesh.position.set(x, 0.028, z);
    mesh.rotation.y = rotY;
    return mesh;
  }

  /**
   * Helper: Vector Shape Straight Arrow (Mũi tên đi thẳng sắc nét)
   */
  _createStraightArrow(x, z, scale = 1.0, rotY = 0) {
    scale = scale * 0.7;
    const shape = new THREE.Shape();
    const hw = 0.22 * scale;
    const len = 1.4 * scale;
    const barbW = 0.65 * scale;
    const tipLen = 1.2 * scale;

    // Stem
    shape.moveTo(-hw, -len);
    shape.lineTo(-hw, 0);
    // Barb left
    shape.lineTo(-barbW, 0);
    // Tip
    shape.lineTo(0, tipLen);
    // Barb right
    shape.lineTo(barbW, 0);
    // Back to stem
    shape.lineTo(hw, 0);
    shape.lineTo(hw, -len);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.whiteMarkingMat);
    mesh.position.set(x, 0.028, z);
    mesh.rotation.y = rotY;
    return mesh;
  }

  /**
   * Helper: Vector Shape Bifurcation Arrow (Mũi tên 2 chiều: Đi thẳng & Rẽ phải khớp đúng ảnh thực tế)
   */
  _createBifurcationArrow(x, z, scale = 1.0, rotY = 0) {
    scale = scale * 0.7;
    const shape = new THREE.Shape();
    const hw = 0.22 * scale;

    // 1. Đáy thân mũi tên
    shape.moveTo(-hw, -1.6 * scale);
    // 2. Cạnh trái thân đi thẳng
    shape.lineTo(-hw, 1.4 * scale);
    // 3. Cánh trái đầu mũi tên đi thẳng
    shape.lineTo(-0.70 * scale, 1.4 * scale);
    // 4. Đỉnh mũi tên đi thẳng
    shape.lineTo(0.0, 2.6 * scale);
    // 5. Cánh phải đầu mũi tên đi thẳng
    shape.lineTo(0.70 * scale, 1.4 * scale);
    // 6. Gốc trong cánh phải
    shape.lineTo(hw, 1.4 * scale);
    // 7. Đi xuống điểm giao nhánh rẽ phải
    shape.lineTo(hw, 0.45 * scale);
    // 8. Cạnh trên nhánh rẽ phải (hướng chéo góc ~45-50 độ lên phía trên-phải)
    shape.lineTo(1.104 * scale, 1.334 * scale);
    // 9. Cánh trái đầu mũi tên rẽ phải
    shape.lineTo(0.878 * scale, 1.56 * scale);
    // 10. Đỉnh mũi tên rẽ phải
    shape.lineTo(1.98 * scale, 1.942 * scale);
    // 11. Cánh phải đầu mũi tên rẽ phải
    shape.lineTo(1.606 * scale, 0.832 * scale);
    // 12. Gốc trong cánh phải nhánh rẽ
    shape.lineTo(1.372 * scale, 1.066 * scale);
    // 13. Cạnh dưới nhánh rẽ phải quay về thân chính
    shape.lineTo(0.488 * scale, 0.182 * scale);
    // 14. Nối về cạnh phải thân chính
    shape.lineTo(hw, -0.5 * scale);
    // 15. Nối xuống đáy thân
    shape.lineTo(hw, -1.6 * scale);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.whiteMarkingMat);
    mesh.position.set(x, 0.028, z);
    mesh.rotation.y = rotY;
    return mesh;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. CHECK-OUT STATION & EXACT CURVED ROADWAY
  // ═══════════════════════════════════════════════════════════════════════════
  buildCheckOutStation(boothX = 46.5, portalZ = 9.5) {
    const group = new THREE.Group();
    group.name = 'station_check_out_exact';

    const laneZ = portalZ;

    // A. Concrete Curb Island for Check-out booth
    const islandGeo = new THREE.BoxGeometry(4.2, 0.22, 1.8);
    const island = new THREE.Mesh(islandGeo, this.islandCurbMat);
    island.position.set(boothX, 0.11, laneZ - 2.4);
    island.castShadow = true;
    island.receiveShadow = true;
    group.add(island);

    // B. Check-out Cashier Booth
    const booth = this._createCompactBooth(2.4, 1.5, 2.4);
    booth.position.set(boothX, 0.22, laneZ - 2.4);
    group.add(booth);

    // C. Clean Sign on top of the booth: "PARKING BUILDING / LỐI RA"
    const signTex = this._createSignTexture('PARKING BUILDING', 'LỐI RA ⬇', '#dc2626', '#ffffff');
    const signGeo = new THREE.PlaneGeometry(1.8, 0.72);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(boothX, 2.95, laneZ - 2.4);
    sign.rotation.y = Math.PI / 2; // Faces West towards exiting cars
    group.add(sign);

    const bracketGeo = new THREE.BoxGeometry(0.08, 0.35, 0.08);
    const bracket = new THREE.Mesh(bracketGeo, this.steelMat);
    bracket.position.set(boothX, 2.7, laneZ - 2.4);
    group.add(bracket);

    // D. Automatic Boom Barrier (Cần barie ra across lane: +Z direction)
    const barrier = this._createBarrier(3.8, '+Z');
    barrier.position.set(boothX + 0.4, 0.22, laneZ - 1.5);
    group.add(barrier);

    // E. Payment Terminal / Card Return
    const terminal = this._createCardPedestal(false);
    terminal.position.set(boothX - 0.8, 0.22, laneZ - 1.5);
    group.add(terminal);

    // F. Stop Line on Road
    const stopLineGeo = new THREE.PlaneGeometry(0.35, 3.6);
    stopLineGeo.rotateX(-Math.PI / 2);
    const stopLine = new THREE.Mesh(stopLineGeo, this.whiteMarkingMat);
    stopLine.position.set(boothX - 1.8, 0.026, laneZ);
    group.add(stopLine);

    // G. MŨI TÊN CHỈ HƯỚNG TRƯỚC BARRIER
    // Đúng một mũi tên chỉ hướng vector sắc nét ngay trước barrier (xe từ trong ra hướng sang Đông: rotY = -Math.PI / 2)
    const inCheckOutArrow = this._createStraightArrow(boothX - 3.4, laneZ, 0.95, -Math.PI / 2);
    group.add(inCheckOutArrow);

    // H. HÀNG RÀO TẠI BỐT CHECK-OUT (ĐÚNG THEO 2 NÉT VẼ ĐỎ CỦA BẠN: TỪ CỬA TÒA NHÀ X=43.0 QUA BỐT ĐẾN X=49.0)
    // Hàng rào bên trái (phía Bắc làn đường, dọc theo đảo bục trực Z = 7.1)
    const leftBoothFence = this._createApproachFence(43.0, 7.1, 49.0, 7.1);
    group.add(leftBoothFence);

    // Hàng rào bên phải (phía Nam làn đường, đối diện bốt trực Z = 11.8)
    const rightBoothFence = this._createApproachFence(43.0, 11.8, 49.0, 11.8);
    group.add(rightBoothFence);

    // I. ĐƯỜNG RA SAU CHECK-OUT: KHÔNG CẦN HÀNG RÀO, CHỈ CẦN 1 MŨI TÊN CONG VÀ 1 MŨI TÊN THẲNG CHỈ HƯỚNG RA
    // 1. Một mũi tên cong tại khúc cua rẽ phải về hướng Nam khớp nét vẽ đỏ (tâm cua X ≈ 56.0, Z ≈ 14.5)
    const curveArrow = this._createTurnRightArrow(56.0, 14.5, -Math.PI / 2);
    group.add(curveArrow);

    // 2. Một mũi tên thẳng chỉ hướng ra cổng thoát phía trước (X ≈ 57.5, Z ≈ 27.5, hướng Nam)
    const straightOutArrow = this._createStraightArrow(57.5, 27.5, 1.0, Math.PI);
    group.add(straightOutArrow);

    return group;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HELPER COMPONENTS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Compact clean modern booth without bulky clutter
   */
  _createCompactBooth(wX = 1.5, wZ = 2.6, hY = 2.4) {
    const group = new THREE.Group();

    // Solid base
    const baseH = 0.9;
    const baseGeo = new THREE.BoxGeometry(wX, baseH, wZ);
    const base = new THREE.Mesh(baseGeo, this.boothBodyMat);
    base.position.y = baseH / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Blue trim line
    const trimGeo = new THREE.BoxGeometry(wX + 0.04, 0.05, wZ + 0.04);
    const trim = new THREE.Mesh(trimGeo, this.boothAccentMat);
    trim.position.y = baseH;
    group.add(trim);

    // Panoramic glass band
    const glassH = 1.15;
    const glassGeo = new THREE.BoxGeometry(wX - 0.05, glassH, wZ - 0.05);
    const glass = new THREE.Mesh(glassGeo, this.glassMat);
    glass.position.y = baseH + glassH / 2;
    group.add(glass);

    // Flat roof with subtle overhang
    const roofGeo = new THREE.BoxGeometry(wX + 0.25, 0.2, wZ + 0.25);
    const roof = new THREE.Mesh(roofGeo, this.boothBodyMat);
    roof.position.y = hY - 0.1;
    roof.castShadow = true;
    group.add(roof);

    return group;
  }

  /**
   * Automatic Boom Barrier - supports explicit arm extension direction: '+X' or '+Z'
   */
  _createBarrier(armLength = 4.0, armDir = '+X') {
    const group = new THREE.Group();

    const cabGeo = new THREE.BoxGeometry(0.38, 1.05, 0.38);
    const cab = new THREE.Mesh(cabGeo, this.barrierOrangeMat);
    cab.position.y = 1.05 / 2;
    cab.castShadow = true;
    group.add(cab);

    const beaconGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 1.05 + 0.05;
    group.add(beacon);

    const hazardMat = new THREE.MeshBasicMaterial({
      map: this._createHazardStripeTexture()
    });

    if (armDir === '+X') {
      // Hub rotated around Z to face along X
      const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16);
      hubGeo.rotateZ(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, this.steelMat);
      hub.position.set(0, 0.95, 0);
      group.add(hub);

      // Arm extends in +X direction (to the right of the cabinet)
      const armGeo = new THREE.BoxGeometry(armLength, 0.12, 0.05);
      const arm = new THREE.Mesh(armGeo, hazardMat);
      arm.position.set(armLength / 2, 0.95, 0);
      arm.castShadow = true;
      group.add(arm);
    } else {
      // Hub rotated around X to face along Z
      const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16);
      hubGeo.rotateX(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, this.steelMat);
      hub.position.set(0, 0.95, 0);
      group.add(hub);

      // Arm extends in +Z direction
      const armGeo = new THREE.BoxGeometry(0.05, 0.12, armLength);
      const arm = new THREE.Mesh(armGeo, hazardMat);
      arm.position.set(0, 0.95, armLength / 2);
      arm.castShadow = true;
      group.add(arm);
    }

    return group;
  }

  /**
   * Ticket dispenser / RFID card tap terminal pedestal
   */
  _createCardPedestal(isCheckIn = true) {
    const group = new THREE.Group();

    const postGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);
    const post = new THREE.Mesh(postGeo, this.steelMat);
    post.position.y = 0.85 / 2;
    group.add(post);

    const boxGeo = new THREE.BoxGeometry(0.32, 0.48, 0.28);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });
    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.y = 0.85 + 0.24;
    box.castShadow = true;
    group.add(box);

    const screenGeo = new THREE.PlaneGeometry(0.2, 0.14);
    const screenMat = new THREE.MeshBasicMaterial({ color: isCheckIn ? 0x22c55e : 0xef4444 });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.85 + 0.28, 0.15);
    group.add(screen);

    return group;
  }
}
