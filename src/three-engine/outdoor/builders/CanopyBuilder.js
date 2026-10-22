import * as THREE from 'three';
import { TextureGenerator } from '../../building/builders/TextureGenerator.js';
import { COLORS } from '../data/colors.outdoor.js';

/**
 * CanopyBuilder - 8-Module Gable Teal Solar Canopies
 * Accurately modeled after the aerial reference photo:
 * - 2-pitched (Gable) roof structure with pale teal / cyan corrugated steel cladding
 * - Centered heavy steel columns supporting flared Y-trusses
 * - Integrated monocrystalline photovoltaic solar panel arrays along both roof slopes
 * - White perimeter fascia gutter trims and ridge caps
 * - High-efficiency warm LED linear lighting underneath each stall bay
 */
export class CanopyBuilder {
  constructor(materials) {
    this.materials = materials;
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Corrugated pale teal roof texture (broad standing seam panels)
    const tealRoofTex = TextureGenerator.createCorrugatedTealRoofTexture(512, 512);
    tealRoofTex.repeat.set(4, 4);

    this.tealRoofMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCanopyTeal || 0x95b9ba,
      map: tealRoofTex,
      roughness: 0.38,
      metalness: 0.28
    });

    // 2. White / silver perimeter trim & gutters
    this.fasciaTrimMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCanopyTrim || 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.20
    });

    // 3. Structural steel frame & support columns
    this.steelFrameMat = new THREE.MeshStandardMaterial({
      color: COLORS.outdoorCanopyFrame || 0xdbe2ea,
      roughness: 0.25,
      metalness: 0.45
    });

    this.columnBaseMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.65,
      metalness: 0.1
    });

    // 4. Photovoltaic solar panels (clean silicon cells, 2 busbars, anti-z-fighting offset)
    const solarTex = TextureGenerator.createSolarPanelTexture(512, 512);
    solarTex.repeat.set(2, 6);
    this.solarPanelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: solarTex,
      roughness: 0.18,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

    // 5. Linear LED under-canopy lighting
    this.ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: COLORS.outdoorLedWarm || 0xfff6e8,
      emissiveIntensity: 0.18, // Subtle during day, glows in night mode
      roughness: 0.1,
      metalness: 0.05
    });
  }

  /**
   * Builds the 8 gable teal solar canopies
   * @param {Array} canopies - Canopy modules config from OUTDOOR_LOT_CONFIG
   * @returns {Object} { group, ledMaterial }
   */
  buildAllCanopies(canopies) {
    const masterGroup = new THREE.Group();
    masterGroup.name = 'all_solar_canopies_system';

    // 1. Eight Double-Pitch Gable Canopies (Central 160 stalls)
    canopies.forEach((c) => {
      const moduleGroup = this.buildSingleGableCanopy(c);
      moduleGroup.name = `canopy_${c.code}`;
      masterGroup.add(moduleGroup);
    });

    // 2. Single-Wing Cantilever Canopies for Border Stalls ("mái che một bên bên cánh")
    // West Perimeter: 2 modules of 10 stalls (North & South)
    const westNorth = this.buildSingleWingCanopy({
      id: 'EW_N',
      x: -44.5,
      z: -22.5,
      length: 28.0,
      direction: '+X'
    });
    masterGroup.add(westNorth);

    // User requirement: "dãy dành cho xe điện" (South-West stalls are dedicated open-air EV charging bays)
    // The South-West perimeter canopy is omitted to match reference image photo.

    // East Perimeter: 2 modules of 10 stalls (North & South)
    const eastNorth = this.buildSingleWingCanopy({
      id: 'EE_N',
      x: 44.5,
      z: -22.5,
      length: 28.0,
      direction: '-X'
    });
    masterGroup.add(eastNorth);

    const eastSouth = this.buildSingleWingCanopy({
      id: 'EE_S',
      x: 44.5,
      z: 22.5,
      length: 28.0,
      direction: '-X'
    });
    masterGroup.add(eastSouth);

    // North Perimeter: 1 continuous module of 32 stalls along Z = -48.4
    const northCanopy = this.buildSingleWingCanopy({
      id: 'EN',
      x: 0.0,
      z: -48.4,
      length: 83.2,
      direction: '+Z',
      isAlongX: true
    });
    masterGroup.add(northCanopy);

    return {
      group: masterGroup,
      ledMaterial: this.ledMat
    };
  }

  /**
   * Builds a single-wing / cantilever solar canopy covering perimeter edge stalls
   * ("mái che một bên bên cánh thôi")
   */
  buildSingleWingCanopy({ x, z, length, width = 5.6, direction = '+X', isAlongX = false, id = '' }) {
    const group = new THREE.Group();
    group.name = `single_wing_canopy_${id || direction}`;

    const ridgeY = 4.15; // High end at rear
    const eaveY = 3.55;  // Low end at front
    const slopeAngle = Math.atan2(ridgeY - eaveY, width); // ~6.1 degrees

    if (!isAlongX) {
      // ══════════════════════════════════════════════════════════════
      // NORTH-SOUTH ROWS (WEST OR EAST PERIMETER BAYS)
      // ══════════════════════════════════════════════════════════════
      // User requirement: "các cột của mái che ở các slot viền ngoài đang dính vào slot, tôi muốn nó nằm bên ngoài."
      // Stalls extend ±2.6m from center line (rear boundary at ±47.1m)
      // Moving colX to ±47.7m (x ± 3.2) puts columns safely outside the stall lines!
      const isFacingEast = direction === '+X'; // West row: cars face East, rear at West
      const colX = isFacingEast ? x - 3.2 : x + 3.2; // Columns outside of stalls
      const frontX = isFacingEast ? x + 2.8 : x - 2.8;
      const roofCenterX = (colX - 0.4 + frontX) / 2;
      const roofWidthX = Math.abs(frontX - (colX - 0.4)); // ~6.4m cantilever span

      const numCols = Math.max(2, Math.round(length / 7.2));
      const colSpacing = (length - 4.0) / (numCols - 1);
      const startZ = z - ((numCols - 1) * colSpacing) / 2;

      const colGeo = new THREE.BoxGeometry(0.50, 3.8, 0.50);
      const baseGeo = new THREE.BoxGeometry(0.80, 0.4, 0.80);

      for (let i = 0; i < numCols; i++) {
        const cz = startZ + i * colSpacing;

        // Base plinth
        const base = new THREE.Mesh(baseGeo, this.columnBaseMat);
        base.position.set(colX, 0.2, cz);
        base.castShadow = false;
        group.add(base);

        // Steel column
        const col = new THREE.Mesh(colGeo, this.steelFrameMat);
        col.position.set(colX, 0.4 + 1.9, cz);
        col.castShadow = true;
        group.add(col);

        // Cantilever arm reaching forward over cars
        const armLen = roofWidthX;
        const armGeo = new THREE.BoxGeometry(armLen, 0.24, 0.25);
        const arm = new THREE.Mesh(armGeo, this.steelFrameMat);
        const armMidX = (colX + frontX) / 2;
        arm.position.set(armMidX, 3.8, cz);
        arm.rotation.z = isFacingEast ? -slopeAngle : slopeAngle;
        arm.castShadow = false;
        group.add(arm);

        // Diagonal brace strut from column to cantilever arm
        const braceGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8);
        const brace = new THREE.Mesh(braceGeo, this.steelFrameMat);
        const braceAngle = isFacingEast ? -Math.PI / 4 : Math.PI / 4;
        brace.position.set(isFacingEast ? colX + 0.95 : colX - 0.95, 3.1, cz);
        brace.rotation.z = braceAngle;
        group.add(brace);
      }

      // Longitudinal spine beam along rear columns
      const spineGeo = new THREE.BoxGeometry(0.30, 0.30, length);
      const spine = new THREE.Mesh(spineGeo, this.steelFrameMat);
      spine.position.set(colX, ridgeY - 0.1, z);
      spine.castShadow = false;
      group.add(spine);

      // Single-pitch roof plane
      const slopeHypot = Math.hypot(roofWidthX, ridgeY - eaveY);
      const roofSlab = this._createRoofSlope(slopeHypot, length);
      roofSlab.position.set(roofCenterX, (ridgeY + eaveY) / 2, z);
      roofSlab.rotation.z = isFacingEast ? -slopeAngle : slopeAngle;
      group.add(roofSlab);

      // Front fascia gutter
      const gutterGeo = new THREE.BoxGeometry(0.20, 0.28, length + 0.1);
      const gutter = new THREE.Mesh(gutterGeo, this.fasciaTrimMat);
      gutter.position.set(frontX, eaveY, z);
      gutter.castShadow = false;
      group.add(gutter);

      // Rear ridge cap
      const capGeo = new THREE.BoxGeometry(0.25, 0.14, length + 0.1);
      const cap = new THREE.Mesh(capGeo, this.fasciaTrimMat);
      cap.position.set(isFacingEast ? colX - 0.4 : colX + 0.4, ridgeY, z);
      group.add(cap);

      // Photovoltaic solar panel array on single pitch
      const solarW = 2.6;
      const solarL = length - 1.4;
      const solarArray = this._createSolarArray(solarW, solarL);
      const solarDist = 1.6;
      const sX = isFacingEast
        ? (colX - 0.4) + solarDist * Math.cos(slopeAngle)
        : (colX + 0.4) - solarDist * Math.cos(slopeAngle);
      const sY = ridgeY - solarDist * Math.sin(slopeAngle) + 0.08; // 0.08m clearance completely eliminates z-fighting
      solarArray.position.set(sX, sY, z);
      solarArray.rotation.z = isFacingEast ? -slopeAngle : slopeAngle;
      group.add(solarArray);

      // Linear LED warm lighting underneath
      const led = this._createLedStrip(length - 2.0);
      led.position.set(x, 3.45, z);
      group.add(led);

    } else {
      // ══════════════════════════════════════════════════════════════
      // EAST-WEST ROW (CONTINUOUS NORTH PERIMETER BAYS)
      // ══════════════════════════════════════════════════════════════
      // Stalls at Z = -48.4, cars face South (+Z), rear at North (-Z) (rear boundary at Z = -51.0)
      // Moving colZ to -51.6m (z - 3.2) puts columns safely outside the stall lines!
      const colZ = z - 3.2; // Columns outside of stalls at Z ≈ -51.6
      const frontZ = z + 2.8; // Front eave at Z ≈ -45.6
      const roofCenterZ = (colZ - 0.4 + frontZ) / 2;
      const roofDepthZ = Math.abs(frontZ - (colZ - 0.4)); // ~6.4m cantilever span

      const numCols = Math.max(4, Math.round(length / 7.2));
      const colSpacing = (length - 6.0) / (numCols - 1);
      const startX = x - ((numCols - 1) * colSpacing) / 2;

      const colGeo = new THREE.BoxGeometry(0.50, 3.8, 0.50);
      const baseGeo = new THREE.BoxGeometry(0.80, 0.4, 0.80);

      for (let i = 0; i < numCols; i++) {
        const cx = startX + i * colSpacing;

        // Base plinth
        const base = new THREE.Mesh(baseGeo, this.columnBaseMat);
        base.position.set(cx, 0.2, colZ);
        base.castShadow = true;
        group.add(base);

        // Steel column
        const col = new THREE.Mesh(colGeo, this.steelFrameMat);
        col.position.set(cx, 0.4 + 1.9, colZ);
        col.castShadow = true;
        group.add(col);

        // Cantilever arm reaching forward towards South (+Z)
        const armGeo = new THREE.BoxGeometry(0.25, 0.24, roofDepthZ);
        const arm = new THREE.Mesh(armGeo, this.steelFrameMat);
        arm.position.set(cx, 3.8, roofCenterZ);
        arm.rotation.x = slopeAngle;
        arm.castShadow = true;
        group.add(arm);

        // Diagonal brace
        const braceGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8);
        const brace = new THREE.Mesh(braceGeo, this.steelFrameMat);
        brace.position.set(cx, 3.1, colZ + 0.95);
        brace.rotation.x = Math.PI / 4;
        group.add(brace);
      }

      // Longitudinal spine beam along rear columns
      const spineGeo = new THREE.BoxGeometry(length, 0.30, 0.30);
      const spine = new THREE.Mesh(spineGeo, this.steelFrameMat);
      spine.position.set(x, ridgeY - 0.1, colZ);
      spine.castShadow = true;
      group.add(spine);

      // Single-pitch roof plane along X
      const slopeHypot = Math.hypot(roofDepthZ, ridgeY - eaveY);
      const roofSlab = new THREE.Group();
      const slabGeo = new THREE.BoxGeometry(length, 0.08, slopeHypot);
      const slab = new THREE.Mesh(slabGeo, this.tealRoofMat);
      slab.castShadow = true;
      slab.receiveShadow = true;
      roofSlab.add(slab);

      // Gable ends at East and West tips
      const endGeo = new THREE.BoxGeometry(0.1, 0.16, slopeHypot);
      const endW = new THREE.Mesh(endGeo, this.fasciaTrimMat);
      endW.position.set(-length / 2, 0, 0);
      roofSlab.add(endW);
      const endE = new THREE.Mesh(endGeo, this.fasciaTrimMat);
      endE.position.set(length / 2, 0, 0);
      roofSlab.add(endE);

      roofSlab.position.set(x, (ridgeY + eaveY) / 2, roofCenterZ);
      roofSlab.rotation.x = slopeAngle;
      group.add(roofSlab);

      // Front gutter along South eave
      const gutterGeo = new THREE.BoxGeometry(length + 0.1, 0.28, 0.20);
      const gutter = new THREE.Mesh(gutterGeo, this.fasciaTrimMat);
      gutter.position.set(x, eaveY, frontZ);
      gutter.castShadow = true;
      group.add(gutter);

      // Rear ridge cap along North ridge
      const capGeo = new THREE.BoxGeometry(length + 0.1, 0.14, 0.25);
      const cap = new THREE.Mesh(capGeo, this.fasciaTrimMat);
      cap.position.set(x, ridgeY, colZ - 0.4);
      group.add(cap);

      // Photovoltaic solar panel array (stretching across the North row)
      const solarGeo = new THREE.PlaneGeometry(length - 2.0, 3.0);
      solarGeo.rotateX(-Math.PI / 2);
      const solarArray = new THREE.Mesh(solarGeo, this.solarPanelMat);
      const solarDist = 1.9;
      const sZ = (colZ - 0.4) + solarDist * Math.cos(slopeAngle);
      const sY = ridgeY - solarDist * Math.sin(slopeAngle) + 0.08;
      solarArray.position.set(x, sY, sZ);
      solarArray.rotation.x = slopeAngle;
      group.add(solarArray);

      // Linear LED warm lighting underneath
      const ledGeo = new THREE.BoxGeometry(length - 2.0, 0.06, 0.18);
      const ledMesh = new THREE.Mesh(ledGeo, this.ledMat);
      ledMesh.position.set(x, 3.45, z);
      group.add(ledMesh);
    }

    return group;
  }

  /**
   * Builds a single 20-slot double-bay gable canopy module
   * Length in Z = 28m (10 stalls × 2.7m + margins), Width in X = 12m (covers East & West stalls)
   * Ridge apex at Y ≈ 4.3m, eaves at Y ≈ 3.5m
   */
  buildSingleGableCanopy(c) {
    const group = new THREE.Group();
    const lengthZ = 28.0;
    const totalWidthX = 12.0;
    const halfWidthX = totalWidthX / 2; // 6.0m
    const numCols = 4;
    const ridgeY = 4.35;
    const eaveY = 3.55;
    const slopeAngle = Math.atan2(ridgeY - eaveY, halfWidthX); // ~7.6 degrees

    // 1. Central Structural Columns & Y-Trusses (4 columns along Z center line X = c.x)
    const colSpacing = (lengthZ - 6.0) / (numCols - 1); // ~7.33m spacing
    const startZ = c.z - ((numCols - 1) * colSpacing) / 2;

    const colGeo = new THREE.BoxGeometry(0.55, 3.8, 0.55);
    const baseGeo = new THREE.BoxGeometry(0.85, 0.4, 0.85);

    for (let i = 0; i < numCols; i++) {
      const z = startZ + i * colSpacing;

      // Concrete base plinth
      const base = new THREE.Mesh(baseGeo, this.columnBaseMat);
      base.position.set(c.x, 0.2, z);
      base.castShadow = false;
      base.receiveShadow = true;
      group.add(base);

      // Steel vertical column shaft
      const col = new THREE.Mesh(colGeo, this.steelFrameMat);
      col.position.set(c.x, 0.4 + 1.9, z);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      // Y-Truss cross beam assembly supporting the two roof slopes
      const yTruss = this._createYTruss(halfWidthX, ridgeY - 3.8);
      yTruss.position.set(c.x, 3.8, z);
      group.add(yTruss);
    }

    // 2. Longitudinal Ridge Spine Beam
    const ridgeBeamGeo = new THREE.BoxGeometry(0.35, 0.35, lengthZ);
    const ridgeBeam = new THREE.Mesh(ridgeBeamGeo, this.steelFrameMat);
    ridgeBeam.position.set(c.x, ridgeY - 0.1, c.z);
    ridgeBeam.castShadow = false;
    group.add(ridgeBeam);

    // 3. Gable Roof Wings (Pitched corrugated teal steel roofs)
    // Slope length
    const slopeHypot = Math.hypot(halfWidthX, ridgeY - eaveY);

    // West Roof Pitch (slopes down to West: -X)
    const westPitch = this._createRoofSlope(slopeHypot, lengthZ);
    westPitch.position.set(c.x - halfWidthX / 2, (ridgeY + eaveY) / 2, c.z);
    westPitch.rotation.z = slopeAngle;
    group.add(westPitch);

    // East Roof Pitch (slopes down to East: +X)
    const eastPitch = this._createRoofSlope(slopeHypot, lengthZ);
    eastPitch.position.set(c.x + halfWidthX / 2, (ridgeY + eaveY) / 2, c.z);
    eastPitch.rotation.z = -slopeAngle;
    group.add(eastPitch);

    // 4. White Ridge Cap along apex
    const capGeo = new THREE.BoxGeometry(0.6, 0.12, lengthZ + 0.1);
    const ridgeCap = new THREE.Mesh(capGeo, this.fasciaTrimMat);
    ridgeCap.position.set(c.x, ridgeY + 0.05, c.z);
    ridgeCap.castShadow = false;
    group.add(ridgeCap);

    // 5. White Fascia Gutters along Eaves (West & East edges)
    const gutterGeo = new THREE.BoxGeometry(0.2, 0.28, lengthZ + 0.1);

    const westGutter = new THREE.Mesh(gutterGeo, this.fasciaTrimMat);
    westGutter.position.set(c.x - halfWidthX, eaveY, c.z);
    westGutter.castShadow = false;
    group.add(westGutter);

    const eastGutter = new THREE.Mesh(gutterGeo, this.fasciaTrimMat);
    eastGutter.position.set(c.x + halfWidthX, eaveY, c.z);
    eastGutter.castShadow = false;
    group.add(eastGutter);

    // 6. Photovoltaic Solar Panel Arrays on each pitch
    // Accurately matches reference photo: solar panels run as a 2.8m strip along the upper ridge,
    // leaving the lower ~3m of teal corrugated steel roofing exposed along the eaves.
    const solarWidth = 2.8;
    const solarDistFromRidge = 1.8;
    const solarLen = lengthZ - 1.6;

    // West solar strip
    const solarW = this._createSolarArray(solarWidth, solarLen);
    const solarWX = c.x - solarDistFromRidge * Math.cos(slopeAngle);
    const solarWY = ridgeY - solarDistFromRidge * Math.sin(slopeAngle) + 0.08;
    solarW.position.set(solarWX, solarWY, c.z);
    solarW.rotation.z = slopeAngle;
    group.add(solarW);

    // East solar strip
    const solarE = this._createSolarArray(solarWidth, solarLen);
    const solarEX = c.x + solarDistFromRidge * Math.cos(slopeAngle);
    const solarEY = ridgeY - solarDistFromRidge * Math.sin(slopeAngle) + 0.08;
    solarE.position.set(solarEX, solarEY, c.z);
    solarE.rotation.z = -slopeAngle;
    group.add(solarE);

    // 7. Under-canopy Linear LED strip fixtures (illuminates parked cars)
    const ledW = this._createLedStrip(lengthZ - 2.0);
    ledW.position.set(c.x - 2.8, 3.4, c.z);
    group.add(ledW);

    const ledE = this._createLedStrip(lengthZ - 2.0);
    ledE.position.set(c.x + 2.8, 3.4, c.z);
    group.add(ledE);

    return group;
  }

  /**
   * Y-Truss cantilever arms connecting the column top to the two roof slopes
   */
  _createYTruss(halfW, deltaY) {
    const group = new THREE.Group();

    // Central connector block
    const hubGeo = new THREE.BoxGeometry(0.65, 0.35, 0.65);
    const hub = new THREE.Mesh(hubGeo, this.steelFrameMat);
    group.add(hub);

    // West cantilever arm
    const armGeoW = new THREE.BoxGeometry(halfW, 0.22, 0.25);
    const armW = new THREE.Mesh(armGeoW, this.steelFrameMat);
    armW.position.set(-halfW / 2, deltaY / 2, 0);
    armW.rotation.z = Math.atan2(deltaY, halfW);
    armW.castShadow = false;
    group.add(armW);

    // East cantilever arm
    const armGeoE = new THREE.BoxGeometry(halfW, 0.22, 0.25);
    const armE = new THREE.Mesh(armGeoE, this.steelFrameMat);
    armE.position.set(halfW / 2, deltaY / 2, 0);
    armE.rotation.z = -Math.atan2(deltaY, halfW);
    armE.castShadow = false;
    group.add(armE);

    return group;
  }

  /**
   * Creates a single pitched roof plane with corrugated teal cladding
   */
  _createRoofSlope(widthX, lengthZ) {
    const group = new THREE.Group();

    // Main roof slab
    const slabGeo = new THREE.BoxGeometry(widthX, 0.08, lengthZ);
    const slab = new THREE.Mesh(slabGeo, this.tealRoofMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // End caps (North and South gables)
    const endGeo = new THREE.BoxGeometry(widthX, 0.16, 0.1);
    const endN = new THREE.Mesh(endGeo, this.fasciaTrimMat);
    endN.position.set(0, 0, -lengthZ / 2);
    group.add(endN);

    const endS = new THREE.Mesh(endGeo, this.fasciaTrimMat);
    endS.position.set(0, 0, lengthZ / 2);
    group.add(endS);

    return group;
  }

  /**
   * Photovoltaic solar array mesh
   */
  _createSolarArray(widthX, lengthZ) {
    const geo = new THREE.PlaneGeometry(widthX, lengthZ);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.solarPanelMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Linear LED under-canopy lighting fixture
   */
  _createLedStrip(lengthZ) {
    const group = new THREE.Group();

    const troughGeo = new THREE.BoxGeometry(0.18, 0.06, lengthZ);
    const trough = new THREE.Mesh(troughGeo, this.steelFrameMat);
    group.add(trough);

    const lensGeo = new THREE.BoxGeometry(0.12, 0.03, lengthZ - 0.2);
    const lens = new THREE.Mesh(lensGeo, this.ledMat);
    lens.position.set(0, -0.03, 0);
    group.add(lens);

    return group;
  }
}
