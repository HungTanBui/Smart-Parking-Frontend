import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * OutdoorGateBuilder - Check-in & Check-out Entrance/Exit Plaza
 * Modeled after User Reference Photo 1 & Photo 2:
 * - 2 Separate guard booths positioned on the outer flanks:
 *   - West booth: Inbound with illuminated "XIN CHÀO / WELCOME" (green LED)
 *   - East booth: Outbound with illuminated "CẢM ƠN / THANK YOU" (red LED)
 * - Central divider island with beveled concrete curb, manicured grass,
 *   reflective orange/white delineator post, and ANPR cameras + RFID card terminals
 * - Dual automated barriers:
 *   - Inbound: Yellow cabinet + Red/White striped boom arm
 *   - Outbound: Yellow cabinet + Yellow/Black striped boom arm (matches Photo 1!)
 * - High-visibility pavement typography: "VÀO / IN" and "RA / OUT"
 * - Segmented yellow/black rubber speed ramps across each lane
 * - Flanking pedestrian sidewalks with gray stone pavers, yellow tactile paving,
 *   blue "P" parking sign, and circular traffic clearance limit signs.
 */
export class OutdoorGateBuilder {
  constructor(materials) {
    this.materials = materials;
    this._initGateMaterials();
  }

  _initGateMaterials() {
    // 1. Guard booth dark slate body & frame
    this.boothBodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorBoothBody || 0x475569,
      roughness: 0.45,
      metalness: 0.35
    });

    // 2. Guard booth teal hipped roof (matches canopies)
    this.boothTealRoofMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorBoothRoof || 0x6d989a,
      roughness: 0.35,
      metalness: 0.28
    });

    // 3. Beveled concrete curb
    this.curbMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCurb || 0xd2d6dc,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 1.5
    });

    // 4. Yellow industrial barrier cabinet
    this.barrierYellowCabinetMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorBarrierCabinet || 0xeab308,
      roughness: 0.35,
      metalness: 0.25
    });

    // 5. Dark ANPR & terminal posts
    this.pillarDarkMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorPillarDark || 0x334155,
      roughness: 0.4,
      metalness: 0.6
    });

    // 6. Orange reflective delineator bollard
    this.delineatorOrangeMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorConeOrange || 0xea580c,
      roughness: 0.35,
      metalness: 0.15
    });

    this.delineatorWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.1
    });

    // 7. Gray stone pavers on sidewalk
    this.sidewalkPaverMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorSidewalkPaver || 0x94a3b8,
      roughness: 0.78,
      metalness: 0.04
    });

    // 8. Yellow tactile pavers for visually impaired
    this.tactileYellowMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorTactileYellow || 0xeab308,
      roughness: 0.65,
      metalness: 0.12
    });

    // 9. Speed bumps
    this.speedBumpYellowMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorSpeedBumpYellow || 0xfacc15,
      roughness: 0.5,
      metalness: 0.1
    });

    this.speedBumpBlackMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorSpeedBumpBlack || 0x18181b,
      roughness: 0.6,
      metalness: 0.1
    });

    // 10. White pavement marking
    this.whiteRoadMat = new THREE.MeshBasicMaterial({
      color: COLORS.outdoorMarkingWhite || 0xf8fafc,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

  }

  /**
   * Builds the entire South Gate Plaza
   * @param {Object} gatesConfig
   * @returns {THREE.Group}
   */
  buildOutdoorGates(gatesConfig) {
    const group = new THREE.Group();
    group.name = 'aerial_gate_plaza_system';

    const inX = -7.4;
    const outX = 7.4;
    const gateZ = 52.0;

    // 1. Inbound Guard Booth (West side) - "XIN CHÀO / WELCOME"
    const inBooth = this._createRealisticGuardBooth(inX, gateZ, 'inbound');
    group.add(inBooth);

    // 2. Outbound Guard Booth (East side) - "CẢM ƠN / THANK YOU"
    const outBooth = this._createRealisticGuardBooth(outX, gateZ, 'outbound');
    group.add(outBooth);

    // 3. Central Divider Island with grass, delineator post, and ANPR cameras
    const centerIsland = this._createCentralDividerIsland(0, 52.8, 12.0, 1.8);
    group.add(centerIsland);

    // 4. Automated Barrier Gates
    // Inbound: Red & White barrier arm (extending from X = -5.8 to X = -1.0)
    const inBarrier = this._createGateBarrier(-5.8, 51.5, 4.8, '+X', 'red-white');
    group.add(inBarrier);

    // Outbound: Yellow & Black barrier arm (extending from X = +5.8 to X = +1.0)
    const outBarrier = this._createGateBarrier(5.8, 51.5, 4.8, '-X', 'yellow-black');
    group.add(outBarrier);

    // 5. Road Markings: "VÀO / IN", "RA / OUT", Arrows, Stop lines & Speed bumps
    const roadMarkings = this._createPlazaRoadMarkings();
    group.add(roadMarkings);

    // 6. Pedestrian Sidewalks Flanking Booths
    const westSidewalk = this._createFlankingSidewalk(-11.2, 53.0, 4.4, 14.0, 'west');
    group.add(westSidewalk);

    const eastSidewalk = this._createFlankingSidewalk(11.2, 53.0, 4.4, 14.0, 'east');
    group.add(eastSidewalk);

    return group;
  }

  /**
   * Modern Guard Booth with slate walls, 360 glass, teal hipped roof,
   * LED roof signboard ("XIN CHÀO" or "CẢM ƠN"), and CCTV cameras
   */
  _createRealisticGuardBooth(x, z, type = 'inbound') {
    const group = new THREE.Group();
    const isInbound = type === 'inbound';
    const islandW = 2.8;
    const islandD = 4.4;
    const curbH = 0.22;

    // A. Concrete curb base island with rounded ends
    const baseGeo = new THREE.BoxGeometry(islandW, curbH, islandD);
    const base = new THREE.Mesh(baseGeo, this.curbMat);
    base.position.set(x, curbH / 2, z);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // B. Booth Body
    const boothW = 2.3;
    const boothD = 2.8;
    const boothH = 2.4;
    const bodyY = curbH + boothH / 2;

    // Lower insulated steel wall panels
    const lowerH = 1.0;
    const lowerGeo = new THREE.BoxGeometry(boothW, lowerH, boothD);
    const lower = new THREE.Mesh(lowerGeo, this.boothBodyMat);
    lower.position.set(x, curbH + lowerH / 2, z);
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    // Glass band around 3 sides (Y = 1.0 to 2.2m)
    const glassH = 1.15;
    const glassGeo = new THREE.BoxGeometry(boothW - 0.04, glassH, boothD - 0.04);
    const glass = new THREE.Mesh(glassGeo, this.glassMat);
    glass.position.set(x, curbH + lowerH + glassH / 2, z);
    group.add(glass);

    // Dark window mullions / corner posts
    const cornerW = 0.12;
    const cornerPositions = [
      [-boothW / 2 + cornerW / 2, -boothD / 2 + cornerW / 2],
      [boothW / 2 - cornerW / 2, -boothD / 2 + cornerW / 2],
      [-boothW / 2 + cornerW / 2, boothD / 2 - cornerW / 2],
      [boothW / 2 - cornerW / 2, boothD / 2 - cornerW / 2]
    ];
    cornerPositions.forEach(([cx, cz]) => {
      const postGeo = new THREE.BoxGeometry(cornerW, glassH, cornerW);
      const post = new THREE.Mesh(postGeo, this.pillarDarkMat);
      post.position.set(x + cx, curbH + lowerH + glassH / 2, z + cz);
      group.add(post);
    });

    // Upper fascia header panel
    const headerH = 0.25;
    const headerGeo = new THREE.BoxGeometry(boothW, headerH, boothD);
    const header = new THREE.Mesh(headerGeo, this.boothBodyMat);
    header.position.set(x, curbH + lowerH + glassH + headerH / 2, z);
    group.add(header);

    // C. Overhanging Hipped Teal Roof (matches reference photo)
    const roofBaseW = boothW + 0.7; // 3.0m
    const roofBaseD = boothD + 0.7; // 3.5m
    const roofBaseH = 0.20;
    const roofY = curbH + boothH + roofBaseH / 2;

    const roofBase = new THREE.Mesh(
      new THREE.BoxGeometry(roofBaseW, roofBaseH, roofBaseD),
      this.boothTealRoofMat
    );
    roofBase.position.set(x, roofY, z);
    roofBase.castShadow = true;
    group.add(roofBase);

    // Low pyramidal / hipped roof cap
    const capGeo = new THREE.ConeGeometry(roofBaseW * 0.75, 0.45, 4);
    capGeo.rotateY(Math.PI / 4);
    const cap = new THREE.Mesh(capGeo, this.boothTealRoofMat);
    cap.position.set(x, roofY + 0.1 + 0.22, z);
    cap.scale.set(1.0, 1.0, roofBaseD / roofBaseW);
    cap.castShadow = true;
    group.add(cap);

    // D. Overhead Electronic LED Signboard
    // Inbound: "XIN CHÀO / WELCOME" (Green) | Outbound: "CẢM ƠN / THANK YOU" (Red)
    const line1 = isInbound ? 'XIN CHÀO' : 'CẢM ƠN';
    const line2 = isInbound ? 'WELCOME' : 'THANK YOU';
    const ledColor = isInbound ? '#22c55e' : '#ef4444';

    const signBoardGeo = new THREE.BoxGeometry(2.1, 0.62, 0.14);
    const signBoard = new THREE.Mesh(signBoardGeo, this.pillarDarkMat);
    signBoard.position.set(x, roofY + 0.42, z + roofBaseD / 2 - 0.1);
    signBoard.castShadow = true;
    group.add(signBoard);

    const signTex = this._createLedSignTexture(line1, line2, ledColor);
    const signFaceGeo = new THREE.PlaneGeometry(2.0, 0.54);
    const signFaceMat = new THREE.MeshBasicMaterial({
      map: signTex,
      side: THREE.DoubleSide
    });
    const signFace = new THREE.Mesh(signFaceGeo, signFaceMat);
    signFace.position.set(x, roofY + 0.42, z + roofBaseD / 2 - 0.02);
    group.add(signFace);

    // E. CCTV Security Cameras mounted on the front roof corners
    const camAngles = isInbound ? [0.25, 0.45] : [-0.25, -0.45];
    const camOffsets = [
      { dx: -roofBaseW / 2 + 0.15, dz: roofBaseD / 2 - 0.1 },
      { dx: roofBaseW / 2 - 0.15, dz: roofBaseD / 2 - 0.1 }
    ];
    camOffsets.forEach((co, idx) => {
      const cctv = this._createCctvCamera();
      cctv.position.set(x + co.dx, roofY - 0.05, z + co.dz);
      cctv.rotation.y = camAngles[idx];
      cctv.rotation.x = 0.35; // Tilt downward towards vehicles
      group.add(cctv);
    });

    return group;
  }

  /**
   * Central divider island with beveled concrete curb, grass inlay,
   * ANPR cameras, card tap pedestals, and orange/white reflective delineator post
   */
  _createCentralDividerIsland(x, z, lengthZ = 12.0, widthX = 1.8) {
    const group = new THREE.Group();
    const curbH = 0.22;
    const hw = widthX / 2;
    const hd = lengthZ / 2;
    const r = hw; // Full semicircular rounded ends

    // 1. Beveled curb perimeter using ExtrudeGeometry
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd + r);
    shape.lineTo(-hw, hd - r);
    shape.absarc(0, hd - r, r, Math.PI, 0, true);
    shape.lineTo(hw, -hd + r);
    shape.absarc(0, -hd + r, r, 0, Math.PI, true);

    const extrudeSettings = {
      depth: curbH,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.04
    };

    const curbGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    curbGeo.rotateX(Math.PI / 2);
    const curb = new THREE.Mesh(curbGeo, this.curbMat);
    curb.position.set(x, curbH, z);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);

    // 2. Inner Grass Bed (NO trees, NO bushes - clean flat grass lawn)
    const gr = r - 0.16;
    const ghd = hd - 0.16;
    const grassShape = new THREE.Shape();
    grassShape.moveTo(-gr, -ghd + gr);
    grassShape.lineTo(-gr, ghd - gr);
    grassShape.absarc(0, ghd - gr, gr, Math.PI, 0, true);
    grassShape.lineTo(gr, -ghd + gr);
    grassShape.absarc(0, -ghd + gr, gr, 0, Math.PI, true);

    const grassTex = TextureGenerator.createGrassTexture(256, 256);
    grassTex.repeat.set(1, 4);
    const grassMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorGrass || 0x2e6024,
      map: grassTex,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5
    });

    const grassGeo = new THREE.ShapeGeometry(grassShape);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(grassGeo, grassMat);
    // Elevated above curb bevel so green lawn is clearly visible
    const grassY = curbH + 0.045;
    grass.position.set(x, grassY, z);
    grass.receiveShadow = true;
    group.add(grass);



    // 3. Orange & White Flexible Traffic Delineator Post at outer nose (Z = z + hd - 0.8)
    const delineator = this._createTrafficDelineator();
    delineator.position.set(x, curbH, z + hd - 0.9);
    group.add(delineator);

    // 4. ANPR License Plate Recognition Camera Pillars (2 per side)
    // Inbound facing (West side: X = -hw - 0.05)
    const anprIn1 = this._createAnprCameraPillar(true);
    anprIn1.position.set(x - hw + 0.22, curbH, z + 2.5);
    anprIn1.rotation.y = Math.PI / 6;
    group.add(anprIn1);

    const anprIn2 = this._createAnprCameraPillar(false);
    anprIn2.position.set(x - hw + 0.22, curbH, z - 1.2);
    anprIn2.rotation.y = Math.PI / 8;
    group.add(anprIn2);

    // Card reader pedestal for Inbound
    const cardIn = this._createRfidCardPedestal();
    cardIn.position.set(x - hw + 0.22, curbH, z + 0.8);
    cardIn.rotation.y = Math.PI / 2;
    group.add(cardIn);

    // Outbound facing (East side: X = hw - 0.05)
    const anprOut1 = this._createAnprCameraPillar(true);
    anprOut1.position.set(x + hw - 0.22, curbH, z + 2.5);
    anprOut1.rotation.y = -Math.PI / 6;
    group.add(anprOut1);

    const anprOut2 = this._createAnprCameraPillar(false);
    anprOut2.position.set(x + hw - 0.22, curbH, z - 1.2);
    anprOut2.rotation.y = -Math.PI / 8;
    group.add(anprOut2);

    // Card reader pedestal for Outbound
    const cardOut = this._createRfidCardPedestal();
    cardOut.position.set(x + hw - 0.22, curbH, z + 0.8);
    cardOut.rotation.y = -Math.PI / 2;
    group.add(cardOut);

    return group;
  }

  /**
   * Automatic Boom Barrier Gate
   * Supports stripe types: 'red-white' (inbound) and 'yellow-black' (outbound)
   */
  _createGateBarrier(x, z, armLength = 4.8, armDir = '+X', stripeType = 'red-white') {
    const group = new THREE.Group();

    // 1. Industrial Yellow Cabinet
    const cabW = 0.42;
    const cabH = 1.05;
    const cabGeo = new THREE.BoxGeometry(cabW, cabH, cabW);
    const cab = new THREE.Mesh(cabGeo, this.barrierYellowCabinetMat);
    cab.position.set(x, cabH / 2 + 0.22, z);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);

    // Black status LED display inset on cabinet side
    const displayGeo = new THREE.PlaneGeometry(0.24, 0.35);
    const displayMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const display = new THREE.Mesh(displayGeo, displayMat);
    display.position.set(x + (armDir === '+X' ? 0.215 : -0.215), cabH * 0.7 + 0.22, z);
    display.rotation.y = armDir === '+X' ? Math.PI / 2 : -Math.PI / 2;
    group.add(display);

    // Top indicator dome light
    const beaconGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.12, 12);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: stripeType === 'red-white' ? 0x22c55e : 0xef4444
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(x, cabH + 0.22 + 0.06, z);
    group.add(beacon);

    // 2. Rotating Hub & Boom Arm
    const hubGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.16, 16);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, this.pillarDarkMat);
    hub.position.set(x, 0.95 + 0.22, z);
    group.add(hub);

    // Hazard striped boom arm
    const stripeTex = stripeType === 'red-white'
      ? this._createStripeTexture('#ffffff', '#dc2626')
      : this._createStripeTexture('#facc15', '#18181b'); // Yellow/black for outbound!

    const armMat = new THREE.MeshStandardMaterial({
      map: stripeTex,
      roughness: 0.3,
      metalness: 0.1
    });

    const armGeo = new THREE.BoxGeometry(armLength, 0.12, 0.05);
    const arm = new THREE.Mesh(armGeo, armMat);
    const armOffsetX = armDir === '+X' ? armLength / 2 : -armLength / 2;
    arm.position.set(x + armOffsetX, 0.95 + 0.22, z);
    arm.castShadow = true;
    group.add(arm);

    return group;
  }

  /**
   * High-Visibility Plaza Pavement Markings:
   * - "VÀO / IN" typography on Inbound lane
   * - "RA / OUT" typography on Outbound lane
   * - Directional straight arrows
   * - Solid white stop lines
   * - Segmented rubber speed bumps
   * - Pedestrian zebra crossing behind booths
   */
  _createPlazaRoadMarkings() {
    const group = new THREE.Group();
    const whiteMat = this.whiteRoadMat;

    // 1. Typography Text on Pavement
    // Inbound: "VÀO" on top, "IN" below (X = -3.4, Z = 56.5)
    const vaoInTex = this._createRoadTextTexture('VÀO', 'IN');
    const vaoGeo = new THREE.PlaneGeometry(2.4, 3.2);
    vaoGeo.rotateX(-Math.PI / 2);
    const vaoMesh = new THREE.Mesh(vaoGeo, new THREE.MeshBasicMaterial({
      map: vaoInTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    }));
    vaoMesh.position.set(-3.4, 0.038, 56.5);
    group.add(vaoMesh);

    // Outbound: "RA" on top, "OUT" below (X = +3.4, Z = 56.5)
    const raOutTex = this._createRoadTextTexture('RA', 'OUT');
    const raGeo = new THREE.PlaneGeometry(2.4, 3.2);
    raGeo.rotateX(-Math.PI / 2);
    const raMesh = new THREE.Mesh(raGeo, new THREE.MeshBasicMaterial({
      map: raOutTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    }));
    raMesh.position.set(3.4, 0.038, 56.5);
    group.add(raMesh);

    // 2. Directional Arrows
    // Inbound lane: Straight arrow heading North (inward)
    const arrowIn = new THREE.Mesh(this.straightArrowGeo, whiteMat);
    arrowIn.position.set(-3.4, 0.038, 52.8);
    arrowIn.rotation.y = Math.PI; // Heading North
    group.add(arrowIn);

    // Outbound lane: Straight arrow heading South (outward)
    const arrowOut = new THREE.Mesh(this.straightArrowGeo, whiteMat);
    arrowOut.position.set(3.4, 0.038, 52.8);
    arrowOut.rotation.y = 0; // Heading South
    group.add(arrowOut);

    // 3. Solid White Stop Bars before barriers (Z = 50.6)
    const stopBarIn = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.38), whiteMat);
    stopBarIn.geometry.rotateX(-Math.PI / 2);
    stopBarIn.position.set(-3.4, 0.039, 50.6);
    group.add(stopBarIn);

    const stopBarOut = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.38), whiteMat);
    stopBarOut.geometry.rotateX(-Math.PI / 2);
    stopBarOut.position.set(3.4, 0.039, 50.6);
    group.add(stopBarOut);

    // 4. White Lane Edge Guide Lines
    const edgeLines = [
      { x: -5.7, z1: 46.0, z2: 60.0 }, // Inbound outer edge
      { x: -1.0, z1: 47.0, z2: 59.0 }, // Inbound inner edge
      { x: 1.0,  z1: 47.0, z2: 59.0 }, // Outbound inner edge
      { x: 5.7,  z1: 46.0, z2: 60.0 }  // Outbound outer edge
    ];
    edgeLines.forEach((el) => {
      const len = el.z2 - el.z1;
      const geo = new THREE.PlaneGeometry(0.18, len);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, whiteMat);
      mesh.position.set(el.x, 0.037, (el.z1 + el.z2) / 2);
      group.add(mesh);
    });

    // 5. Segmented Yellow/Black Rubber Speed Bumps across each lane (Z = 59.2)
    const bumpIn = this._createPlazaSpeedBump(4.4);
    bumpIn.position.set(-3.4, 0.035, 59.2);
    group.add(bumpIn);

    const bumpOut = this._createPlazaSpeedBump(4.4);
    bumpOut.position.set(3.4, 0.035, 59.2);
    group.add(bumpOut);

    // 6. Two Rubber Speed Bumps behind Gate Plaza (Z = 45.2) replacing old zebra crossing
    // User requirement: "thay phần vạch kẻ đường ở quầy bằng 2 cái gờ giảm tốc"
    const plazaBumpIn = this._createPlazaSpeedBump(4.4);
    plazaBumpIn.position.set(-3.4, 0.035, 45.2);
    group.add(plazaBumpIn);

    const plazaBumpOut = this._createPlazaSpeedBump(4.4);
    plazaBumpOut.position.set(3.4, 0.035, 45.2);
    group.add(plazaBumpOut);

    return group;
  }

  /**
   * Flanking sidewalk area (signs removed per user request: "Bỏ 2 cái biển báo ở ngoài đó luôn đi")
   */
  _createFlankingSidewalk() {
    return new THREE.Group();
  }

  /**
   * ANPR License Plate Recognition camera pillar
   */
  _createAnprCameraPillar(tall = true) {
    const group = new THREE.Group();
    const height = tall ? 2.1 : 1.6;

    // Heavy square dark steel post
    const postGeo = new THREE.BoxGeometry(0.10, height, 0.10);
    const post = new THREE.Mesh(postGeo, this.pillarDarkMat);
    post.position.set(0, height / 2, 0);
    post.castShadow = true;
    group.add(post);

    // ANPR camera housing (white body + dark face + infrared LEDs)
    const camGeo = new THREE.BoxGeometry(0.18, 0.14, 0.32);
    const camMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 });
    const cam = new THREE.Mesh(camGeo, camMat);
    cam.position.set(0, height - 0.05, 0.12);
    cam.rotation.x = 0.22; // Angle down towards license plate
    cam.castShadow = true;
    group.add(cam);

    // Dark lens face
    const lensGeo = new THREE.PlaneGeometry(0.16, 0.12);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0, height - 0.05, 0.28);
    lens.rotation.x = 0.22;
    group.add(lens);

    return group;
  }

  /**
   * RFID card tap terminal / ticket dispenser pedestal
   */
  _createRfidCardPedestal() {
    const group = new THREE.Group();
    const h = 1.15;

    // Dark steel post
    const postGeo = new THREE.BoxGeometry(0.12, h, 0.14);
    const post = new THREE.Mesh(postGeo, this.pillarDarkMat);
    post.position.set(0, h / 2, 0);
    post.castShadow = true;
    group.add(post);

    // Terminal head unit
    const headGeo = new THREE.BoxGeometry(0.24, 0.35, 0.18);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, h + 0.12, 0);
    head.rotation.x = 0.20;
    head.castShadow = true;
    group.add(head);

    // Green RFID reader light
    const ledGeo = new THREE.PlaneGeometry(0.16, 0.16);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, h + 0.12, 0.095);
    led.rotation.x = 0.20;
    group.add(led);

    return group;
  }

  /**
   * Orange & white reflective traffic delineator post (cọc tiêu phân làn)
   */
  _createTrafficDelineator() {
    const group = new THREE.Group();
    const h = 0.85;
    const r = 0.055;

    // Orange body
    const bodyGeo = new THREE.CylinderGeometry(r, r + 0.02, h, 14);
    const body = new THREE.Mesh(bodyGeo, this.delineatorOrangeMat);
    body.position.set(0, h / 2, 0);
    body.castShadow = true;
    group.add(body);

    // 3 White reflective bands
    const bandHeights = [0.42, 0.58, 0.74];
    bandHeights.forEach((by) => {
      const bandGeo = new THREE.CylinderGeometry(r + 0.005, r + 0.005, 0.065, 14);
      const band = new THREE.Mesh(bandGeo, this.delineatorWhiteMat);
      band.position.set(0, by, 0);
      group.add(band);
    });

    // Weighted black rubber base
    const baseGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.05, 16);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, 0.025, 0);
    group.add(base);

    return group;
  }

  /**
   * Compact CCTV security camera
   */
  _createCctvCamera() {
    const group = new THREE.Group();

    // Wall bracket mount
    const armGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8);
    armGeo.rotateZ(Math.PI / 2);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 });
    const arm = new THREE.Mesh(armGeo, armMat);
    group.add(arm);

    // Bullet camera body
    const bodyGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.22, 10);
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0, 0.1);
    group.add(body);

    // Dark lens
    const lensGeo = new THREE.CircleGeometry(0.045, 10);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0, 0, 0.215);
    group.add(lens);

    return group;
  }

  /**
   * Segmented yellow/black rubber speed ramp
   */
  _createPlazaSpeedBump(lengthX) {
    const group = new THREE.Group();
    const segW = 0.45;
    const numSegs = Math.floor(lengthX / segW);
    const startX = -((numSegs - 1) * segW) / 2;

    for (let i = 0; i < numSegs; i++) {
      const mat = (i % 2 === 0) ? this.speedBumpYellowMat : this.speedBumpBlackMat;
      const segGeo = new THREE.CylinderGeometry(0.22, 0.22, segW - 0.03, 8, 1, false, 0, Math.PI);
      segGeo.rotateZ(Math.PI / 2);
      segGeo.scale(1, 0.35, 1);

      const seg = new THREE.Mesh(segGeo, mat);
      seg.position.set(startX + i * segW, 0.02, 0);
      group.add(seg);
    }

    return group;
  }

  /**
   * Blue Parking "P" Signpost
   */
  _createParkingSign() {
    const group = new THREE.Group();

    // Steel post
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8);
    const post = new THREE.Mesh(postGeo, this.pillarDarkMat);
    post.position.set(0, 1.25, 0);
    post.castShadow = true;
    group.add(post);

    // Blue rectangular sign board
    const boardGeo = new THREE.BoxGeometry(0.85, 0.85, 0.04);
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3 });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, 2.4, 0);
    board.castShadow = true;
    group.add(board);

    // White "P" letter face
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 170px "Be Vietnam Pro", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    const faceGeo = new THREE.PlaneGeometry(0.82, 0.82);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 2.4, 0.025);
    group.add(face);

    return group;
  }

  /**
   * Red circular clearance limit sign
   */
  _createCircularLimitSign(text = '2.0m') {
    const group = new THREE.Group();

    // Steel post
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8);
    const post = new THREE.Mesh(postGeo, this.pillarDarkMat);
    post.position.set(0, 1.25, 0);
    post.castShadow = true;
    group.add(post);

    // Circular disc face
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Red ring
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();

    // Inner white circle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.fill();

    // Black text
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 64px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    const discGeo = new THREE.CircleGeometry(0.42, 24);
    const discMat = new THREE.MeshBasicMaterial({ map: tex });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.set(0, 2.4, 0.025);
    group.add(disc);

    return group;
  }

  /**
   * Generates crisp canvas texture for overhead LED signs:
   * "XIN CHÀO / WELCOME" (green) or "CẢM ƠN / THANK YOU" (red)
   */
  _createLedSignTexture(line1, line2, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');

    // Dark matrix panel background
    ctx.fillStyle = '#0c1117';
    ctx.fillRect(0, 0, 512, 160);

    // Subdued dot grid
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 8; x < 512; x += 12) {
      for (let y = 8; y < 160; y += 12) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Glowing border frame
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 500, 148);

    // Line 1: Vietnamese bold text
    ctx.fillStyle = colorHex;
    ctx.shadowColor = colorHex;
    ctx.shadowBlur = 10;
    ctx.font = 'bold 54px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line1, 256, 52);

    // Line 2: English subtitle
    ctx.font = 'bold 38px "Be Vietnam Pro", sans-serif';
    ctx.fillText(line2, 256, 114);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Generates bold road typography texture for pavement:
   * "VÀO / IN" or "RA / OUT"
   */
  _createRoadTextTexture(line1, line2) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 135px "Be Vietnam Pro", -apple-system, sans-serif';
    ctx.fillText(line1, 256, 175);

    ctx.font = '900 135px "Be Vietnam Pro", -apple-system, sans-serif';
    ctx.fillText(line2, 256, 345);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Generates barrier arm hazard stripe texture
   */
  _createStripeTexture(colorA, colorB) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, 512, 64);

    ctx.fillStyle = colorB;
    const stripeW = 32;
    for (let x = -64; x < 512 + 64; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW - 32, 64);
      ctx.lineTo(x - 32, 64);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    return tex;
  }


}
