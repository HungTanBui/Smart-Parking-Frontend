import * as THREE from 'three';
import { COLORS } from '../data/colors.js';

/**
 * PropsBuilder - High-Precision Architectural Elements
 */
export class PropsBuilder {
  constructor(materials) {
    this.materials = materials;

    // 1. Lan can và thành bảo vệ: Thép kết cấu và nhôm anodized cao cấp
    this.railingMat = this.materials.concreteWall;
    this.steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.28
    });
    this.strutMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.80,
      roughness: 0.32
    });

    // Hàng rào bảo vệ các tầng: 2 thanh ngang nhôm ánh kim loại bóng bẩy, cột xám than sơn tĩnh điện
    this.guardrailPlankMat = new THREE.MeshStandardMaterial({
      color: COLORS.guardrailPlank || 0xd6eff7,
      metalness: 0.65,
      roughness: 0.22
    });

    this.guardrailPostMat = new THREE.MeshStandardMaterial({
      color: COLORS.guardrailPost || 0x475569,
      metalness: 0.75,
      roughness: 0.30
    });

    this.guardrailFasciaMat = new THREE.MeshStandardMaterial({
      color: COLORS.guardrailFascia || 0xeeeeea,
      roughness: 0.75,
      metalness: 0.05
    });

    // Diamond-plate galvanized steel stair tread
    this.treadMat = new THREE.MeshStandardMaterial({
      color: 0xb0b3b2,
      metalness: 0.35,
      roughness: 0.65
    });

    // Painted yellow safety barrier (bumper car-stop paint)
    this.yellowBarrierMat = new THREE.MeshStandardMaterial({
      color: 0xf5b700,
      metalness: 0.08,
      roughness: 0.62
    });
  }

  /**
   * Helper to create a cylindrical column strut connecting p1 to p2
   */
  _createStrut(p1, p2, radius, material) {
    const v1 = new THREE.Vector3(p1.x, p1.y, p1.z);
    const v2 = new THREE.Vector3(p2.x, p2.y, p2.z);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);

    const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
    const mesh = new THREE.Mesh(geo, material || this.strutMat);
    mesh.position.copy(mid);

    const axis = new THREE.Vector3(0, 1, 0);
    mesh.quaternion.setFromUnitVectors(axis, dir.clone().normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Constructs a rock-solid, realistic, and pristine architectural stair flight in the X-Y plane
   */
  _createCleanStairFlight(x1, y1, x2, y2, z, width = 1.4, numSteps = 16) {
    const flightGroup = new THREE.Group();
    flightGroup.name = 'clean_stair_flight';

    const dx = x2 - x1;
    const dy = y2 - y1;
    const flightLen = Math.hypot(dx, dy);
    const slope = Math.atan2(dy, dx);

    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    const halfW = width / 2;

    // 1. Two Solid Steel Channel Stringers (side beams)
    const stringerGeo = new THREE.BoxGeometry(flightLen + 0.2, 0.26, 0.08);

    // Outer stringer (facing camera)
    const outerStringer = new THREE.Mesh(stringerGeo, this.steelMat);
    outerStringer.position.set(midX, midY, z - halfW);
    outerStringer.rotation.z = slope;
    outerStringer.castShadow = true;
    flightGroup.add(outerStringer);

    // Inner stringer (against building)
    const innerStringer = new THREE.Mesh(stringerGeo, this.steelMat);
    innerStringer.position.set(midX, midY, z + halfW);
    innerStringer.rotation.z = slope;
    innerStringer.castShadow = true;
    flightGroup.add(innerStringer);

    // 2. Individual Horizontal Step Treads & Vertical Risers
    const treadDepth = (Math.abs(dx) / numSteps) * 1.12;
    const treadThickness = 0.045;
    const treadGeo = new THREE.BoxGeometry(treadDepth, treadThickness, width - 0.06);

    const riserH = Math.abs(dy) / numSteps;
    const riserGeo = new THREE.BoxGeometry(0.03, riserH, width - 0.06);

    for (let s = 0; s < numSteps; s++) {
      const t = (s + 0.5) / numSteps;
      const stepX = x1 + t * dx;
      const stepY = y1 + ((s + 1) / numSteps) * dy;

      // Horizontal tread (perfectly flat)
      const tread = new THREE.Mesh(treadGeo, this.treadMat);
      tread.position.set(stepX, stepY - 0.022, z);
      tread.castShadow = true;
      tread.receiveShadow = true;
      flightGroup.add(tread);

      // Vertical support riser bracket under step
      const riser = new THREE.Mesh(riserGeo, this.steelMat);
      riser.position.set(stepX - (dx > 0 ? treadDepth * 0.45 : -treadDepth * 0.45), stepY - riserH / 2, z);
      riser.castShadow = true;
      flightGroup.add(riser);
    }

    // 3. Double Tubular Handrails on the outer stringer
    const railZ = z - halfW - 0.03;
    const railH = 0.95;
    const midRailH = 0.50;

    // Top Handrail
    const topRailGeo = new THREE.BoxGeometry(flightLen + 0.1, 0.045, 0.045);
    const topRail = new THREE.Mesh(topRailGeo, this.railingMat);
    topRail.position.set(midX, midY + railH, railZ);
    topRail.rotation.z = slope;
    topRail.castShadow = true;
    flightGroup.add(topRail);

    // Mid Handrail
    const midRailGeo = new THREE.BoxGeometry(flightLen + 0.1, 0.032, 0.032);
    const midRail = new THREE.Mesh(midRailGeo, this.railingMat);
    midRail.position.set(midX, midY + midRailH, railZ);
    midRail.rotation.z = slope;
    midRail.castShadow = true;
    flightGroup.add(midRail);

    // Vertical Baluster Posts standing upright
    const numPosts = Math.max(3, Math.floor(flightLen / 1.1));
    const postGeo = new THREE.BoxGeometry(0.035, railH, 0.035);

    for (let p = 0; p <= numPosts; p++) {
      const t = p / numPosts;
      const px = x1 + t * dx;
      const py = y1 + t * dy + railH / 2;

      const post = new THREE.Mesh(postGeo, this.railingMat);
      post.position.set(px, py, railZ);
      post.castShadow = true;
      flightGroup.add(post);
    }

    return flightGroup;
  }

  /**
   * Helper to build a landing platform with steel perimeter I-beams and safety handrail
   */
  _createLandingPlatform(centerX, y, centerZ, widthX, depthZ) {
    const group = new THREE.Group();
    group.name = 'landing_platform';

    // Deck slab
    const deckGeo = new THREE.BoxGeometry(widthX, 0.12, depthZ);
    const deck = new THREE.Mesh(deckGeo, this.treadMat);
    deck.position.set(centerX, y - 0.06, centerZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    // Perimeter steel beams underneath
    const beamGeo = new THREE.BoxGeometry(widthX, 0.22, 0.08);
    const beamFront = new THREE.Mesh(beamGeo, this.steelMat);
    beamFront.position.set(centerX, y - 0.2, centerZ - depthZ / 2 + 0.04);
    beamFront.castShadow = true;
    group.add(beamFront);

    // Outer perimeter railing (facing camera)
    const railH = 0.95;
    const outerRailGeo = new THREE.BoxGeometry(widthX, 0.045, 0.045);
    const outerTopRail = new THREE.Mesh(outerRailGeo, this.railingMat);
    outerTopRail.position.set(centerX, y + railH, centerZ - depthZ / 2);
    outerTopRail.castShadow = true;
    group.add(outerTopRail);

    const outerMidRail = new THREE.Mesh(new THREE.BoxGeometry(widthX, 0.032, 0.032), this.railingMat);
    outerMidRail.position.set(centerX, y + railH * 0.52, centerZ - depthZ / 2);
    group.add(outerMidRail);

    // Corner upright posts
    const postGeo = new THREE.BoxGeometry(0.04, railH, 0.04);
    [-widthX / 2, widthX / 2].forEach((xOff) => {
      const post = new THREE.Mesh(postGeo, this.railingMat);
      post.position.set(centerX + xOff, y + railH / 2, centerZ - depthZ / 2);
      post.castShadow = true;
      group.add(post);
    });

    return group;
  }

  /**
   * Left Exterior Emergency Staircase (Hotspot 6) matching reference photo media_1790570100512.png:
   * - Concrete Rooftop Stair Penthouse with solid partition walls, canopy slab, and doorway portal
   * - Architectural doorway portals at Level 1 and Level 2 connecting interior to stair landings
   * - Solid concrete triangular base wedge ramp with steps rising from ground
   * - Steel landings at Level 1, Level 2, and Rooftop with solid perimeter channel beams
   * - Pristine steel stair flights with horizontal treads, solid stringers, and tubular handrails
   * - Tidy, neat structural column supports and concrete footing piers (clean, non-messy)
   */
  createExteriorSteelStaircase(startX = 36, z = -21.8) {
    const group = new THREE.Group();
    group.name = 'exterior_steel_staircase';

    // 1. Far-Left Vertical Concrete Shear Wall & Rooftop Penthouse Enclosure (Vách ngăn buồng thang)
    // Sized to merge solidly with the East End Wall at x = 43.0 without any gap
    const wallX = 41.5;
    const wallW = 3.2;
    const wallD = 4.2;
    const wallH = 15.2;

    const wallGeo = new THREE.BoxGeometry(wallW, wallH, wallD);
    const endWall = new THREE.Mesh(wallGeo, this.materials.concreteWall);
    endWall.position.set(wallX, wallH / 2, z);
    endWall.castShadow = true;
    endWall.receiveShadow = true;
    group.add(endWall);

    // Rooftop Stair Penthouse Box (Buồng thang thoát hiểm ra mái có cửa ra vào)
    const penthouseGroup = new THREE.Group();
    penthouseGroup.name = 'rooftop_stair_penthouse';

    // Penthouse side partition wall (Inner west vách ngăn)
    const pSideGeo = new THREE.BoxGeometry(0.35, 3.2, 3.6);
    const pSide = new THREE.Mesh(pSideGeo, this.materials.concreteWall);
    pSide.position.set(36.5, 13.0, z);
    pSide.castShadow = true;
    penthouseGroup.add(pSide);

    // Penthouse roof canopy slab with overhang
    const canopyGeo = new THREE.BoxGeometry(5.4, 0.3, 4.4);
    const canopy = new THREE.Mesh(canopyGeo, this.materials.concreteWall);
    canopy.position.set(38.8, 14.65, z);
    canopy.castShadow = true;
    penthouseGroup.add(canopy);

    // ── ROOFTOP ENTRANCE DOOR (Facing North onto stair landing at z = -20.8, where user circled) ──
    const doorCenterZ = -20.8;
    const doorY = 11.4;

    // Front partition walls enclosing the penthouse around the door
    // Left front wall: from x = 36.5 to 38.0
    const pFrontL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.2, 0.28), this.materials.concreteWall);
    pFrontL.position.set(37.25, 13.0, doorCenterZ);
    pFrontL.castShadow = true;
    penthouseGroup.add(pFrontL);

    // Right front wall: from x = 39.6 to 41.5
    const pFrontR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.2, 0.28), this.materials.concreteWall);
    pFrontR.position.set(40.55, 13.0, doorCenterZ);
    pFrontR.castShadow = true;
    penthouseGroup.add(pFrontR);

    // Top header wall above the door: from x = 38.0 to 39.6, y = 13.7 to 14.5
    const pHeader = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.28), this.materials.concreteWall);
    pHeader.position.set(38.8, 14.1, doorCenterZ);
    pHeader.castShadow = true;
    penthouseGroup.add(pHeader);

    // Steel door frame (left jamb, right jamb, lintel)
    const frameMat = this.steelMat;
    const fJambL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.14), frameMat);
    fJambL.position.set(38.8 - 0.7, doorY + 1.15, doorCenterZ - 0.02);
    penthouseGroup.add(fJambL);

    const fJambR = fJambL.clone();
    fJambR.position.x = 38.8 + 0.7;
    penthouseGroup.add(fJambR);

    const fLintel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.14), frameMat);
    fLintel.position.set(38.8, doorY + 2.3, doorCenterZ - 0.02);
    penthouseGroup.add(fLintel);

    // Dark metallic security fire-exit door panel
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.3
    });
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.07), doorMat);
    doorPanel.position.set(38.8, doorY + 1.15, doorCenterZ - 0.01);
    doorPanel.castShadow = true;
    penthouseGroup.add(doorPanel);

    // Horizontal panic exit push bar / handle (silver chrome)
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.95,
      roughness: 0.15
    });
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.08), barMat);
    pushBar.position.set(38.8, doorY + 1.05, doorCenterZ - 0.06);
    pushBar.castShadow = true;
    penthouseGroup.add(pushBar);

    // Inside panic push bar & frame (đồng bộ cả mặt trong và mặt ngoài)
    const pushBarIn = pushBar.clone();
    pushBarIn.position.z = doorCenterZ + 0.16;
    penthouseGroup.add(pushBarIn);

    const fJambLIn = fJambL.clone();
    fJambLIn.position.z = doorCenterZ + 0.14;
    penthouseGroup.add(fJambLIn);

    const fJambRIn = fJambR.clone();
    fJambRIn.position.z = doorCenterZ + 0.14;
    penthouseGroup.add(fJambRIn);

    const fLintelIn = fLintel.clone();
    fLintelIn.position.z = doorCenterZ + 0.14;
    penthouseGroup.add(fLintelIn);

    // Vertical vision glass window panel in upper portion
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.2,
      roughness: 0.1,
      transparent: true,
      opacity: 0.65
    });
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.09), glassMat);
    doorGlass.position.set(38.8, doorY + 1.55, doorCenterZ - 0.01);
    penthouseGroup.add(doorGlass);

    group.add(penthouseGroup);

    // 2. Level 1 & Level 2 Entry Openings: Khung cửa bê tông đã được bỏ theo yêu cầu,
    // chỉ để lại khoảng trống thoáng cho người dùng đi lại tự do giữa chiếu nghỉ và sàn tầng.

    // 3. Solid Concrete Triangular Base Wedge Ramp (Ground level up to Level 1 landing)
    const baseGroup = new THREE.Group();
    baseGroup.name = 'concrete_stair_base_wedge';

    const rampStartX = 18.0;
    const rampEndX = 24.5;
    const rampLen = Math.abs(rampEndX - rampStartX);
    const rampW = 2.2;
    const rampH = 3.8;

    // Sloped concrete stringer flank walls (Left and Right)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(rampLen, 0);
    shape.lineTo(rampLen, rampH);
    shape.lineTo(0, 0.4);
    shape.closePath();

    const extrudeSettings = { depth: 0.35, bevelEnabled: false };
    const flankGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);

    const flankFront = new THREE.Mesh(flankGeo, this.materials.concreteWall);
    flankFront.position.set(rampStartX, 0, z - rampW / 2);
    flankFront.castShadow = true;
    flankFront.receiveShadow = true;
    baseGroup.add(flankFront);

    const flankBack = new THREE.Mesh(flankGeo, this.materials.concreteWall);
    flankBack.position.set(rampStartX, 0, z + rampW / 2 - 0.35);
    flankBack.castShadow = true;
    flankBack.receiveShadow = true;
    baseGroup.add(flankBack);

    // Solid concrete step treads inside the channel rising from ground to Level 1
    const baseSteps = 16;
    const stepMat = this.materials.concreteFloor;
    const stepDX = rampLen / baseSteps;
    const stepDY = rampH / baseSteps;

    for (let s = 0; s < baseSteps; s++) {
      const sx = rampStartX + (s + 0.5) * stepDX;
      const sy = (s + 1) * stepDY;
      const stepGeo = new THREE.BoxGeometry(stepDX * 1.1, 0.24, rampW - 0.7);
      const stepMesh = new THREE.Mesh(stepGeo, stepMat);
      stepMesh.position.set(sx, sy - 0.12, z);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      baseGroup.add(stepMesh);
    }

    // Outer metal handrail along the sloping concrete flank wall
    const rampDiagonal = Math.hypot(rampLen, rampH);
    const rampRailGeo = new THREE.BoxGeometry(rampDiagonal, 0.045, 0.045);
    const rampRail = new THREE.Mesh(rampRailGeo, this.railingMat);
    rampRail.position.set(rampStartX + rampLen / 2, rampH / 2 + 0.65, z - rampW / 2 - 0.02);
    rampRail.rotation.z = Math.atan2(rampH, rampLen);
    rampRail.castShadow = true;
    baseGroup.add(rampRail);

    group.add(baseGroup);

    // 4. Steel Landing Platforms at each floor
    const landing1 = this._createLandingPlatform(25.5, 3.8, z, 2.4, 2.2);
    group.add(landing1);

    const landing2 = this._createLandingPlatform(32.2, 7.6, z, 2.4, 2.2);
    group.add(landing2);

    const landing3 = this._createLandingPlatform(38.8, 11.4, z, 2.6, 2.2);
    group.add(landing3);

    // 5. Pristine Inclined Stair Flights
    const flight1 = this._createCleanStairFlight(
      25.5 + 1.1, 3.8,
      32.2 - 1.1, 7.6,
      z,
      1.5,
      16
    );
    group.add(flight1);

    const flight2 = this._createCleanStairFlight(
      32.2 + 1.1, 7.6,
      38.8 - 1.1, 11.4,
      z,
      1.5,
      16
    );
    group.add(flight2);

    // 6. Clean, Neat Structural Column Framework & Bracing (Replacing tangled struts)
    // Concrete Footing Pier 1 (under Landing 2, x = 32.2)
    const pierGeo = new THREE.CylinderGeometry(0.65, 0.8, 0.8, 12);
    const pier1 = new THREE.Mesh(pierGeo, this.materials.concreteWall);
    pier1.position.set(32.2, 0.4, z - 0.6);
    pier1.castShadow = true;
    group.add(pier1);

    // Main vertical structural steel column from Pier 1 up to Landing 2
    const col1Geo = new THREE.CylinderGeometry(0.12, 0.12, 6.8, 12);
    const col1 = new THREE.Mesh(col1Geo, this.steelMat);
    col1.position.set(32.2, 4.2, z - 0.6);
    col1.castShadow = true;
    group.add(col1);

    // Neat diagonal brace from Pier 1 to upper stair flight
    group.add(this._createStrut({ x: 32.2, y: 0.8, z: z - 0.6 }, { x: 36.5, y: 9.8, z: z - 0.4 }, 0.08, this.strutMat));
    group.add(this._createStrut({ x: 32.2, y: 0.8, z: z - 0.6 }, { x: 28.5, y: 5.6, z: z - 0.4 }, 0.08, this.strutMat));

    // Concrete Footing Pier 2 (under Landing 1, x = 25.5)
    const pier2 = new THREE.Mesh(pierGeo, this.materials.concreteWall);
    pier2.position.set(25.5, 0.4, z - 0.6);
    pier2.castShadow = true;
    group.add(pier2);

    // Main vertical column from Pier 2 up to Landing 1
    const col2Geo = new THREE.CylinderGeometry(0.12, 0.12, 3.0, 12);
    const col2 = new THREE.Mesh(col2Geo, this.steelMat);
    col2.position.set(25.5, 2.3, z - 0.6);
    col2.castShadow = true;
    group.add(col2);

    return group;
  }

  /**
   * Panoramic Glass Observation Elevator Tower (Hotspot 7):
   * Replaces the old scissor stair with a high-end architectural scenic elevator:
   * - Crisp vertical concrete shear walls on Left and Right (vách ngăn rõ ràng)
   * - Rooftop machine room penthouse on top of roof cap with metal louvers
   * - Panoramic full-height tempered glass curtain wall on the exterior front
   * - Heavy vertical steel guide rails with wall brackets running full height
   * - Counterweight system with stacked iron ballast weights
   * - Multi-strand steel suspension cables tracking cabin travel
   * - Modern observation elevator cabin with panoramic glass, ceiling LED panel, interior warm point light, handrails, COP, and chassis
   * - Architectural stainless steel landing doors with digital floor indicators and call buttons on all 4 floors
   */
  createElevatorTower(towerData) {
    const { width = 5.2, depth = 3.8, height = 13.5, x = -15, z = -21.8 } = towerData;
    const group = new THREE.Group();
    group.name = 'panoramic_glass_elevator_tower';
    group.position.set(x, 0, z);

    const wallThick = 0.45;
    const halfW = width / 2; // 2.6
    const halfD = depth / 2; // 1.9
    const totalH = 14.2;
    const floorH = 3.8;

    // 1. Concrete Structural Core: Left & Right Shear Walls (Vách ngăn bên trái và bên phải)
    const sideWallGeo = new THREE.BoxGeometry(wallThick, totalH, depth);
    const leftWall = new THREE.Mesh(sideWallGeo, this.materials.concreteWall);
    leftWall.position.set(-halfW + wallThick / 2, totalH / 2, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    group.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, this.materials.concreteWall);
    rightWall.position.set(halfW - wallThick / 2, totalH / 2, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    group.add(rightWall);

    // 2. Concrete Roof Cap Slab & Rooftop Elevator Machine Room Penthouse (Phòng máy thang máy)
    const roofGeo = new THREE.BoxGeometry(width + 0.8, 0.38, depth + 0.8);
    const roofMesh = new THREE.Mesh(roofGeo, this.materials.concreteWall);
    roofMesh.position.set(0, totalH + 0.19, 0);
    roofMesh.castShadow = true;
    group.add(roofMesh);

    // Elevator Machine Room Penthouse Box on Roof: bê tông sáng 0xb0b2b0
    const mRoomGeo = new THREE.BoxGeometry(width - 0.4, 2.0, depth - 0.4);
    const mRoom = new THREE.Mesh(mRoomGeo, this.materials.rooftopBox || this.materials.concreteWall);
    mRoom.position.set(0, totalH + 0.38 + 1.0, 0);
    mRoom.castShadow = true;
    group.add(mRoom);

    // Machine room louvers (ventilation grill)
    const louverGeo = new THREE.PlaneGeometry(2.4, 1.0);
    const louverMat = new THREE.MeshStandardMaterial({ color: 0x787b7a, roughness: 0.8, metalness: 0.1 });
    const louverFront = new THREE.Mesh(louverGeo, louverMat);
    louverFront.position.set(0, totalH + 0.38 + 1.0, -halfD + 0.19);
    group.add(louverFront);

    // Machine room roof cap: hộp máy nhỏ màu trắng ngà 0xd8d8d4
    const mCapGeo = new THREE.BoxGeometry(width, 0.2, depth);
    const mCap = new THREE.Mesh(mCapGeo, this.materials.rooftopMachine || this.materials.concreteWall);
    mCap.position.set(0, totalH + 0.38 + 2.1, 0);
    group.add(mCap);

    // 3. Back Wall (South face towards parking decks) with framed doorways and PERMANENT landing doors
    const frameMat = this.steelMat;
    const stainlessDoorMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      metalness: 0.88,
      roughness: 0.22
    });
    const indicatorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const displayBezelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });

    const innerW = width - wallThick * 2; // 4.64m
    const doorW = 1.6;
    const doorH = 2.35;
    const pierW = (innerW - doorW) / 2; // 1.52m each side
    const doorFrameZ = halfD + 0.02;

    // Structural wall piers on left and right of elevator doors
    [-innerW / 2 + pierW / 2, innerW / 2 - pierW / 2].forEach((px) => {
      const pierGeo = new THREE.BoxGeometry(pierW, totalH, 0.35);
      const pier = new THREE.Mesh(pierGeo, this.materials.concreteWall);
      pier.position.set(px, totalH / 2, halfD - 0.17);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    });

    // Floor levels with PERMANENT, FIXED elevator landing doors (G, F1, F2, Rooftop)
    // CỬA THANG MÁY CỐ ĐỊNH XUYÊN SUỐT CÁC TẦNG - TUYỆT ĐỐI KHÔNG DI CHUYỂN THEO THANG MÁY
    [
      { y: 0, label: 'G' },
      { y: floorH, label: '1' },
      { y: floorH * 2, label: '2' },
      { y: floorH * 3, label: 'R' }
    ].forEach((fl) => {
      // Concrete lintel beam above door on this floor
      const lintelH = floorH - doorH;
      if (lintelH > 0 && fl.y + doorH < totalH) {
        const lintelGeo = new THREE.BoxGeometry(doorW, lintelH, 0.35);
        const lintel = new THREE.Mesh(lintelGeo, this.materials.concreteWall);
        lintel.position.set(0, fl.y + doorH + lintelH / 2, halfD - 0.17);
        lintel.castShadow = true;
        lintel.receiveShadow = true;
        group.add(lintel);
      }

      // Permanent Landing Door Assembly (Gắn trực tiếp vào trục tháp thang máy `group`)
      const doorGroup = new THREE.Group();
      doorGroup.name = `permanent_elevator_doors_floor_${fl.label}`;
      doorGroup.position.set(0, fl.y, doorFrameZ);

      // Stainless Steel Architectural Architrave Frame (Jambs + Header)
      const jambGeo = new THREE.BoxGeometry(0.12, doorH, 0.16);
      const jambL = new THREE.Mesh(jambGeo, frameMat);
      jambL.position.set(-doorW / 2 - 0.06, doorH / 2, 0);
      doorGroup.add(jambL);

      const jambR = jambL.clone();
      jambR.position.x = doorW / 2 + 0.06;
      doorGroup.add(jambR);

      const header = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, 0.14, 0.16), frameMat);
      header.position.set(0, doorH + 0.07, 0);
      doorGroup.add(header);

      // Door sill / threshold plate
      const sill = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.2, 0.03, 0.14), frameMat);
      sill.position.set(0, 0.015, 0);
      doorGroup.add(sill);

      // Brushed stainless steel center-opening double doors (CLOSED at floor landing)
      const leafW = (doorW - 0.04) / 2;
      const leafGeo = new THREE.BoxGeometry(leafW, doorH - 0.04, 0.04);
      const leafL = new THREE.Mesh(leafGeo, stainlessDoorMat);
      leafL.position.set(-leafW / 2 - 0.01, doorH / 2, 0);
      doorGroup.add(leafL);

      const leafR = leafL.clone();
      leafR.position.x = leafW / 2 + 0.01;
      doorGroup.add(leafR);

      // Center vertical split shadow line
      const splitGeo = new THREE.BoxGeometry(0.015, doorH - 0.04, 0.045);
      const split = new THREE.Mesh(splitGeo, new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      split.position.set(0, doorH / 2, 0);
      doorGroup.add(split);

      // Digital Floor Indicator Screen above door
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.03), displayBezelMat);
      bezel.position.set(0, doorH + 0.24, 0.03);
      doorGroup.add(bezel);

      const displayScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.14), indicatorMat);
      displayScreen.position.set(0, doorH + 0.24, 0.046);
      doorGroup.add(displayScreen);

      // Call button station beside door (right side)
      const buttonPlate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.03), frameMat);
      buttonPlate.position.set(doorW / 2 + 0.22, 1.1, 0.02);
      doorGroup.add(buttonPlate);

      const buttonLight = new THREE.Mesh(
        new THREE.PlaneGeometry(0.04, 0.04),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      buttonLight.position.set(doorW / 2 + 0.22, 1.1, 0.036);
      doorGroup.add(buttonLight);

      group.add(doorGroup);
    });

    // 4. Front Panoramic Glass Curtain Wall & Structural Framework
    const mullionMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.25
    });

    // Outer corner vertical mullions
    const cornerMullionGeo = new THREE.BoxGeometry(0.12, totalH, 0.12);
    const cMulL = new THREE.Mesh(cornerMullionGeo, mullionMat);
    cMulL.position.set(-halfW + wallThick + 0.06, totalH / 2, -halfD + 0.06);
    group.add(cMulL);

    const cMulR = cMulL.clone();
    cMulR.position.x = halfW - wallThick - 0.06;
    group.add(cMulR);

    // Center vertical mullion
    const centerMullionGeo = new THREE.BoxGeometry(0.08, totalH, 0.1);
    const centerMul = new THREE.Mesh(centerMullionGeo, mullionMat);
    centerMul.position.set(0, totalH / 2, -halfD + 0.06);
    group.add(centerMul);

    // Floor Spandrel Beams & Transoms across front
    for (let f = 1; f <= 3; f++) {
      const beamGeo = new THREE.BoxGeometry(width - wallThick * 2, 0.35, 0.25);
      const beam = new THREE.Mesh(beamGeo, mullionMat);
      beam.position.set(0, f * floorH, -halfD + 0.12);
      beam.castShadow = true;
      group.add(beam);

      // Stainless steel horizontal accent fascia
      const trimGeo = new THREE.BoxGeometry(width - wallThick * 2 + 0.02, 0.06, 0.04);
      const trim = new THREE.Mesh(trimGeo, stainlessDoorMat);
      trim.position.set(0, f * floorH, -halfD + 0.01);
      group.add(trim);
    }

    // Panoramic safety glass panes for the front
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      metalness: 0.1,
      roughness: 0.08,
      transmission: 0.72,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });

    const glassPanelsGroup = new THREE.Group();
    glassPanelsGroup.name = 'shaft_glass_curtain_wall';
    const glassW = (width - wallThick * 2 - 0.08) / 2;
    for (let f = 0; f < 3; f++) {
      const paneH = floorH - 0.38;
      const paneGeo = new THREE.PlaneGeometry(glassW, paneH);

      const paneL = new THREE.Mesh(paneGeo, glassMat);
      paneL.position.set(-glassW / 2 - 0.04, f * floorH + floorH / 2, -halfD + 0.04);
      glassPanelsGroup.add(paneL);

      const paneR = paneL.clone();
      paneR.position.x = glassW / 2 + 0.04;
      glassPanelsGroup.add(paneR);
    }
    group.add(glassPanelsGroup);

    // 5. Heavy Steel Vertical Guide Rails (Ray dẫn hướng)
    const railGeo = new THREE.BoxGeometry(0.08, totalH, 0.1);
    const railSteelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.2
    });

    const leftGuideRail = new THREE.Mesh(railGeo, railSteelMat);
    leftGuideRail.position.set(-halfW + wallThick + 0.12, totalH / 2, -0.15);
    leftGuideRail.castShadow = true;
    group.add(leftGuideRail);

    const rightGuideRail = leftGuideRail.clone();
    rightGuideRail.position.x = halfW - wallThick - 0.12;
    group.add(rightGuideRail);

    // Guide rail brackets anchoring to side walls
    for (let by = 1.5; by < totalH; by += 2.5) {
      const brGeo = new THREE.BoxGeometry(0.12, 0.08, 0.2);
      const bL = new THREE.Mesh(brGeo, railSteelMat);
      bL.position.set(-halfW + wallThick + 0.06, by, -0.15);
      group.add(bL);

      const bR = bL.clone();
      bR.position.x = halfW - wallThick - 0.06;
      group.add(bR);
    }

    // 6. Counterweight System (Khung Đối Trọng)
    const counterweightGroup = new THREE.Group();
    counterweightGroup.name = 'elevator_counterweight';
    const cwtGeo = new THREE.BoxGeometry(1.0, 1.8, 0.22);
    const cwtMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
    const cwtMesh = new THREE.Mesh(cwtGeo, cwtMat);
    cwtMesh.castShadow = true;
    counterweightGroup.add(cwtMesh);

    for (let s = -0.7; s <= 0.7; s += 0.25) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.23), mullionMat);
      plate.position.y = s;
      counterweightGroup.add(plate);
    }
    counterweightGroup.position.set(0, 10.0, halfD - 0.55);
    group.add(counterweightGroup);

    // 7. Suspension Steel Cables (Cáp kéo thép)
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.15
    });

    const cablesGroup = new THREE.Group();
    cablesGroup.name = 'elevator_suspension_cables';
    const cableOffsets = [-0.45, -0.15, 0.15, 0.45];
    const cableMeshes = [];

    cableOffsets.forEach((cx) => {
      const cGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 8);
      const cable = new THREE.Mesh(cGeo, cableMat);
      cable.castShadow = true;
      cableMeshes.push(cable);
      cablesGroup.add(cable);
    });
    group.add(cablesGroup);

    // 8. The Observation Elevator Cabin (Cabin Thang Máy Quan Sát)
    const cabinGroup = new THREE.Group();
    cabinGroup.name = 'elevator_cabin';

    const cabinW = 2.9;
    const cabinD = 2.4;
    const cabinH = 2.65;
    const cHalfW = cabinW / 2;
    const cHalfD = cabinD / 2;

    // Bottom chassis / floor platform
    const floorChassisGeo = new THREE.BoxGeometry(cabinW, 0.2, cabinD);
    const floorChassis = new THREE.Mesh(floorChassisGeo, mullionMat);
    floorChassis.position.y = 0.1;
    floorChassis.castShadow = true;
    cabinGroup.add(floorChassis);

    // Safety yellow toe-guard / apron underneath
    const apronGeo = new THREE.BoxGeometry(cabinW * 0.92, 0.75, 0.04);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, -0.375, -cHalfD + 0.02);
    cabinGroup.add(apron);

    // Luxury interior flooring
    const floorTileGeo = new THREE.PlaneGeometry(cabinW - 0.1, cabinD - 0.1);
    floorTileGeo.rotateX(-Math.PI / 2);
    const floorTileMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.2,
      roughness: 0.25
    });
    const floorTile = new THREE.Mesh(floorTileGeo, floorTileMat);
    floorTile.position.y = 0.205;
    cabinGroup.add(floorTile);

    // Cabin Roof Canopy
    const roofCanopyGeo = new THREE.BoxGeometry(cabinW, 0.22, cabinD);
    const roofCanopy = new THREE.Mesh(roofCanopyGeo, mullionMat);
    roofCanopy.position.y = cabinH - 0.11;
    roofCanopy.castShadow = true;
    cabinGroup.add(roofCanopy);

    // Roof maintenance safety railing on top of cabin
    const cabinRoofRail = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW - 0.2, 0.04, 0.04),
      this.railingMat
    );
    cabinRoofRail.position.set(0, cabinH + 0.65, -cHalfD + 0.15);
    cabinGroup.add(cabinRoofRail);

    // Roller guide assemblies on sides of cabin
    [-cHalfW - 0.05, cHalfW + 0.05].forEach((gx) => {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 0.18), frameMat);
      shoe.position.set(gx, cabinH - 0.1, -0.15);
      cabinGroup.add(shoe);

      const shoeBottom = shoe.clone();
      shoeBottom.position.y = 0.15;
      cabinGroup.add(shoeBottom);
    });

    // Vertical stainless steel corner columns
    const colGeo = new THREE.BoxGeometry(0.09, cabinH - 0.42, 0.09);
    const cColMat = stainlessDoorMat;
    [
      [-cHalfW + 0.045, -cHalfD + 0.045],
      [cHalfW - 0.045, -cHalfD + 0.045],
      [-cHalfW + 0.045, cHalfD - 0.045],
      [cHalfW - 0.045, cHalfD - 0.045]
    ].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(colGeo, cColMat);
      col.position.set(cx, cabinH / 2, cz);
      cabinGroup.add(col);
    });

    // Front Panoramic Glass (Facing outside North)
    const cFrontGlassGeo = new THREE.PlaneGeometry(cabinW - 0.18, cabinH - 0.45);
    const cabinGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      metalness: 0.1,
      roughness: 0.05,
      transmission: 0.8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const cFrontGlass = new THREE.Mesh(cFrontGlassGeo, cabinGlassMat);
    cFrontGlass.position.set(0, cabinH / 2, -cHalfD + 0.04);
    cabinGroup.add(cFrontGlass);

    // Side Panoramic Glass (Upper 70%) & Stainless Kickplate (Lower 30%)
    [-cHalfW + 0.04, cHalfW - 0.04].forEach((sx) => {
      const kickGeo = new THREE.BoxGeometry(0.04, 0.7, cabinD - 0.18);
      const kick = new THREE.Mesh(kickGeo, stainlessDoorMat);
      kick.position.set(sx, 0.2 + 0.35, 0);
      cabinGroup.add(kick);

      const sGlassGeo = new THREE.BoxGeometry(0.02, cabinH - 0.45 - 0.7, cabinD - 0.18);
      const sGlass = new THREE.Mesh(sGlassGeo, cabinGlassMat);
      sGlass.position.set(sx, 0.2 + 0.7 + (cabinH - 0.45 - 0.7) / 2, 0);
      cabinGroup.add(sGlass);
    });

    // Cabin Entrance Portal (Facing South towards landing doors)
    // CỬA KHÔNG DI CHUYỂN THEO THANG MÁY - Cabin chỉ có khung cổng mở (Doorway Portal),
    // các cánh cửa thang máy nằm cố định tại các tầng của tòa nhà.
    const portalJambGeo = new THREE.BoxGeometry(0.22, cabinH - 0.45, 0.06);
    const portalJambL = new THREE.Mesh(portalJambGeo, stainlessDoorMat);
    portalJambL.position.set(-cHalfW + 0.16, cabinH / 2, cHalfD - 0.03);
    cabinGroup.add(portalJambL);

    const portalJambR = portalJambL.clone();
    portalJambR.position.x = cHalfW - 0.16;
    cabinGroup.add(portalJambR);

    const portalHeader = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.18, 0.22, 0.06), stainlessDoorMat);
    portalHeader.position.set(0, cabinH - 0.33, cHalfD - 0.03);
    cabinGroup.add(portalHeader);

    // Interior Perimeter Tubular Chrome Handrail
    const hrGeoX = new THREE.CylinderGeometry(0.02, 0.02, cabinW - 0.35, 12);
    hrGeoX.rotateZ(Math.PI / 2);
    const hrFront = new THREE.Mesh(hrGeoX, this.railingMat);
    hrFront.position.set(0, 1.05, -cHalfD + 0.18);
    cabinGroup.add(hrFront);

    const hrGeoZ = new THREE.CylinderGeometry(0.02, 0.02, cabinD - 0.4, 12);
    hrGeoZ.rotateX(Math.PI / 2);
    const hrLeft = new THREE.Mesh(hrGeoZ, this.railingMat);
    hrLeft.position.set(-cHalfW + 0.18, 1.05, 0);
    cabinGroup.add(hrLeft);

    const hrRight = hrLeft.clone();
    hrRight.position.x = cHalfW - 0.18;
    cabinGroup.add(hrRight);

    // Car Operating Panel (COP) inside cabin
    const copGeo = new THREE.BoxGeometry(0.04, 1.3, 0.22);
    const cop = new THREE.Mesh(copGeo, mullionMat);
    cop.position.set(cHalfW - 0.12, 1.3, -0.4);
    cabinGroup.add(cop);

    [-0.3, -0.1, 0.1, 0.3].forEach((by) => {
      const btn = new THREE.Mesh(
        new THREE.PlaneGeometry(0.035, 0.035),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      btn.position.set(cHalfW - 0.098, 1.3 + by, -0.4);
      btn.rotateY(Math.PI / 2);
      cabinGroup.add(btn);
    });

    // Illuminated Ceiling Downlight Panel
    const ceilingLightGeo = new THREE.PlaneGeometry(cabinW - 0.6, cabinD - 0.6);
    ceilingLightGeo.rotateX(Math.PI / 2);
    const ceilingLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const ceilingLight = new THREE.Mesh(ceilingLightGeo, ceilingLightMat);
    ceilingLight.position.y = cabinH - 0.225;
    cabinGroup.add(ceilingLight);

    // Internal Warm Point Light illuminating the observation cabin
    const cabinInteriorLight = new THREE.PointLight(0xfff7ed, 1.6, 7.0, 1.2);
    cabinInteriorLight.position.set(0, cabinH - 0.5, 0);
    cabinGroup.add(cabinInteriorLight);

    // Initial position: parked at Level 2 (y = 7.6)
    cabinGroup.position.set(0, 7.6, -0.15);
    group.add(cabinGroup);

    // Smooth elevator animation function
    const topSheaveY = totalH - 0.2;
    const elevatorAnim = (time) => {
      // Loop cycle: ~20 seconds
      // Stops: Ground (0), F1 (3.8), F2 (7.6), Rooftop (11.4)
      const t = (time * 0.00035) % 4;
      const floorIdx = Math.floor(t);
      const frac = t - floorIdx;

      const floors = [0, floorH, floorH * 2, floorH * 3];
      const fromY = floors[floorIdx];
      const nextIdx = (floorIdx + 1) % 4;
      const toY = floors[nextIdx];

      let curY = fromY;
      if (frac > 0.45) {
        const moveFrac = (frac - 0.45) / 0.55;
        const ease = 0.5 - 0.5 * Math.cos(moveFrac * Math.PI);
        curY = fromY + (toY - fromY) * ease;
      }

      cabinGroup.position.y = curY;

      // Counterweight moves inversely
      const cwtY = totalH - curY * (11.4 / 14.0) - 2.0;
      counterweightGroup.position.y = Math.max(0.6, Math.min(totalH - 1.2, cwtY));

      // Suspension cables stretch to follow cabin top
      const cabinTopY = curY + cabinH - 0.1;
      const cableLen = Math.max(0.3, topSheaveY - cabinTopY);
      const cableMidY = cabinTopY + cableLen / 2;

      cableOffsets.forEach((cx, i) => {
        const cable = cableMeshes[i];
        cable.position.set(cx, cableMidY, -0.15);
        cable.scale.set(1, cableLen, 1);
      });
    };

    group.userData.updateElevator = elevatorAnim;
    this.elevatorUpdate = elevatorAnim;

    return group;
  }

  /** Alias to preserve compatibility with existing callers */
  createCenterStairTower(towerData) {
    return this.createElevatorTower(towerData);
  }

  /**
   * Rooftop Auxiliary Stair/Elevator Cabin (matching reference photos media_1790570061396.png & media_1790570100512.png)
   * Positioned on the rear parapet with concrete partition walls, overhanging canopy, and access door.
   */
  createRooftopKiosk(x = -6.0, z = -20.2) {
    const group = new THREE.Group();
    group.name = 'rooftop_auxiliary_cabin';
    group.position.set(x, 0, z);

    const w = 4.8;
    const h = 2.8;
    const d = 3.2;

    // 1. Concrete main cabin box: bê tông sáng 0xb0b2b0
    const boxGeo = new THREE.BoxGeometry(w, h, d);
    const box = new THREE.Mesh(boxGeo, this.materials.rooftopBox || this.materials.concreteWall);
    box.position.set(0, h / 2, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    // 2. Overhanging roof canopy slab: hộp máy nhỏ màu trắng ngà 0xd8d8d4
    const roofGeo = new THREE.BoxGeometry(w + 0.6, 0.22, d + 0.6);
    const roof = new THREE.Mesh(roofGeo, this.materials.rooftopMachine || this.materials.concreteWall);
    roof.position.set(0, h + 0.11, 0);
    roof.castShadow = true;
    group.add(roof);

    // 3. Entrance door facing South (towards parking stalls)
    const doorGeo = new THREE.BoxGeometry(1.2, 2.1, 0.08);
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.3
    });
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(-0.6, 1.05, d / 2 + 0.04);
    group.add(door);

    // 4. Glazed vent/window
    const winGeo = new THREE.BoxGeometry(1.4, 0.8, 0.08);
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.9,
      roughness: 0.1
    });
    const win = new THREE.Mesh(winGeo, winMat);
    win.position.set(1.1, 1.8, d / 2 + 0.04);
    group.add(win);

    return group;
  }

  /**
   * West End Wall (Image 1 - Right/West elevation with Large White Billboard & Stepped Retaining Wall)
   * - Giant white billboard cladding panel covering levels 1, 2, and rooftop parapet
   * - Open ground floor with concrete columns supporting the billboard
   * - Front section open with perimeter guardrails
   * - Stepped concrete retaining wall in the foreground
   */
  buildWestEndWall(dimensions) {
    const group = new THREE.Group();
    group.name = 'west_end_wall_cut';

    const halfW = dimensions.width / 2; // 43
    const wallX = -halfW; // -43

    // Billboard Panel: spans from North rear corner (Z = -21.2) to cut line (Z = 2.2)
    const zStart = -21.2;
    const zCut = 2.2;
    const panelDepth = zCut - zStart; // 23.4m
    const panelH = 9.2; // Y = 3.45 to 12.65 (covers Floor 1, Floor 2, and Rooftop parapet)
    const panelMidY = 3.45 + panelH / 2; // 8.05
    const panelMidZ = (zStart + zCut) / 2; // -9.5

    const upperWallMat = this.materials.whiteBillboard || this.materials.wallCladdingUpper;
    const topCapMat = this.materials.wallParapetCap || upperWallMat;
    const columnMat = this.materials.concreteColumns || this.materials.concreteWall;

    // 1. Large White Billboard Cladding Panel (Levels 1, 2, Rooftop parapet up to Z = 2.2)
    const panelGeo = new THREE.BoxGeometry(0.38, panelH, panelDepth);
    const panelMesh = new THREE.Mesh(panelGeo, upperWallMat);
    panelMesh.name = 'west_billboard_panel';
    panelMesh.position.set(wallX - 0.19, panelMidY, panelMidZ);
    panelMesh.castShadow = true;
    panelMesh.receiveShadow = true;
    group.add(panelMesh);

    // 2. Parapet Top Coping Cap along the billboard panel
    const topCapGeo = new THREE.BoxGeometry(0.55, 0.22, panelDepth + 0.2);
    const topCap = new THREE.Mesh(topCapGeo, topCapMat);
    topCap.name = 'west_billboard_topcap';
    topCap.position.set(wallX - 0.19, 12.65, panelMidZ);
    topCap.castShadow = true;
    group.add(topCap);

    // Lưu ý: Các cột biên hướng Tây (X = -42.675) đã được chuyển vào quản lý trực tiếp
    // bên trong từng floorGroup tương ứng ở FloorBuilder.buildFloorSlab, đảm bảo ẩn hiện
    // và nâng hạ hoàn toàn đồng bộ theo từng tầng khi cô lập tầng (isolate) hoặc bung tầng (explode).

    // 3. Stepped Concrete Retaining Wall in the foreground (User Image 1 bottom-left)
    const retWallGroup = new THREE.Group();
    retWallGroup.name = 'west_stepped_retaining_wall';
    const retMat = this.materials.concreteWallDark || this.materials.concreteWall;

    // Retaining wall segment 1 (running along Z from -21.0 to -11.0 at X ≈ -47.0)
    const retGeo1 = new THREE.BoxGeometry(0.35, 1.8, 10.0);
    const ret1 = new THREE.Mesh(retGeo1, retMat);
    ret1.position.set(-47.0, 0.9, -16.0);
    ret1.castShadow = true;
    retWallGroup.add(ret1);

    const retCap1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 10.2), topCapMat);
    retCap1.position.set(-47.0, 1.86, -16.0);
    retWallGroup.add(retCap1);

    // Angled end pier at the corner (X: -47.0, Z: -11.0)
    const pierGeo = new THREE.BoxGeometry(0.65, 2.2, 0.65);
    const pier = new THREE.Mesh(pierGeo, retMat);
    pier.position.set(-47.0, 1.1, -11.0);
    pier.castShadow = true;
    retWallGroup.add(pier);

    const pierCap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.15, 0.8), topCapMat);
    pierCap.position.set(-47.0, 2.25, -11.0);
    retWallGroup.add(pierCap);

    group.add(retWallGroup);

    return group;
  }

  /**
   * East End Wall (Image 2 - Left/East elevation with Stepped Concrete Cladding & Stair Tower)
   * - Tall vertical concrete shear wall on the rear corner (part of the emergency stair tower) with 2 doors
   * - Massive solid rectangular concrete cladding panel on the upper floors (levels 1, 2, rooftop parapet)
   * - Indented foundation base wall with dark concrete finish
   */
  buildEastEndWall(dimensions) {
    const group = new THREE.Group();
    group.name = 'east_end_wall_stepped';

    const halfW = dimensions.width / 2; // 43
    const wallX = halfW; // +43

    // 1. Large Upper Concrete Cladding Panel on East Face (Kéo dài từ z = -22.5 đến z = +21.0 chạm mép góc trước)
    const panelDepth = 43.5;
    const panelH = 9.05; // Y = 3.6 to 12.65
    const panelMidY = 3.6 + panelH / 2;
    const panelMidZ = (-22.5 + 21.0) / 2; // -0.75

    // 1. Large Upper Concrete Cladding Panel on East Face (PHẦN 1 - Mảng tường ốp lớn)
    const panelGeo = new THREE.BoxGeometry(0.38, panelH, panelDepth);
    const upperWallMat = this.materials.wallCladdingUpper || this.materials.whiteBillboard || this.materials.concreteWall;
    const panelMesh = new THREE.Mesh(panelGeo, upperWallMat);
    panelMesh.name = 'east_upper_cladding_panel';
    panelMesh.position.set(wallX + 0.19, panelMidY, panelMidZ);
    panelMesh.castShadow = true;
    panelMesh.receiveShadow = true;
    group.add(panelMesh);

    // Parapet top coping cap along the top edge of East wall (MŨ TƯỜNG TRÊN MÁI)
    const topCapGeo = new THREE.BoxGeometry(0.55, 0.22, panelDepth + 0.4);
    const topCapMat = this.materials.wallParapetCap || upperWallMat;
    const topCap = new THREE.Mesh(topCapGeo, topCapMat);
    topCap.name = 'east_upper_topcap';
    topCap.position.set(wallX + 0.19, 12.65, panelMidZ);
    topCap.castShadow = true;
    group.add(topCap);

    // 2. Indented Lower Foundation Base Wall (CHÂN ĐẾ TẦNG TRỆT)
    const baseConcreteMat = this.materials.wallBaseLower || this.materials.concreteWallDark || this.materials.concreteWall;
    const structRearMat = this.materials.wallStructureRear || this.materials.concreteWall;

    const portalCenterZ = 9.5;
    const portalW = 6.0;
    const portalH = 2.9;
    const portalMinZ = portalCenterZ - portalW / 2; // 6.5
    const portalMaxZ = portalCenterZ + portalW / 2; // 12.5

    // Đoạn tường phía sau (North segment: từ z = -22.5 đến z = 6.5, dài 29.0m)
    const rearLen = portalMinZ - (-22.5);
    const rearMidZ = (-22.5 + portalMinZ) / 2;
    const rearBaseGeo = new THREE.BoxGeometry(0.35, 3.6, rearLen);
    const rearBaseMesh = new THREE.Mesh(rearBaseGeo, baseConcreteMat);
    rearBaseMesh.position.set(wallX - 0.05, 1.8, rearMidZ);
    rearBaseMesh.castShadow = true;
    rearBaseMesh.receiveShadow = true;
    group.add(rearBaseMesh);

    // Đoạn tường phía trước (South segment: từ z = 12.5 đến z = +21.0 chạm góc trước, dài 8.5m)
    const frontLen = 21.0 - portalMaxZ;
    const frontMidZ = (portalMaxZ + 21.0) / 2;
    const frontBaseGeo = new THREE.BoxGeometry(0.35, 3.6, frontLen);
    const frontBaseMesh = new THREE.Mesh(frontBaseGeo, baseConcreteMat);
    frontBaseMesh.position.set(wallX - 0.05, 1.8, frontMidZ);
    frontBaseMesh.castShadow = true;
    frontBaseMesh.receiveShadow = true;
    group.add(frontBaseMesh);

    // Dầm đỡ trên đỉnh cổng ra (Overhead portal lintel beam: từ Y = 2.9 đến 3.6)
    const lintelH = 3.6 - portalH;
    const lintelGeo = new THREE.BoxGeometry(0.42, lintelH, portalW);
    const lintelMesh = new THREE.Mesh(lintelGeo, structRearMat);
    lintelMesh.position.set(wallX - 0.05, portalH + lintelH / 2, portalCenterZ);
    lintelMesh.castShadow = true;
    lintelMesh.receiveShadow = true;
    group.add(lintelMesh);

    // Hai trụ cổng (Portal jamb pillars) tạo khung kiến trúc vuông vức
    const jambGeo = new THREE.BoxGeometry(0.45, portalH, 0.45);
    [portalMinZ, portalMaxZ].forEach((jz) => {
      const jamb = new THREE.Mesh(jambGeo, structRearMat);
      jamb.position.set(wallX - 0.05, portalH / 2, jz);
      jamb.castShadow = true;
      jamb.receiveShadow = true;
      group.add(jamb);
    });

    // Reveal shadow slit between base and upper panel on East wall
    const slitGeo = new THREE.BoxGeometry(0.42, 0.12, panelDepth + 0.2);
    const slitMat = new THREE.MeshBasicMaterial({ color: 0x1e2023 });
    const slitMesh = new THREE.Mesh(slitGeo, slitMat);
    slitMesh.position.set(wallX + 0.05, 3.6, panelMidZ);
    group.add(slitMesh);

    // ── 3. BỨC TƯỜNG BÊ TÔNG MẶT TIỀN GÓC ĐÔNG NAM ──
    const seWallW = wallX - 34.8; // 8.2m
    const seWallMidX = (34.8 + wallX) / 2; // 38.9
    const seWallZ = 21.0;

    // A. Mảng tường bê tông phía trên
    const seUpperGeo = new THREE.BoxGeometry(seWallW, panelH, 0.38);
    const seUpperMat = this.materials.frontFacadeWall || upperWallMat;
    const seUpperMesh = new THREE.Mesh(seUpperGeo, seUpperMat);
    seUpperMesh.position.set(seWallMidX, panelMidY, seWallZ + 0.19);
    seUpperMesh.castShadow = true;
    seUpperMesh.receiveShadow = true;
    group.add(seUpperMesh);

    // B. Mũ dầm đỉnh tường (Top coping cap trên mái Y = 12.65)
    const seCapGeo = new THREE.BoxGeometry(seWallW + 0.38, 0.22, 0.55);
    const seCapMesh = new THREE.Mesh(seCapGeo, topCapMat);
    seCapMesh.position.set(seWallMidX + 0.09, 12.65, seWallZ + 0.19);
    seCapMesh.castShadow = true;
    group.add(seCapMesh);

    // C. Tường chân đế Tầng G
    const seBaseGeo = new THREE.BoxGeometry(seWallW, 3.6, 0.35);
    const seBaseMesh = new THREE.Mesh(seBaseGeo, baseConcreteMat);
    seBaseMesh.position.set(seWallMidX, 1.8, seWallZ - 0.05);
    seBaseMesh.castShadow = true;
    seBaseMesh.receiveShadow = true;
    group.add(seBaseMesh);

    // D. Khe chỉ bóng tối nằm ngang (Horizontal reveal slit tại Y = 3.6)
    const seSlitGeo = new THREE.BoxGeometry(seWallW + 0.2, 0.12, 0.42);
    const seSlitMesh = new THREE.Mesh(seSlitGeo, slitMat);
    seSlitMesh.position.set(seWallMidX, 3.6, seWallZ + 0.05);
    group.add(seSlitMesh);

    // 4. Architectural Pedestrian Access Doors on Ground Floor Walls
    // Thiết kế cửa 2 mặt đối xứng: Cả mặt trong và mặt ngoài đều có đầy đủ khung nẹp, cánh cửa,
    // thanh đẩy thoát hiểm inox và biển đèn EXIT dạ quang màu xanh lá đồng bộ 100%.
    const createFloorGPedestrianDoor = (x, z, rotY = 0, wallThickness = 0.35) => {
      const dGroup = new THREE.Group();
      dGroup.name = `floor_g_door_x${Math.round(x)}_z${Math.round(z)}`;

      const dW = 1.35;
      const dH = 2.4;
      const dThick = wallThickness + 0.09; // Xuyên suốt tường, nhô nhẹ ra cả 2 mặt trong và ngoài

      // Vật liệu khung, cánh, thanh đẩy và biển EXIT
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.6 });
      const barMat = this.steelMat || new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.9, roughness: 0.15 });
      const exitBoxMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

      // Khung thép chính xuyên tường (Thru-wall steel frame)
      const frameGeo = new THREE.BoxGeometry(dW + 0.16, dH + 0.08, dThick);
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.set(0, dH / 2, 0);
      dGroup.add(frame);

      // Cánh cửa kim loại (Door leaf)
      const leafGeo = new THREE.BoxGeometry(dW - 0.04, dH - 0.04, dThick + 0.02);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(0, dH / 2, 0);
      dGroup.add(leaf);

      // Chi tiết đồng nhất 100% trên CẢ HAI MẶT (MẶT NGOÀI +Z và MẶT TRONG -Z):
      // "chỗ nào có cửa bên ngoài, thì bên trong cũng phải có y như vậy"
      [-1, 1].forEach((side) => {
        const offsetZ = side * (dThick / 2 + 0.015);

        // A. Nẹp phào khung cửa (Architrave / casing trim)
        const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, dH + 0.10, 0.035), frameMat);
        trimL.position.set(-dW / 2 - 0.04, (dH + 0.04) / 2, offsetZ);
        dGroup.add(trimL);

        const trimR = trimL.clone();
        trimR.position.x = dW / 2 + 0.04;
        dGroup.add(trimR);

        const trimTop = new THREE.Mesh(new THREE.BoxGeometry(dW + 0.24, 0.08, 0.035), frameMat);
        trimTop.position.set(0, dH + 0.05, offsetZ);
        dGroup.add(trimTop);

        // B. Thanh thoát hiểm đẩy tay inox (Panic push bar handle)
        const barGeo = new THREE.CylinderGeometry(0.022, 0.022, dW * 0.72, 16);
        barGeo.rotateZ(Math.PI / 2);
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.position.set(0, 1.05, offsetZ + side * 0.04);
        dGroup.add(bar);

        // C. Biển thoát hiểm dạ quang màu xanh lá phát sáng (Illuminated Green Emergency Exit Sign)
        const exitBoxGeo = new THREE.BoxGeometry(0.65, 0.22, 0.06);
        const exitBox = new THREE.Mesh(exitBoxGeo, exitBoxMat);
        exitBox.position.set(0, dH + 0.18, offsetZ + side * 0.025);
        dGroup.add(exitBox);

        // Khung viền hộp biển thoát hiểm
        const exitFrameGeo = new THREE.BoxGeometry(0.69, 0.26, 0.04);
        const exitFrame = new THREE.Mesh(exitFrameGeo, frameMat);
        exitFrame.position.set(0, dH + 0.18, offsetZ + side * 0.015);
        dGroup.add(exitFrame);
      });

      dGroup.position.set(x, 0, z);
      dGroup.rotation.y = rotY;
      return dGroup;
    };

    // A. Cửa nhỏ trên bức tường hông phía Đông (East Wall X = +43.0):
    // Giữ lại 1 cửa phía sau (Near stairwell): Z = -15.0 (được tạo 2 mặt trong/ngoài đồng bộ)
    // Đã bỏ 2 cửa theo yêu cầu người dùng: cửa giữa (Z = -5.0) và cửa bên cổng xe ra (Z = 16.5)
    group.add(createFloorGPedestrianDoor(wallX - 0.05, -15.0, Math.PI / 2, 0.35));

    // B. Cửa nhỏ trên bức tường mặt tiền góc Đông Nam (Southeast Facade Wall X = 38.5, Z = 21.0)
    // Cũng được áp dụng đầy đủ chi tiết cả mặt trong và mặt ngoài đồng bộ
    group.add(createFloorGPedestrianDoor(38.5, seWallZ - 0.05, 0, 0.35));

    return group;
  }

  /**
   * 5. CỘT ĐÈN CHIẾU SÁNG 2 NHÁNH CONG (Double-Arm Curved Street Light Pole)
   * Đúng theo ảnh mẫu tham chiếu của người dùng:
   * - Thân cột tròn thon gọn bằng thép mạ kẽm / nhôm bạc sáng bóng (0xd4d8dd, metalness 0.85, roughness 0.22)
   * - Chân đế vành bích kim loại gọn gàng cắm trực tiếp xuống sàn, không dùng khối bê tông thô
   * - Đỉnh cột uốn cong mượt mà xòe ra 2 nhánh đối xứng vươn sang hai bên hàng xe đỗ (dọc trục Z)
   * - Đầu chóa đèn LED khí động học bo cong hướng xuống dưới, có mặt kính phát sáng
   */
  createLampPost(height = 6.4) {
    const group = new THREE.Group();
    group.name = 'rooftop_dual_curved_lamp';

    const poleMat = this.materials.lampPole || new THREE.MeshStandardMaterial({
      color: COLORS.lampPost || 0xd4d8dd,
      metalness: 0.85,
      roughness: 0.22
    });

    const emitterMat = this.materials.lampEmitter || new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff6e6,
      emissiveIntensity: 0.2,
      roughness: 0.05
    });

    // 1. Vành bích đế cột kim loại gắn sàn (Flange Base Plate & Collar)
    const basePlateGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.035, 16);
    const basePlate = new THREE.Mesh(basePlateGeo, poleMat);
    basePlate.position.y = 0.018;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    group.add(basePlate);

    const baseCollarGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.12, 16);
    const baseCollar = new THREE.Mesh(baseCollarGeo, poleMat);
    baseCollar.position.y = 0.07;
    baseCollar.castShadow = true;
    group.add(baseCollar);

    // 2. Thân cột chính thon dần lên cao (Slender Tapered Steel Mast)
    const mastH = height - 1.1; // Thân thẳng tới điểm uốn cong phân nhánh
    const poleGeo = new THREE.CylinderGeometry(0.048, 0.075, mastH, 16);
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    poleMesh.position.y = mastH / 2 + 0.12;
    poleMesh.castShadow = true;
    group.add(poleMesh);

    // Vòng ngàm khớp nối đỉnh cột
    const junctionY = mastH + 0.12;
    const junctionGeo = new THREE.CylinderGeometry(0.052, 0.048, 0.10, 16);
    const junction = new THREE.Mesh(junctionGeo, poleMat);
    junction.position.y = junctionY + 0.05;
    junction.castShadow = true;
    group.add(junction);

    // 3. Hai nhánh cần đèn uốn cong mượt mà (Twin Curved Arms branching along Z)
    [-1, 1].forEach((dir) => {
      // Đường cong CatmullRom tạo độ uốn cong mềm mại tự nhiên như ảnh mẫu
      const p0 = new THREE.Vector3(0, junctionY + 0.08, dir * 0.02);
      const p1 = new THREE.Vector3(0, junctionY + 0.38, dir * 0.16);
      const p2 = new THREE.Vector3(0, junctionY + 0.72, dir * 0.48);
      const p3 = new THREE.Vector3(0, junctionY + 0.96, dir * 0.90);
      const p4 = new THREE.Vector3(0, junctionY + 1.02, dir * 1.30);
      const p5 = new THREE.Vector3(0, junctionY + 0.95, dir * 1.55);

      const armCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4, p5]);
      const armGeo = new THREE.TubeGeometry(armCurve, 28, 0.028, 12, false);
      const armMesh = new THREE.Mesh(armGeo, poleMat);
      armMesh.castShadow = true;
      group.add(armMesh);

      // 4. Chóa đèn LED khí động học (Aerodynamic Streamlined LED Luminaire Head)
      const headGroup = new THREE.Group();
      headGroup.position.set(0, junctionY + 0.94, dir * 1.58);
      headGroup.rotation.x = dir * 0.09; // Hơi nghiêng nhẹ 5° hướng rọi xuống sàn

      // Khung vỏ chóa đèn (bo cong thuôn dài)
      const bodyW = 0.18;
      const bodyH = 0.065;
      const bodyL = 0.48;
      const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyL);
      const bodyMesh = new THREE.Mesh(bodyGeo, poleMat);
      bodyMesh.position.set(0, 0, dir * (bodyL / 2));
      bodyMesh.castShadow = true;
      headGroup.add(bodyMesh);

      // Nắp vòm khí động học bo tròn phía trên
      const topDomeGeo = new THREE.CylinderGeometry(bodyW * 0.42, bodyW * 0.5, bodyL, 12);
      topDomeGeo.rotateX(Math.PI / 2);
      const topDome = new THREE.Mesh(topDomeGeo, poleMat);
      topDome.position.set(0, bodyH * 0.4, dir * (bodyL / 2));
      topDome.castShadow = true;
      headGroup.add(topDome);

      // Đầu mũi chóa đèn bo tròn (Rounded Nose Cap)
      const noseGeo = new THREE.SphereGeometry(bodyW / 2, 12, 12);
      noseGeo.scale(1, 0.6, 1.2);
      const nose = new THREE.Mesh(noseGeo, poleMat);
      nose.position.set(0, 0, dir * (bodyL + 0.02));
      nose.castShadow = true;
      headGroup.add(nose);

      // Cổ nối phía sau ôm vào cần đèn
      const collarGeo = new THREE.CylinderGeometry(0.038, 0.046, 0.12, 12);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, poleMat);
      collar.position.set(0, 0, -dir * 0.04);
      headGroup.add(collar);

      // Mặt kính LED phát quang bên dưới (Glowing Optical Lens)
      const lensW = bodyW * 0.78;
      const lensL = bodyL * 0.76;
      const lensGeo = new THREE.PlaneGeometry(lensW, lensL);
      lensGeo.rotateX(Math.PI / 2);
      const lensMesh = new THREE.Mesh(lensGeo, emitterMat);
      lensMesh.position.set(0, -bodyH / 2 - 0.002, dir * (bodyL / 2));
      headGroup.add(lensMesh);

      group.add(headGroup);
    });

    return group;
  }

  /**
   * buildFloorGuardrails — Complete 4-sided perimeter safety barrier with precise door gaps.
   *
   * Gap locations (all measured in local floor XZ coords):
   *   NORTH wall (z = -halfD = -21):
   *     [G1] West Scissor Stair Tower door : x ∈ [-18.5, -11.5]  (3m doorway + side clearance)
   *     [G2] East Stair Portal – Level 1   : x ∈ [ 23.5,  27.5]  (door at x=25.5)
   *     [G3] East Stair Portal – Level 2   : x ∈ [ 30.2,  34.2]  (door at x=32.2)
   *   SOUTH wall (z = +halfD - rampOffset = +17.5, inner face of ramp wall):
   *     [G4] Right Turnaround Loop entrance : x ∈ [+17.0, +33.5]
   *     [G5] Left Turnaround Loop entrance  : x ∈ [-43.0, -30.0]  (west corner)
   *   WEST wall (x = -halfW = -43): full continuous (no openings on west end wall)
   *   EAST wall (x = +halfW = +43): solid concrete cladding — no railing needed
   */
  buildFloorGuardrails(width, depth, yLevel = 0, isRooftop = false, floorIndex = 1) {
    const group = new THREE.Group();
    group.name = `guardrails_${yLevel}`;

    const plankMat = this.guardrailPlankMat;
    const postMat = this.guardrailPostMat;
    const fasciaMat = this.guardrailFasciaMat;
    const railH = 1.08;
    const plankH = 0.28;
    const plankThick = 0.045;
    const topY = 0.88;
    const botY = 0.46;
    const halfW = width / 2;   // 43
    const halfD = depth / 2;   // 21
    const pz = halfD - 0.2; // 20.8 (outer perimeter behind south parking row)
    const nz = -halfD;      // -21.0

    // ── helpers ─────────────────────────────────────────────────────────────
    /** Horizontal segment running along X axis at fixed z */
    const segX = (x0, x1, z) => {
      const seg = new THREE.Group();
      const len = Math.abs(x1 - x0);
      if (len < 0.5) return seg;
      const mid = (x0 + x1) / 2;

      // 1. Thanh nan ngang dẹt bản rộng phía trên (Top wide plank)
      const topGeo = new THREE.BoxGeometry(len, plankH, plankThick);
      const top = new THREE.Mesh(topGeo, plankMat);
      top.position.set(mid, topY, z);
      top.castShadow = true;
      top.receiveShadow = true;
      seg.add(top);

      // 2. Thanh nan ngang dẹt bản rộng phía dưới (Bottom wide plank)
      const bot = new THREE.Mesh(topGeo, plankMat);
      bot.position.set(mid, botY, z);
      bot.castShadow = true;
      bot.receiveShadow = true;
      seg.add(bot);

      // 3. Viền dầm mép sàn bê tông trắng sáng (White fascia curb band)
      const fasciaGeo = new THREE.BoxGeometry(len, 0.35, 0.08);
      const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
      fascia.position.set(mid, -0.175, z);
      fascia.castShadow = true;
      fascia.receiveShadow = true;
      seg.add(fascia);

      // 4. Các cột đứng kim loại màu xám slate (Upright posts)
      const nPosts = Math.max(2, Math.ceil(len / 2.2));
      const postGeo = new THREE.BoxGeometry(0.075, railH, 0.075);
      for (let p = 0; p <= nPosts; p++) {
        const px = x0 + (p / nPosts) * (x1 - x0);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, railH / 2, z);
        post.castShadow = true;
        post.receiveShadow = true;
        seg.add(post);
      }
      return seg;
    };

    /** Horizontal segment running along Z axis at fixed x */
    const segZ = (z0, z1, x) => {
      const seg = new THREE.Group();
      const len = Math.abs(z1 - z0);
      if (len < 0.5) return seg;
      const mid = (z0 + z1) / 2;

      // 1. Thanh nan ngang dẹt bản rộng phía trên (Top wide plank)
      const topGeo = new THREE.BoxGeometry(plankThick, plankH, len);
      const top = new THREE.Mesh(topGeo, plankMat);
      top.position.set(x, topY, mid);
      top.castShadow = true;
      top.receiveShadow = true;
      seg.add(top);

      // 2. Thanh nan ngang dẹt bản rộng phía dưới (Bottom wide plank)
      const bot = new THREE.Mesh(topGeo, plankMat);
      bot.position.set(x, botY, mid);
      bot.castShadow = true;
      bot.receiveShadow = true;
      seg.add(bot);

      // 3. Viền dầm mép sàn bê tông trắng sáng (White fascia curb band)
      const fasciaGeo = new THREE.BoxGeometry(0.08, 0.35, len);
      const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
      fascia.position.set(x, -0.175, mid);
      fascia.castShadow = true;
      fascia.receiveShadow = true;
      seg.add(fascia);

      // 4. Các cột đứng kim loại màu xám slate (Upright posts)
      const nPosts = Math.max(2, Math.ceil(len / 2.2));
      const postGeo = new THREE.BoxGeometry(0.075, railH, 0.075);
      for (let p = 0; p <= nPosts; p++) {
        const pz = z0 + (p / nPosts) * (z1 - z0);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, railH / 2, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        seg.add(post);
      }
      return seg;
    };

    // ── FLOOR G (Ground / Tầng Trệt): Hàng rào mặt trước bảo vệ dãy đỗ xe Nam ──
    if (floorIndex === 0) {
      // Hàng rào chạy suốt phía sau dãy đỗ xe Nam từ x = -33.5 đến x = 34.8 (chạm tường góc Đông Nam mới):
      group.add(segX(-33.5, 34.8, pz));
      return group;
    }

    // ── NORTH wall (z = -halfD) ────────────────────────────────────────────
    // West end to scissor stair opening:
    group.add(segX(-halfW, -18.5, nz));

    if (isRooftop || floorIndex === 3) {
      // Rooftop: continuous guardrail from scissor stair opening all the way to the penthouse wall at x = 36.5.
      // Both x = 25.5 and x = 32.2 gaps are sealed. The rooftop door at x = 38.8 serves as the walkthrough.
      group.add(segX(-11.5, 36.5, nz));
    } else if (floorIndex === 2) {
      // Floor 2 (Level 2): Only open passage is the portal at x = 32.2 (x ∈ [31.0, 33.4]).
      // The x = 25.5 portal gap from Floor 1 is sealed with continuous railing!
      group.add(segX(-11.5, 31.0, nz));
      group.add(segX(33.4, 40.0, nz));
    } else {
      // Floor 1 (Level 1): Only open passage is the portal at x = 25.5 (x ∈ [24.3, 26.7]).
      // The x = 32.2 portal gap from Floor 2 is sealed with continuous railing!
      group.add(segX(-11.5, 24.3, nz));
      group.add(segX(26.7, 40.0, nz));
    }

    // ── WEST wall (x = -halfW) ───────────────────────────────────────────
    // Open front section: guardrail from cut edge (Z = 2.2) to South corner (Z = 20.8)
    group.add(segZ(2.2, pz, -halfW));

    // ── SOUTH wall & PERIMETER SEALING ───────────────────────────────────
    if (isRooftop) {
      // ROOFTOP: Full perimeter safety barrier along outer slab edge (z = +20.8)
      // Completely behind South parking row (cars end at z = 18.25), zero clipping!
      // Leaves gap for Tier 3 ramp entrance on the East side (x ∈ [25.5, 34.5]):
      group.add(segX(-halfW, 25.5, pz)); // West corner to ramp entrance
      // Đông lối vào (x > 34.8) và toàn bộ vách Đông đã được bức tường bê tông kiên cố che kín 100%!
    } else {
      // LOWER FLOORS (Floor 1, Floor 2):
      // 1. Fill the missing gap at Southwest corner: from west edge (-halfW = -43)
      //    to the outer concrete wall of the left entry road turn (-40.75):
      group.add(segX(-halfW, -40.75, pz));

      // 2. Behind South parking row: from left entry turn inner boundary (-33.5)
      //    to right entry turn inner boundary (+26.0), positioned at z = 20.8
      //    (completely behind the cars, zero clipping!):
      group.add(segX(-33.5, 26.0, pz));

      // 3. Đông Nam (x > 34.8) đã được bức tường bê tông mặt tiền che kín hoàn toàn, không cần lan can sắt!
    }

    return group;
  }
}
