import * as THREE from 'three';

/**
 * EVChargingStationBuilder - Dedicated Electric Vehicle Charging Infrastructure
 * Implements user requirement: "dãy dành cho xe điện"
 * - High-speed DC Fast Charger pedestals for each of the 10 South-West perimeter stalls
 * - Illuminated glowing status indicators (Cyan/Green for Available/Charging)
 * - Heavy-duty charging cables and gun holsters
 * - High-visibility EV ground decals with electric plug / lightning bolt symbols
 * - Architectural illuminated EV Zone Totem Pylon at the entry
 */
export class EVChargingStationBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Sleek white/silver charger housing
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.35
    });

    // 2. Dark slate accent trims & display bezel
    this.accentMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.5
    });

    // 3. Glowing Cyan/Teal LED status strip
    this.cyanLedMat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.8,
      roughness: 0.1,
      metalness: 0.05
    });

    // 4. Glowing Green LED status strip (charging)
    this.greenLedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.1,
      metalness: 0.05
    });

    // 5. Heavy black rubber charging cable
    this.cableMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
      metalness: 0.1
    });

    // 6. Charging gun chrome/aluminum nozzle
    this.gunMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.8
    });

    // 7. Concrete mounting base
    this.baseMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.8,
      metalness: 0.05
    });

    // Shared geometries for 10 charger pedestals
    this.pedBaseGeo = new THREE.BoxGeometry(0.42, 0.12, 0.36);
    this.pedTowerGeo = new THREE.BoxGeometry(0.32, 1.55, 0.26);
    this.pedBezelGeo = new THREE.BoxGeometry(0.33, 1.45, 0.04);
    this.pedScreenGeo = new THREE.BoxGeometry(0.24, 0.32, 0.02);
    this.pedCrownLedGeo = new THREE.BoxGeometry(0.30, 0.06, 0.08);
    this.pedEdgeLedGeo = new THREE.BoxGeometry(0.025, 1.1, 0.025);
    this.pedGunGeo = new THREE.BoxGeometry(0.08, 0.22, 0.12);

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.16, 1.05, 0.05),
      new THREE.Vector3(0.28, 0.70, 0.08),
      new THREE.Vector3(0.24, 0.25, 0.06),
      new THREE.Vector3(0.18, 0.18, 0.12),
      new THREE.Vector3(0.16, 0.85, 0.15)
    ]);
    this.pedCableGeo = new THREE.TubeGeometry(cableCurve, 10, 0.022, 6, false);

    // Shared screen materials (charging vs available)
    this.screenMatCharging = new THREE.MeshBasicMaterial({ map: this._createScreenTexture(true) });
    this.screenMatAvailable = new THREE.MeshBasicMaterial({ map: this._createScreenTexture(false) });
  }

  /**
   * Builds the entire EV Charging Zone on the South-West perimeter
   * @param {Array} slots - Outdoor parking stalls
   * @returns {THREE.Group}
   */
  buildEVChargingZone(slots = []) {
    const group = new THREE.Group();
    group.name = 'ev_charging_infrastructure_zone';

    // 10 Stalls on South-West perimeter: Z from 10.35 to 34.65 at X = -44.5
    const numStalls = 10;
    const startZ = 10.35;
    const stepZ = 2.7;

    for (let i = 0; i < numStalls; i++) {
      const cz = startZ + i * stepZ;
      const isOccupied = i % 3 !== 1; // Variation in charging status

      // A. Fast Charger Pedestal behind the stall wheel stop at X = -47.4
      const pedestal = this._createChargerPedestal(isOccupied);
      pedestal.position.set(-47.4, 0.02, cz);
      group.add(pedestal);

      // Ground decals removed per user request: "bỏ các dấu sét khỏi mặt sàn chỗ EV"
    }

    // C. Illuminated "EV CHARGING ZONE" Totem Pylon at the lane entrance
    const totem = this._createEVZoneTotem();
    totem.position.set(-44.5, 0.02, 38.6);
    group.add(totem);

    return group;
  }

  /**
   * Creates an individual DC Fast Charger pedestal
   * @param {boolean} isCharging - If true, displays glowing green/cyan charging state
   */
  _createChargerPedestal(isCharging = true) {
    const group = new THREE.Group();

    // 1. Concrete mounting foundation base
    const base = new THREE.Mesh(this.pedBaseGeo, this.baseMat);
    base.position.y = 0.06;
    base.receiveShadow = true;
    group.add(base);

    // 2. Main pedestal tower body (1.6m high)
    const towerH = 1.55;
    const tower = new THREE.Mesh(this.pedTowerGeo, this.bodyMat);
    tower.position.y = 0.12 + towerH / 2;
    tower.castShadow = true;
    group.add(tower);

    // Dark front bezel panel
    const bezel = new THREE.Mesh(this.pedBezelGeo, this.accentMat);
    bezel.position.set(0, 0.12 + towerH / 2, 0.12);
    group.add(bezel);

    // 3. Digital LCD Screen display
    const screenMat = isCharging ? this.screenMatCharging : this.screenMatAvailable;
    const screen = new THREE.Mesh(this.pedScreenGeo, screenMat);
    screen.position.set(0, 1.25, 0.14);
    group.add(screen);

    // 4. Glowing status LED bar along the top crown
    const ledMat = isCharging ? this.cyanLedMat : this.greenLedMat;
    const crownLed = new THREE.Mesh(this.pedCrownLedGeo, ledMat);
    crownLed.position.set(0, 0.12 + towerH + 0.03, 0.06);
    group.add(crownLed);

    // Vertical edge light bars
    [-0.14, 0.14].forEach((xOffset) => {
      const edgeLed = new THREE.Mesh(this.pedEdgeLedGeo, ledMat);
      edgeLed.position.set(xOffset, 0.95, 0.13);
      group.add(edgeLed);
    });

    // 5. Heavy charging cable draped in a natural curve
    const cable = new THREE.Mesh(this.pedCableGeo, this.cableMat);
    cable.castShadow = false;
    group.add(cable);

    // 6. Charging gun nozzle docked in holster
    const gun = new THREE.Mesh(this.pedGunGeo, this.gunMat);
    gun.position.set(0.16, 0.95, 0.15);
    group.add(gun);

    return group;
  }

  /**
   * Generates procedural canvas texture for the EV charger digital UI screen
   */
  _createScreenTexture(isCharging = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 340;
    const ctx = canvas.getContext('2d');

    // Dark UI background
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 256, 340);

    // Glowing cyan header bar
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 0, 256, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPACEIN EV FAST', 128, 34);

    // Battery / charging ring
    ctx.strokeStyle = isCharging ? '#00e5ff' : '#10b981';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 160, 65, 0, Math.PI * 2);
    ctx.stroke();

    // Charging icon / percentage
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(isCharging ? '82%' : 'READY', 128, 165);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px sans-serif';
    ctx.fillText(isCharging ? '120 kW • Fast' : 'Plug in to charge', 128, 195);

    // Power output display
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(20, 260, 216, 55);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('400V / 250A CCS2', 128, 295);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Creates a crisp green & white EV ground decal for the stall
   */
  _createEVGroundMarking() {
    const group = new THREE.Group();

    // Canvas texture with Electric Plug & "EV CHARGING"
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Transparent background
    ctx.clearRect(0, 0, 512, 512);

    // Green circular backing badge
    ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.beginPath();
    ctx.arc(256, 220, 150, 0, Math.PI * 2);
    ctx.fill();

    // White border ring
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 220, 150, 0, Math.PI * 2);
    ctx.stroke();

    // White lightning bolt symbol
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(270, 110);
    ctx.lineTo(210, 220);
    ctx.lineTo(260, 220);
    ctx.lineTo(240, 330);
    ctx.lineTo(310, 205);
    ctx.lineTo(260, 205);
    ctx.closePath();
    ctx.fill();

    // "EV ONLY" bold text
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EV CHARGING', 256, 430);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const planeGeo = new THREE.PlaneGeometry(2.1, 2.1);
    planeGeo.rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

    const decal = new THREE.Mesh(planeGeo, planeMat);
    group.add(decal);

    return group;
  }

  /**
   * Creates an architectural illuminated Minimalist EV Zone Totem Pylon
   */
  _createEVZoneTotem() {
    const group = new THREE.Group();

    // 1. Sleek architectural base
    const baseW = 1.20;
    const baseH = 0.14;
    const baseD = 0.45;
    const baseGeo = new THREE.BoxGeometry(baseW, baseH, baseD);
    const base = new THREE.Mesh(baseGeo, this.baseMat);
    base.position.y = baseH / 2;
    group.add(base);

    // 2. Dark sleek totem blade (3.4m tall)
    const bladeH = 3.40;
    const bladeW = 1.10;
    const bladeD = 0.20;
    const bladeGeo = new THREE.BoxGeometry(bladeW, bladeH, bladeD);
    const blade = new THREE.Mesh(bladeGeo, this.accentMat);
    blade.position.y = baseH + bladeH / 2;
    blade.castShadow = true;
    group.add(blade);

    // 3. Glowing Emerald / Cyan vertical LED accent borders
    const borderGeo = new THREE.BoxGeometry(0.04, bladeH, bladeD + 0.02);
    [-bladeW / 2, bladeW / 2].forEach((bx) => {
      const border = new THREE.Mesh(borderGeo, this.cyanLedMat || this.greenLedMat);
      border.position.set(bx, baseH + bladeH / 2, 0);
      group.add(border);
    });

    // 4. Double-sided Minimalist Graphic Face (Canvas) - Thiết kế tinh gọn, sang trọng
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Nền đen than mờ sang trọng
    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, 512, 1024);

    // Viền phát sáng nhẹ quanh mép bảng
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 480, 992);

    // Dải đèn neon nhấn ở đầu bảng
    ctx.fillStyle = '#10b981';
    ctx.fillRect(176, 50, 160, 6);

    // Vòng tròn phát sáng bao quanh biểu tượng ⚡
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 250, 105, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 250, 114, 0, Math.PI * 2);
    ctx.stroke();

    // Biểu tượng tia sét trung tâm sắc nét
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 110px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', 256, 252);

    // Tiêu đề chính: "EV ZONE" nổi bật, rõ ràng
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px "Plus Jakarta Sans", "Be Vietnam Pro", sans-serif';
    ctx.fillText('EV ZONE', 256, 450);

    // Dòng phụ: "TRẠM SẠC XE ĐIỆN" màu xanh ngọc phát sáng
    ctx.fillStyle = '#34d399';
    ctx.font = '700 40px "Plus Jakarta Sans", "Be Vietnam Pro", sans-serif';
    ctx.fillText('TRẠM SẠC XE ĐIỆN', 256, 550);

    // Đường chỉ mảnh phân tách tinh tế
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(140, 660);
    ctx.lineTo(372, 660);
    ctx.stroke();

    // Nhãn thương hiệu tối giản ở chân bảng
    ctx.fillStyle = '#64748b';
    ctx.font = '700 24px "Plus Jakarta Sans", "Be Vietnam Pro", sans-serif';
    ctx.fillText('SPACEIN SMART PARKING', 256, 760);

    const totemTex = new THREE.CanvasTexture(canvas);
    totemTex.colorSpace = THREE.SRGBColorSpace;
    const totemFaceMat = new THREE.MeshBasicMaterial({ map: totemTex });

    // Front face
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(bladeW - 0.04, bladeH - 0.08), totemFaceMat);
    frontFace.position.set(0, baseH + bladeH / 2, bladeD / 2 + 0.005);
    group.add(frontFace);

    // Rear face
    const rearFace = new THREE.Mesh(new THREE.PlaneGeometry(bladeW - 0.04, bladeH - 0.08), totemFaceMat);
    rearFace.rotation.y = Math.PI;
    rearFace.position.set(0, baseH + bladeH / 2, -(bladeD / 2 + 0.005));
    group.add(rearFace);

    return group;
  }
}
