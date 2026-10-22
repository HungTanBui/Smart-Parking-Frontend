import * as THREE from 'three';
import { COLORS } from '../data/colors.outdoor.js';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';

/**
 * RestroomBuilder - Modern Architectural Modular Public Restroom Facilities
 * Features:
 * - Architectural running-bond brick masonry facade matching the multi-floor building
 * - Roof parapet & coping stone cap synchronized 100% with the wall tone
 * - Organic, realistic landscaping with multi-cluster bushes, ornamental tree, and garden bollards (no plain blocks)
 * - Modern cantilevered entrance canopy with stainless steel tension tie rods & warm LED downlight
 * - Detailed doors with stainless kick plates, long tubular handles, and status indicators
 * - Exterior outdoor hygiene vanity wash station with undermount basin, gooseneck faucet & mirror
 * - Rooftop stainless mushroom exhaust vents, HVAC condenser, and rainwater downspout pipe
 * - Dual-stream waste and recycling receptacle
 */
export class RestroomBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Architectural running-bond brick textures & bump maps (matching multi-floor building)
    const brickTex = TextureGenerator.createBrickTexture();
    brickTex.anisotropy = 8;

    const brickBumpTex = TextureGenerator.createBrickBumpTexture();
    brickBumpTex.anisotropy = 8;

    const makeBrickMaterial = (color, repeatX, repeatY, roughness = 0.82, bumpScale = 0.032) => {
      const map = brickTex.clone();
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(repeatX, repeatY);
      map.needsUpdate = true;

      const bumpMap = brickBumpTex.clone();
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(repeatX, repeatY);
      bumpMap.needsUpdate = true;

      return new THREE.MeshStandardMaterial({
        color: color,
        map: map,
        bumpMap: bumpMap,
        bumpScale: bumpScale,
        roughness: roughness,
        metalness: 0.02
      });
    };

    const wallColor = COLORS.wallCladdingUpper || 0xf4f4f6;

    // Brick facade materials scaled to match real-world brick dimensions
    // Side walls: depth 7.4m, height 3.5m
    this.brickMatSide = makeBrickMaterial(wallColor, 3.2, 2.4, 0.82, 0.032);

    // Front/Back walls: width 4.8m, height 3.5m
    this.brickMatFront = makeBrickMaterial(wallColor, 2.1, 2.4, 0.82, 0.032);

    // Architectural ground base plinth course (matching wallBaseLower in BuildingBuilder.js)
    this.brickMatBase = makeBrickMaterial(
      COLORS.wallBaseLower || 0x777B82,
      3.0,
      0.6,
      0.86,
      0.025
    );

    // Architectural door/window lintel stone
    this.lintelMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.82,
      metalness: 0.05
    });

    // 2. Synchronized Roof Coping stone cap (matching wall tone)
    this.copingMat = new THREE.MeshStandardMaterial({
      color: wallColor,
      roughness: 0.78,
      metalness: 0.04
    });

    // Recessed roof gravel/membrane deck
    this.roofDeckMat = new THREE.MeshStandardMaterial({
      color: 0xdde1e6,
      roughness: 0.88,
      metalness: 0.05
    });

    // 3. Concrete foundation plinth & sidewalk
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: 0xd2d6dc,
      roughness: 0.8,
      metalness: 0.05
    });

    // Garden bed curb & rich organic soil/mulch
    this.curbMat = new THREE.MeshStandardMaterial({
      color: 0xc8ccd2,
      roughness: 0.75,
      metalness: 0.05
    });
    this.soilMat = new THREE.MeshStandardMaterial({
      color: 0x3d3024,
      roughness: 0.95,
      metalness: 0.02
    });

    // 4. Aluminum door frames, louvers & canopy structural frame
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.35,
      metalness: 0.65
    });

    // 5. Door materials - Modern architectural gray (cửa và khung cửa màu xám hoàn toàn theo yêu cầu)
    this.doorMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8, // Cánh cửa màu xám sáng rõ rệt (#d4d4d8 - zinc gray, nổi bật cả trong bóng râm)
      roughness: 0.38,
      metalness: 0.20
    });
    this.doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8, // Khung cửa màu xám trung tính (#94a3b8) đồng bộ xám
      roughness: 0.40,
      metalness: 0.25
    });

    // Thùng rác phân loại ngoài trời - Eco Green (màu xanh lá theo yêu cầu mới của user)
    this.trashBinMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a, // Xanh lá cây môi trường sắc nét (#16a34a)
      roughness: 0.35,
      metalness: 0.15
    });

    // 5b. Vents & HVAC - Architectural gray (cống / ô thông gió và hộp kỹ thuật thông gió màu xám theo yêu cầu)
    this.ventFrameMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8, // Khung viền xám nhôm (#94a3b8)
      roughness: 0.40,
      metalness: 0.30
    });
    this.ventBladeMat = new THREE.MeshStandardMaterial({
      color: 0xc8cbd0, // Nan chớp thông gió xám sáng (#c8cbd0)
      roughness: 0.35,
      metalness: 0.35
    });
    this.ventBackPlateMat = new THREE.MeshStandardMaterial({
      color: 0x64748b, // Tấm nền âm màu xám trầm (#64748b)
      roughness: 0.85,
      metalness: 0.10
    });
    this.hvacMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8, // Hộp kỹ thuật / điều hòa thông gió trên mái màu xám (#94a3b8)
      roughness: 0.45,
      metalness: 0.30
    });

    // 5c. Thảm nền cỏ sẫm đồng bộ với các bãi cỏ khác trong bãi xe
    const grassTex = TextureGenerator.createGrassTexture(512, 512);
    grassTex.repeat.set(6, 2);

    this.grassTurfMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorGrass || 0x2e6024,
      map: grassTex,
      roughness: 0.82,
      metalness: 0.04
    });

    // 6. Frosted privacy glass transom windows & canopy glass
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.75,
      roughness: 0.35,
      depthWrite: false
    });
    this.canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.65,
      roughness: 0.2,
      depthWrite: false
    });

    // 7. Polished stainless steel (handles, kick plates, tension rods, vents, downspout, faucet)
    this.stainlessMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.18
    });

    // 8. Exterior vanity counter materials
    this.vanityQuartzMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.25,
      metalness: 0.05
    });
    this.mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.95,
      roughness: 0.05
    });

    // 9. Multi-tone organic realistic foliage (no plain blocks)
    this.foliageDeepMat = new THREE.MeshStandardMaterial({
      color: 0x1c441f,
      roughness: 0.82,
      metalness: 0.02,
      flatShading: true
    });
    this.foliageMidMat = new THREE.MeshStandardMaterial({
      color: 0x2e6b2a,
      roughness: 0.78,
      metalness: 0.03,
      flatShading: true
    });
    this.foliageSunlitMat = new THREE.MeshStandardMaterial({
      color: 0x4d9444,
      roughness: 0.72,
      metalness: 0.04,
      flatShading: true
    });
    this.flowerPinkMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.65,
      flatShading: true
    });
    this.flowerYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.65,
      flatShading: true
    });
    this.barkMat = new THREE.MeshStandardMaterial({
      color: 0x3e2c1e,
      roughness: 0.88,
      metalness: 0.04
    });

    // 10. Lighting materials
    this.sconceLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4e6,
      emissiveIntensity: 0.85,
      roughness: 0.1
    });
    this.canopyLedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffedd5,
      emissiveIntensity: 0.9,
      roughness: 0.1
    });
    this.bollardGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xff922b,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    this.bollardBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.3
    });
    this.statusGreenMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.9
    });

    // 11. Signboard materials
    this.signBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    this.menSignMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    this.womenSignMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    this.wheelchairSignMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  }

  /**
   * Builds both restroom buildings on West and East flanks
   * @returns {THREE.Group}
   */
  buildRestrooms() {
    const group = new THREE.Group();
    group.name = 'restrooms_system';

    // West Restroom (facing East towards central cross-aisle: rotY = 0)
    const westRestroom = this.createRestroomBuilding(-44.5, 0.0, 0);
    westRestroom.name = 'restroom_west';
    group.add(westRestroom);

    // East Restroom (facing West towards central cross-aisle: rotY = Math.PI)
    const eastRestroom = this.createRestroomBuilding(44.5, 0.0, Math.PI);
    eastRestroom.name = 'restroom_east';
    group.add(eastRestroom);

    return group;
  }

  /**
   * Creates a single modular restroom facility
   * @param {number} x - Center X
   * @param {number} z - Center Z
   * @param {number} rotY - Rotation Y in radians
   */
  createRestroomBuilding(x, z, rotY = 0) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bW = 4.8; // Width along X
    const bD = 7.4; // Depth along Z
    const bH = 3.5; // Building height

    // 1. Concrete foundation: footprint under building + front entrance walkway only
    // A. Direct footprint under building mass
    const bldgFoundationGeo = new THREE.BoxGeometry(bW, 0.16, bD);
    const bldgFoundation = new THREE.Mesh(bldgFoundationGeo, this.plinthMat);
    bldgFoundation.position.set(0, 0.08, 0);
    group.add(bldgFoundation);

    // B. Front entrance walkway apron ONLY (gạch trắng chỉ nằm ở mặt trước cho lối đi, KHÔNG lan sang phần cỏ)
    const walkwayW = 1.05;
    const walkwayGeo = new THREE.BoxGeometry(walkwayW, 0.16, bD);
    const walkway = new THREE.Mesh(walkwayGeo, this.plinthMat);
    walkway.position.set(bW / 2 + walkwayW / 2, 0.08, 0);
    walkway.receiveShadow = true;
    group.add(walkway);

    // 2. Main building rectangular mass with running-bond architectural brick facade
    const wallGeo = new THREE.BoxGeometry(bW, bH, bD);
    const wallMaterials = [
      this.brickMatSide,    // +X (Front facade facing stalls)
      this.brickMatSide,    // -X (Rear facade facing outer fence)
      this.roofDeckMat,     // +Y (Top roof)
      this.plinthMat,       // -Y (Bottom)
      this.brickMatFront,   // +Z (North side)
      this.brickMatFront    // -Z (South side)
    ];
    const wall = new THREE.Mesh(wallGeo, wallMaterials);
    wall.position.set(0, bH / 2 + 0.16, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Architectural dark base plinth band course (segmented to NEVER cut through doorways)
    const baseBandH = 0.44;
    const baseBandY = baseBandH / 2 + 0.16;
    const baseBandThick = 0.04;

    // Rear wall (-X) base course
    const baseRear = new THREE.Mesh(
      new THREE.BoxGeometry(baseBandThick, baseBandH, bD + 0.04),
      this.brickMatBase
    );
    baseRear.position.set(-bW / 2 - baseBandThick / 2, baseBandY, 0);
    baseRear.castShadow = true;
    baseRear.receiveShadow = true;
    group.add(baseRear);

    // North wall (-Z) base course
    const baseNorth = new THREE.Mesh(
      new THREE.BoxGeometry(bW + 0.04, baseBandH, baseBandThick),
      this.brickMatBase
    );
    baseNorth.position.set(0, baseBandY, -bD / 2 - baseBandThick / 2);
    baseNorth.castShadow = true;
    baseNorth.receiveShadow = true;
    group.add(baseNorth);

    // South wall (+Z) base course
    const baseSouth = new THREE.Mesh(
      new THREE.BoxGeometry(bW + 0.04, baseBandH, baseBandThick),
      this.brickMatBase
    );
    baseSouth.position.set(0, baseBandY, bD / 2 + baseBandThick / 2);
    baseSouth.castShadow = true;
    baseSouth.receiveShadow = true;
    group.add(baseSouth);

    // Front facade (+X) segments - Leaves doorway clear at Z = -1.8 and Z = 1.8 (width 1.1)
    // 1. South corner: Z = 3.10, length 1.20
    const baseFrontSouth = new THREE.Mesh(
      new THREE.BoxGeometry(baseBandThick, baseBandH, 1.20),
      this.brickMatBase
    );
    baseFrontSouth.position.set(bW / 2 + baseBandThick / 2, baseBandY, 3.10);
    baseFrontSouth.castShadow = true;
    baseFrontSouth.receiveShadow = true;
    group.add(baseFrontSouth);

    // 2. Center divider between doors: Z = 0, length 2.20
    const baseFrontCenter = new THREE.Mesh(
      new THREE.BoxGeometry(baseBandThick, baseBandH, 2.20),
      this.brickMatBase
    );
    baseFrontCenter.position.set(bW / 2 + baseBandThick / 2, baseBandY, 0);
    baseFrontCenter.castShadow = true;
    baseFrontCenter.receiveShadow = true;
    group.add(baseFrontCenter);

    // 3. North corner: Z = -3.10, length 1.20
    const baseFrontNorth = new THREE.Mesh(
      new THREE.BoxGeometry(baseBandThick, baseBandH, 1.20),
      this.brickMatBase
    );
    baseFrontNorth.position.set(bW / 2 + baseBandThick / 2, baseBandY, -3.10);
    baseFrontNorth.castShadow = true;
    baseFrontNorth.receiveShadow = true;
    group.add(baseFrontNorth);

    // 3. Synchronized Architectural Roof Parapet & Coping Cap (Matches Wall Tone)
    // Overhanging coping stone cap running along the top of the brick parapet
    const copingGeo = new THREE.BoxGeometry(bW + 0.16, 0.12, bD + 0.16);
    const coping = new THREE.Mesh(copingGeo, this.copingMat);
    coping.position.set(0, bH + 0.16 + 0.06, 0);
    coping.castShadow = true;
    coping.receiveShadow = true;
    group.add(coping);

    // Interior recessed gravel/epoxy membrane roof deck
    const roofDeckGeo = new THREE.PlaneGeometry(bW - 0.2, bD - 0.2);
    roofDeckGeo.rotateX(-Math.PI / 2);
    const roofDeck = new THREE.Mesh(roofDeckGeo, this.roofDeckMat);
    roofDeck.position.set(0, bH + 0.16 - 0.01, 0);
    roofDeck.receiveShadow = true;
    group.add(roofDeck);

    // Rooftop equipment (mushroom exhaust cowls, HVAC compressor & downspout)
    this._addRooftopDetails(group, bW, bD, bH);

    // 4. Front entrance facade facing +X (towards the parking aisle)
    const frontX = bW / 2 + 0.01;

    // A. Entrance Doors (Men & Women) - Cửa & khung cửa là màu xám hoàn toàn theo yêu cầu
    const doorW = 1.1;
    const doorH = 2.25;
    const doorPositionsZ = [-1.8, 1.8]; // Men at -1.8, Women at +1.8

    doorPositionsZ.forEach((dz, idx) => {
      // Architectural stone lintel beam above door
      const lintelGeo = new THREE.BoxGeometry(0.12, 0.16, doorW + 0.26);
      const lintel = new THREE.Mesh(lintelGeo, this.lintelMat);
      lintel.position.set(frontX + 0.02, doorH + 0.16 + 0.08, dz);
      lintel.castShadow = true;
      group.add(lintel);

      // Outer door frame (Khung cửa màu xám đồng bộ)
      const frameGeo = new THREE.BoxGeometry(0.08, doorH + 0.06, doorW + 0.08);
      const frame = new THREE.Mesh(frameGeo, this.doorFrameMat);
      frame.position.set(frontX + 0.015, doorH / 2 + 0.16, dz);
      group.add(frame);

      // Door leaf (Cánh cửa màu xám sáng)
      const leafGeo = new THREE.BoxGeometry(0.04, doorH, doorW);
      const leaf = new THREE.Mesh(leafGeo, this.doorMat);
      leaf.position.set(frontX + 0.03, doorH / 2 + 0.16, dz);
      group.add(leaf);

      // Stainless steel kick plate across the bottom of the door
      const kickPlateGeo = new THREE.BoxGeometry(0.046, 0.28, doorW - 0.04);
      const kickPlate = new THREE.Mesh(kickPlateGeo, this.stainlessMat);
      kickPlate.position.set(frontX + 0.035, 0.14 + 0.16, dz);
      group.add(kickPlate);

      // Long vertical tubular stainless steel door handle
      const handleGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.70, 8);
      const handle = new THREE.Mesh(handleGeo, this.stainlessMat);
      handle.position.set(frontX + 0.075, 1.05 + 0.16, dz + (idx === 0 ? 0.38 : -0.38));
      group.add(handle);

      // Green LED status indicator above door (Available)
      const indicatorGeo = new THREE.SphereGeometry(0.025, 8, 8);
      const indicator = new THREE.Mesh(indicatorGeo, this.statusGreenMat);
      indicator.position.set(frontX + 0.06, doorH + 0.16 + 0.02, dz);
      group.add(indicator);

      // Exterior sconce downlight above door
      const sconceGeo = new THREE.BoxGeometry(0.24, 0.08, 0.18);
      const sconce = new THREE.Mesh(sconceGeo, this.frameMat);
      sconce.position.set(frontX + 0.14, doorH + 0.52, dz);
      group.add(sconce);

      const lampGeo = new THREE.BoxGeometry(0.18, 0.03, 0.12);
      const lamp = new THREE.Mesh(lampGeo, this.sconceLightMat);
      lamp.position.set(frontX + 0.14, doorH + 0.47, dz);
      group.add(lamp);
    });

    // B. Cantilevered Glass & Steel Entrance Canopy
    this._addEntranceCanopy(group, frontX, doorH);

    // C. Architectural High Ventilation Louver Grilles (2 vents above doors, no overlap/z-fighting)
    // Cống / ô thông gió đồng bộ màu xám theo yêu cầu
    [-1.8, 1.8].forEach((wz) => {
      const ventY = 2.95 + 0.16;

      // Recessed gray backing plate
      const backPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.44, 0.84),
        this.ventBackPlateMat
      );
      backPlate.position.set(frontX + 0.015, ventY, wz);
      group.add(backPlate);

      // Architectural aluminum perimeter frame in neutral gray
      const ventFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.48, 0.88),
        this.ventFrameMat
      );
      ventFrame.position.set(frontX + 0.025, ventY, wz);
      group.add(ventFrame);

      // Horizontal louver blades in light architectural gray (angled downwards)
      for (let l = -0.16; l <= 0.16; l += 0.08) {
        const louver = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.016, 0.80),
          this.ventBladeMat
        );
        louver.position.set(frontX + 0.045, ventY + l, wz);
        louver.rotation.z = 0.30;
        group.add(louver);
      }
    });

    // D. Wall Signboard: Chỉ hiển thị "WC" (không hiển thị WC - RESTROOM theo yêu cầu)
    const headerPlaqueGeo = new THREE.BoxGeometry(0.05, 0.44, 1.30);
    const headerPlaque = new THREE.Mesh(headerPlaqueGeo, this.signBgMat);
    headerPlaque.position.set(frontX + 0.03, 3.25, 0);
    group.add(headerPlaque);

    // Standoff stainless bolts at 4 corners
    [[-0.55, 3.38], [0.55, 3.38], [-0.55, 3.12], [0.55, 3.12]].forEach(([sz, sy]) => {
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.05, 8),
        this.stainlessMat
      );
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(frontX + 0.055, sy, sz);
      group.add(bolt);
    });

    // "WC" text plate (Canvas texture with polygonOffset to prevent z-fighting)
    const textCanvas = document.createElement('canvas');
    textCanvas.width = 512;
    textCanvas.height = 180;
    const ctx = textCanvas.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 180);

    // Subtle cyan decorative border
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 168);

    // Only "WC" centered clearly
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 96px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WC', 256, 90);

    const textTex = new THREE.CanvasTexture(textCanvas);
    textTex.colorSpace = THREE.SRGBColorSpace;
    const textMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.20, 0.40),
      new THREE.MeshBasicMaterial({
        map: textTex,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      })
    );
    textMesh.rotation.y = Math.PI / 2;
    textMesh.position.set(frontX + 0.065, 3.25, 0);
    group.add(textMesh);

    // D2. Biển báo phân biệt Nam / Nữ theo chuẩn quốc tế (Bỏ hoàn toàn các khối ô màu hồng, xanh lá, xanh dương)
    const signTexMen = this._createMenSignTexture();
    const signTexWomen = this._createWomenSignTexture();

    const signPlaqueGeo = new THREE.BoxGeometry(0.02, 0.44, 0.35);
    const signFaceGeo = new THREE.PlaneGeometry(0.35, 0.44);

    // 1. Biển báo Nam (Biểu tượng người Nam + chữ NAM / MEN) cạnh cửa Nam (dz = -1.8)
    const menSignGroup = new THREE.Group();
    menSignGroup.position.set(frontX + 0.02, 1.85, -1.05);

    const menBacking = new THREE.Mesh(signPlaqueGeo, this.frameMat);
    menSignGroup.add(menBacking);

    const menFaceMesh = new THREE.Mesh(
      signFaceGeo,
      new THREE.MeshBasicMaterial({
        map: signTexMen,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      })
    );
    menFaceMesh.rotation.y = Math.PI / 2;
    menFaceMesh.position.x = 0.012;
    menSignGroup.add(menFaceMesh);
    group.add(menSignGroup);

    // 2. Biển báo Nữ (Biểu tượng người Nữ + chữ NỮ / WOMEN) cạnh cửa Nữ (dz = 1.8)
    const womenSignGroup = new THREE.Group();
    womenSignGroup.position.set(frontX + 0.02, 1.85, 1.05);

    const womenBacking = new THREE.Mesh(signPlaqueGeo, this.frameMat);
    womenSignGroup.add(womenBacking);

    const womenFaceMesh = new THREE.Mesh(
      signFaceGeo,
      new THREE.MeshBasicMaterial({
        map: signTexWomen,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      })
    );
    womenFaceMesh.rotation.y = Math.PI / 2;
    womenFaceMesh.position.x = 0.012;
    womenSignGroup.add(womenFaceMesh);
    group.add(womenSignGroup);

    // E. Outdoor Hygiene Vanity Station (Center between doors)
    this._addOutdoorVanityStation(group, frontX);

    // F. Commercial Waste & Recycling Dual Station
    this._addRecyclingStation(group, frontX);

    // 5. Realistic Organic Perimeter Landscaping (Replaces Plain Boxes)
    this._addOrganicPerimeterLandscape(group, bW, bD);

    return group;
  }

  /**
   * Modern Cantilevered Entrance Canopy with stainless steel tension rods
   */
  _addEntranceCanopy(group, frontX, doorH) {
    const canopyW = 0.85; // Depth outward along X
    const canopyL = 5.2;  // Length along Z
    const canopyY = doorH + 0.16 + 0.22;

    // A. Glass roof slab
    const glassGeo = new THREE.BoxGeometry(canopyW, 0.04, canopyL);
    const glassMesh = new THREE.Mesh(glassGeo, this.canopyGlassMat);
    glassMesh.position.set(frontX + canopyW / 2, canopyY, 0);
    group.add(glassMesh);

    // B. Anthracite aluminum perimeter edge trim
    const trimGeo = new THREE.BoxGeometry(canopyW + 0.04, 0.06, canopyL + 0.04);
    const trim = new THREE.Mesh(trimGeo, this.frameMat);
    trim.position.set(frontX + canopyW / 2, canopyY, 0);
    group.add(trim);

    // C. Stainless steel diagonal tension tie rods (thanh giằng chịu lực)
    [-2.2, 0, 2.2].forEach((rz) => {
      const rodH = 0.95;
      const rodLen = Math.hypot(canopyW * 0.85, rodH);
      const rodGeo = new THREE.CylinderGeometry(0.014, 0.014, rodLen, 8);
      const rod = new THREE.Mesh(rodGeo, this.stainlessMat);
      // Position midpoint between canopy outer edge and high wall mount
      rod.position.set(frontX + (canopyW * 0.85) / 2, canopyY + rodH / 2, rz);
      rod.rotation.z = Math.atan2(canopyW * 0.85, rodH);
      group.add(rod);

      // Wall mounting clevis bracket
      const bracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.08, 0.06),
        this.frameMat
      );
      bracket.position.set(frontX + 0.02, canopyY + rodH, rz);
      group.add(bracket);
    });

    // D. Underside recessed warm LED light strip
    const ledGeo = new THREE.BoxGeometry(0.06, 0.02, canopyL - 0.4);
    const ledMesh = new THREE.Mesh(ledGeo, this.canopyLedMat);
    ledMesh.position.set(frontX + canopyW * 0.5, canopyY - 0.03, 0);
    group.add(ledMesh);
  }

  /**
   * Rooftop mechanical details: mushroom vents, HVAC condenser, downspout
   */
  _addRooftopDetails(group, bW, bD, bH) {
    const roofY = bH + 0.16;

    // A. Stainless steel mushroom ventilation cowls (chụp nấm thông gió)
    [-1.8, 1.8].forEach((vz) => {
      const stemGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.45, 12);
      const stem = new THREE.Mesh(stemGeo, this.stainlessMat);
      stem.position.set(-0.6, roofY + 0.22, vz);
      group.add(stem);

      const capGeo = new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, this.stainlessMat);
      cap.position.set(-0.6, roofY + 0.45, vz);
      group.add(cap);
    });

    // B. Modern slim HVAC outdoor condenser unit (hộp kỹ thuật thông gió màu xám)
    const hvacGeo = new THREE.BoxGeometry(1.1, 0.65, 0.85);
    const hvac = new THREE.Mesh(hvacGeo, this.hvacMat);
    hvac.position.set(-0.8, roofY + 0.33, 0);
    hvac.castShadow = true;
    group.add(hvac);

    // C. Rainwater downspout pipe running down rear wall
    const pipeGeo = new THREE.CylinderGeometry(0.04, 0.04, bH + 0.1, 10);
    const pipe = new THREE.Mesh(pipeGeo, this.stainlessMat);
    pipe.position.set(-bW / 2 - 0.05, (bH + 0.1) / 2 + 0.16, bD / 2 - 0.3);
    group.add(pipe);

    // Downspout wall brackets
    [0.8, 2.0, 3.2].forEach((by) => {
      const bracket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10),
        this.frameMat
      );
      bracket.position.set(-bW / 2 - 0.05, by, bD / 2 - 0.3);
      group.add(bracket);
    });
  }

  /**
   * Outdoor Vanity Station with stone counter, undermount sink, chrome faucet & mirror
   */
  _addOutdoorVanityStation(group, frontX) {
    const counterY = 0.88;

    // Engineered stone vanity counter
    const counterGeo = new THREE.BoxGeometry(0.52, 0.10, 1.15);
    const counter = new THREE.Mesh(counterGeo, this.vanityQuartzMat);
    counter.position.set(frontX + 0.26, counterY, 0);
    counter.castShadow = true;
    group.add(counter);

    // Wall-mount black steel cantilever brackets under counter
    [-0.45, 0.45].forEach((bz) => {
      const bracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.04, 0.04),
        this.frameMat
      );
      bracket.position.set(frontX + 0.24, counterY - 0.08, bz);
      group.add(bracket);
    });

    // Undermount ceramic wash basin
    const basinGeo = new THREE.BoxGeometry(0.38, 0.16, 0.65);
    const basinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
    const basin = new THREE.Mesh(basinGeo, basinMat);
    basin.position.set(frontX + 0.26, counterY - 0.04, 0);
    group.add(basin);

    // Gooseneck touchless sensor faucet
    const faucetStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8),
      this.stainlessMat
    );
    faucetStem.position.set(frontX + 0.10, counterY + 0.18, 0);
    group.add(faucetStem);

    const faucetSpout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8),
      this.stainlessMat
    );
    faucetSpout.rotation.z = Math.PI / 3;
    faucetSpout.position.set(frontX + 0.17, counterY + 0.30, 0);
    group.add(faucetSpout);

    // Backlit vanity mirror panel
    const mirrorGeo = new THREE.PlaneGeometry(0.85, 0.75);
    const mirror = new THREE.Mesh(mirrorGeo, this.mirrorMat);
    mirror.rotation.y = Math.PI / 2;
    mirror.position.set(frontX + 0.036, 1.62, 0);
    group.add(mirror);

    const mirrorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.79, 0.89),
      this.frameMat
    );
    mirrorFrame.position.set(frontX + 0.02, 1.62, 0);
    group.add(mirrorFrame);
  }

  /**
   * Commercial Dual-Stream Recycling & Trash Station - Ocean Blue (màu xanh nước biển)
   */
  _addRecyclingStation(group, frontX) {
    const binW = 0.42;
    const binH = 0.78;
    const binD = 0.82;
    const binY = binH / 2 + 0.16;
    const binZ = 2.85;

    // Thân thùng rác màu xanh nước biển theo yêu cầu của user
    const binGeo = new THREE.BoxGeometry(binW, binH, binD);
    const binMesh = new THREE.Mesh(binGeo, this.trashBinMat);
    binMesh.position.set(frontX + 0.32, binY, binZ);
    binMesh.castShadow = true;
    binMesh.receiveShadow = true;
    group.add(binMesh);

    // Chân đế lùi màu than
    const baseGeo = new THREE.BoxGeometry(binW + 0.02, 0.06, binD + 0.02);
    const baseMesh = new THREE.Mesh(baseGeo, this.frameMat);
    baseMesh.position.set(frontX + 0.32, 0.03 + 0.16, binZ);
    group.add(baseMesh);

    // Nắp thùng rác bằng inox không gỉ sáng bóng
    const lidGeo = new THREE.BoxGeometry(binW + 0.04, 0.06, binD + 0.04);
    const lid = new THREE.Mesh(lidGeo, this.stainlessMat);
    lid.position.set(frontX + 0.32, binH + 0.16 + 0.03, binZ);
    lid.castShadow = true;
    group.add(lid);

    // Khe nhét rác đôi (phân loại rác tái chế & rác hữu cơ)
    [-0.20, 0.20].forEach((az) => {
      const aperture = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.02, 0.26),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      aperture.position.set(frontX + 0.32, binH + 0.16 + 0.062, binZ + az);
      group.add(aperture);
    });
  }

  /**
   * Realistic Perimeter Grass Landscaping (NO TREES, REALISTIC GRASS BLADES)
   * - Bồn bo viền đá granite
   * - Thảm nền cỏ xanh tươi
   * - Các cọng cỏ 3D vươn thẳng / chỉa lên như thật với độ cong và chuyển sắc tự nhiên
   * - Không có cây / Không có khối bụi tròn
   * - Đèn nấm sân vườn năng lượng mặt trời tinh tế
   */
  _addOrganicPerimeterLandscape(group, bW, bD) {
    const curbW = 0.14;
    const curbH = 0.18;
    const planterOffset = 0.95;
    const walkwayW = 1.05;

    const frontX = bW / 2 + walkwayW;      // 3.45 (mặt trước lối đi apron)
    const rearX = -bW / 2 - planterOffset; // -3.35 (mặt sau bồn viền)
    const totalSideLen = frontX - rearX;    // 6.80m
    const sideCenterX = (frontX + rearX) / 2; // 0.05m

    // 1. Concrete planter curb framing North, South, Rear walls & front return corners
    // North outer curb
    const curbN = new THREE.Mesh(
      new THREE.BoxGeometry(totalSideLen, curbH, curbW),
      this.curbMat
    );
    curbN.position.set(sideCenterX, curbH / 2, -bD / 2 - planterOffset);
    group.add(curbN);

    // South outer curb
    const curbS = new THREE.Mesh(
      new THREE.BoxGeometry(totalSideLen, curbH, curbW),
      this.curbMat
    );
    curbS.position.set(sideCenterX, curbH / 2, bD / 2 + planterOffset);
    group.add(curbS);

    // Rear outer curb
    const curbR = new THREE.Mesh(
      new THREE.BoxGeometry(curbW, curbH, bD + planterOffset * 2),
      this.curbMat
    );
    curbR.position.set(rearX, curbH / 2, 0);
    group.add(curbR);

    // Front return curbs (khép kín bồn cây nối vào mép ngoài lối đi gạch)
    const curbNFront = new THREE.Mesh(
      new THREE.BoxGeometry(curbW, curbH, planterOffset),
      this.curbMat
    );
    curbNFront.position.set(frontX - curbW / 2, curbH / 2, -bD / 2 - planterOffset / 2);
    group.add(curbNFront);

    const curbSFront = new THREE.Mesh(
      new THREE.BoxGeometry(curbW, curbH, planterOffset),
      this.curbMat
    );
    curbSFront.position.set(frontX - curbW / 2, curbH / 2, bD / 2 + planterOffset / 2);
    group.add(curbSFront);

    // 2. Lush green grass turf base beds (Thảm cỏ xanh trải đều toàn bộ, phủ kín 2 góc phía trước)
    const turfH = 0.16;
    const turfY = turfH / 2;
    const turfSideLen = totalSideLen - curbW; // 6.66m

    // North turf bed (chạy dọc từ sau ra hết góc trước cạnh lối đi)
    const turfN = new THREE.Mesh(
      new THREE.BoxGeometry(turfSideLen, turfH, planterOffset - 0.04),
      this.grassTurfMat
    );
    turfN.position.set(sideCenterX, turfY, -bD / 2 - planterOffset / 2);
    turfN.receiveShadow = true;
    group.add(turfN);

    // South turf bed (chạy dọc từ sau ra hết góc trước cạnh lối đi)
    const turfS = new THREE.Mesh(
      new THREE.BoxGeometry(turfSideLen, turfH, planterOffset - 0.04),
      this.grassTurfMat
    );
    turfS.position.set(sideCenterX, turfY, bD / 2 + planterOffset / 2);
    turfS.receiveShadow = true;
    group.add(turfS);

    // Rear turf bed
    const turfR = new THREE.Mesh(
      new THREE.BoxGeometry(planterOffset - 0.04, turfH, bD),
      this.grassTurfMat
    );
    turfR.position.set(rearX + planterOffset / 2, turfY, 0);
    turfR.receiveShadow = true;
    group.add(turfR);



    // 4. Low Solar Garden Bollard Lights with Warm Glow (đặt tại các góc bồn hoa)
    this._addGardenBollard(group, frontX - 0.32, -bD / 2 - planterOffset / 2);
    this._addGardenBollard(group, rearX + 0.32, -bD / 2 - planterOffset / 2);
    this._addGardenBollard(group, rearX + 0.32, bD / 2 + planterOffset / 2);
    this._addGardenBollard(group, frontX - 0.32, bD / 2 + planterOffset / 2);
  }



  /**
   * Low solar landscape bollard light
   */
  _addGardenBollard(group, x, z) {
    const bollardH = 0.45;

    // Dark metal post body
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, bollardH, 8);
    const post = new THREE.Mesh(postGeo, this.bollardBodyMat);
    post.position.set(x, bollardH / 2 + 0.14, z);
    post.castShadow = true;
    group.add(post);

    // Warm glowing acrylic lens top
    const lensGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.08, 8);
    const lens = new THREE.Mesh(lensGeo, this.bollardGlowMat);
    lens.position.set(x, bollardH + 0.14 - 0.04, z);
    group.add(lens);
  }

  /**
   * Biểu tượng Nam (Men Restroom Signboard - ISO Standard Pictogram)
   */
  _createMenSignTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    // Nền biển màu xanh than tối sang trọng
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 320);

    // Viền bo kim loại
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 308);

    // Biểu tượng người Nam màu trắng tinh
    ctx.fillStyle = '#ffffff';

    // Đầu
    ctx.beginPath();
    ctx.arc(128, 62, 20, 0, Math.PI * 2);
    ctx.fill();

    // Thân và vai thẳng
    ctx.beginPath();
    ctx.roundRect(92, 90, 72, 75, [8, 8, 4, 4]);
    ctx.fill();

    // Chân trái
    ctx.beginPath();
    ctx.roundRect(96, 170, 30, 65, [2, 2, 6, 6]);
    ctx.fill();

    // Chân phải
    ctx.beginPath();
    ctx.roundRect(130, 170, 30, 65, [2, 2, 6, 6]);
    ctx.fill();

    // Chữ chú thích NAM / MEN
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px "Be Vietnam Pro", sans-serif';
    ctx.fillText('NAM', 128, 262);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px "Be Vietnam Pro", sans-serif';
    ctx.fillText('MEN', 128, 292);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Biểu tượng Nữ (Women Restroom Signboard - ISO Standard Pictogram)
   */
  _createWomenSignTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    // Nền biển màu xanh than tối sang trọng
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 320);

    // Viền bo kim loại
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 308);

    // Biểu tượng người Nữ màu trắng tinh
    ctx.fillStyle = '#ffffff';

    // Đầu
    ctx.beginPath();
    ctx.arc(128, 62, 20, 0, Math.PI * 2);
    ctx.fill();

    // Vai
    ctx.beginPath();
    ctx.roundRect(104, 90, 48, 24, 4);
    ctx.fill();

    // Váy xòe đặc trưng
    ctx.beginPath();
    ctx.moveTo(110, 110);
    ctx.lineTo(146, 110);
    ctx.lineTo(176, 172);
    ctx.lineTo(80, 172);
    ctx.closePath();
    ctx.fill();

    // Chân trái
    ctx.beginPath();
    ctx.roundRect(100, 175, 24, 60, [2, 2, 6, 6]);
    ctx.fill();

    // Chân phải
    ctx.beginPath();
    ctx.roundRect(132, 175, 24, 60, [2, 2, 6, 6]);
    ctx.fill();

    // Chữ chú thích NỮ / WOMEN
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px "Be Vietnam Pro", sans-serif';
    ctx.fillText('NỮ', 128, 262);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px "Be Vietnam Pro", sans-serif';
    ctx.fillText('WOMEN', 128, 292);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
