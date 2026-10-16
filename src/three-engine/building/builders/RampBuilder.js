import * as THREE from 'three';

/**
 * RampBuilder - Constructs the 3-Tier Parallel Facade Ramp System
 * Exactly matching Image 2 & User Request:
 * - 3 parallel straight sloping ramp runs (Ground -> F1 -> F2 -> Rooftop), all sloping in the same direction!
 * - Circled Area on the Left: Curved U-turn roadway access loops at Level 1 and Level 2
 *   providing the vehicle ramp entrance/ascent from each floor!
 * - Continuous vertical concrete columns forming the post-and-beam slotted facade grid.
 * - Rooftop entrance portal pylons with white sign panels.
 */
export class RampBuilder {
  constructor(materials) {
    this.materials = materials;
    this.rampWallMat = this.materials.rampWall || this.materials.concreteWall;
  }

  /**
   * Builds the complete 3-tier parallel facade ramp system attached to the building
   */
  buildFacadeSwitchbackRamp(config, floorHeight = 3.8) {
    const group = new THREE.Group();
    group.name = 'facade_parallel_ramp_system';

    const rampWidth = config.width || 5.5;
    const frontZ = 21.25;
    const halfW = rampWidth / 2;
    const rampZ = frontZ + halfW; // 24.0
    const floorZ = 16.0;
    const wallH = 1.15;

    const startX = -34;
    const endX = 28;
    const spanX = endX - startX; // 62m

    // 3 PARALLEL STRAIGHT RUNS sloping from left (startX) to right (endX):
    // Run 1: Ground (0) -> Level 1 (3.8)
    // Run 2: Level 1 (3.8) -> Level 2 (7.6)
    // Run 3: Level 2 (7.6) -> Rooftop (11.4)
    const runs = [
      {
        id: 1,
        fromX: startX,
        toX: endX,
        fromY: 0,
        toY: floorHeight,
        zPos: rampZ,
        roadLen: spanX,
        hasRightEntry: true
      },
      {
        id: 2,
        fromX: startX,
        toX: endX,
        fromY: floorHeight,
        toY: floorHeight * 2,
        zPos: rampZ,
        roadLen: spanX,
        hasLeftLoop: true,
        hasRightEntry: true
      },
      {
        id: 3,
        fromX: startX,
        toX: endX,
        fromY: floorHeight * 2,
        toY: floorHeight * 3,
        zPos: rampZ,
        roadLen: spanX,
        hasLeftLoop: true,
        hasRightEntry: true
      }
    ];

    const slopeAngle = Math.atan2(floorHeight, spanX);

    runs.forEach((run) => {
      const runGroup = new THREE.Group();
      runGroup.name = `parallel_ramp_run_${run.id}`;

      const runLen = run.roadLen;
      const midX = (run.fromX + run.toX) / 2;
      const midY = (run.fromY + run.toY) / 2;
      const currentZ = run.zPos;

      // 1. Inclined Roadway Slab
      const roadGeo = new THREE.BoxGeometry(runLen, 0.28, rampWidth);
      const roadMesh = new THREE.Mesh(roadGeo, this.materials.rampRoad || this.materials.concreteFloor);
      roadMesh.position.set(midX, midY, currentZ);
      roadMesh.rotation.z = slopeAngle;
      roadMesh.receiveShadow = true;
      roadMesh.castShadow = true;
      runGroup.add(roadMesh);

      // Faint White Center Dash Line on Ramp (Bỏ vạch vàng, dùng vạch trắng mờ)
      const lineGeo = new THREE.PlaneGeometry(runLen, 0.12);
      lineGeo.rotateX(-Math.PI / 2);
      const lineMesh = new THREE.Mesh(lineGeo, this.materials.rampMarking);
      lineMesh.position.set(midX, midY + 0.15, currentZ);
      lineMesh.rotation.z = slopeAngle;
      runGroup.add(lineMesh);

      // 2. Outer & Inner Inclined Concrete Parapet Walls (SOLID FLAT CONCRETE WALLS)
      const outerWallZ = currentZ + halfW;
      const innerWallZ = currentZ - halfW;

      // Outer solid flat parapet wall (phẳng kín liền khối, không phải hàng rào)
      const wallGeo = new THREE.BoxGeometry(runLen, wallH, 0.25);
      const outerWallMesh = new THREE.Mesh(wallGeo, this.rampWallMat);
      outerWallMesh.position.set(midX, midY + wallH / 2, outerWallZ);
      outerWallMesh.rotation.z = slopeAngle;
      outerWallMesh.castShadow = true;
      outerWallMesh.receiveShadow = true;
      runGroup.add(outerWallMesh);

      // Outer top handrail cap beam
      const topCapGeo = new THREE.BoxGeometry(runLen, 0.12, 0.28);
      const topCap = new THREE.Mesh(topCapGeo, this.rampWallMat);
      topCap.position.set(midX, midY + wallH + 0.06, outerWallZ);
      topCap.rotation.z = slopeAngle;
      topCap.castShadow = true;
      runGroup.add(topCap);

      // Inner solid flat parapet wall against building
      const inWall = new THREE.Mesh(wallGeo, this.rampWallMat);
      inWall.position.set(midX, midY + wallH / 2, innerWallZ);
      inWall.rotation.z = slopeAngle;
      inWall.castShadow = true;
      inWall.receiveShadow = true;
      runGroup.add(inWall);

      // Inner top handrail cap beam
      const inTopCap = new THREE.Mesh(topCapGeo, this.rampWallMat);
      inTopCap.position.set(midX, midY + wallH + 0.06, innerWallZ);
      inTopCap.rotation.z = slopeAngle;
      inTopCap.castShadow = true;
      runGroup.add(inTopCap);

      // 3. Right-end connection into parking floor (90-degree turn ending at the red line)
      if (run.hasRightEntry) {
        const rightTurn = this._createRightEntryTurn(run.toX, run.toY, rampZ, floorZ, rampWidth, wallH);
        rightTurn.name = `right_turnaround_run_${run.id}`;
        runGroup.add(rightTurn);
      }

      group.add(runGroup);
    });

    // 4. The 90-degree curved left-entry road turns connecting Floor 1 and Floor 2 into the ascending ramps,
    // terminating cleanly at the floor boundary (z = centerZ), exactly matching the right side!
    [
      { levelY: floorHeight, id: 'level_1_left_entry' },
      { levelY: floorHeight * 2, id: 'level_2_left_entry' }
    ].forEach((entryData) => {
      const leftTurn = this._createLeftEntryTurn(
        startX,
        entryData.levelY,
        rampZ,
        floorZ,
        rampWidth,
        wallH
      );
      leftTurn.name = entryData.id;
      group.add(leftTurn);
    });

    // 5. Continuous Vertical Concrete Columns forming the rhythmic structural facade
    // Spaced to match reference photo (aligned with sign pylons at -18.5 and 13.5, stopping before right entrance)
    const facadeColPositions = [-29.0, -18.5, -8.0, 2.8, 13.5, 22.0];
    const colW = 0.55;
    const colD = 0.35;

    const facadeColsGroup = new THREE.Group();
    facadeColsGroup.name = 'ramp_facade_columns';

    facadeColPositions.forEach((colX) => {
      // Height from ground level up past Tier 3 top beam
      const colBaseY = Math.max(0, (colX - startX) * (floorHeight / spanX));
      const colTopY = Math.min(floorHeight * 3 + wallH, floorHeight * 2 + (colX - startX) * (floorHeight / spanX) + wallH);
      const colH = colTopY - colBaseY;

      if (colH > 1.2) {
        const colGeo = new THREE.BoxGeometry(colW, colH, colD);
        const colMesh = new THREE.Mesh(colGeo, this.rampWallMat);
        colMesh.position.set(colX, colBaseY + colH / 2, rampZ + halfW + 0.08);
        colMesh.castShadow = true;
        colMesh.receiveShadow = true;
        facadeColsGroup.add(colMesh);
      }
    });
    group.add(facadeColsGroup);

    return group;
  }

  /**
   * Creates a 90-degree curved right-entry road turn connecting the ramp run
   * directly onto the floor deck heading North (terminating exactly at the user's red line mark).
   * Free of any obstructing columns in the entrance.
   */
  _createRightEntryTurn(anchorX, elevation, rampZ, floorZ, width, wallH) {
    const loopGroup = new THREE.Group();
    const halfW = width / 2;
    const centerZ = (rampZ + floorZ) / 2;
    const R_center = Math.abs(rampZ - floorZ) / 2;
    const R_in = R_center - halfW;
    const R_out = R_center + halfW;
    const slabThick = 0.28;
    const rampExt = 0.6;
    const wallThick = 0.24;

    // 1. Road Slab Geometry (Quarter-circle 90-degree curve ending at theta = 0 / z = centerZ)
    const roadShape = new THREE.Shape();
    roadShape.moveTo(anchorX - rampExt, centerZ + R_out);
    roadShape.lineTo(anchorX, centerZ + R_out);
    roadShape.absarc(anchorX, centerZ, R_out, Math.PI / 2, 0, true);
    roadShape.lineTo(anchorX + R_in, centerZ);
    roadShape.absarc(anchorX, centerZ, R_in, 0, Math.PI / 2, false);
    roadShape.lineTo(anchorX - rampExt, centerZ + R_in);
    roadShape.closePath();

    const roadGeo = new THREE.ExtrudeGeometry(roadShape, { depth: slabThick, bevelEnabled: false, curveSegments: 20 });
    roadGeo.rotateX(Math.PI / 2);
    const roadMesh = new THREE.Mesh(roadGeo, this.materials.rampRoad || this.materials.concreteFloor);
    roadMesh.position.set(0, elevation, 0);
    roadMesh.receiveShadow = true;
    roadMesh.castShadow = true;
    loopGroup.add(roadMesh);

    // 2. Faint White Centerline Marking (Curves 90 degrees to point North)
    const lineShape = new THREE.Shape();
    const lineW = 0.12;
    const R_line_out = R_center + lineW / 2;
    const R_line_in = R_center - lineW / 2;
    lineShape.moveTo(anchorX - rampExt, centerZ + R_line_out);
    lineShape.lineTo(anchorX, centerZ + R_line_out);
    lineShape.absarc(anchorX, centerZ, R_line_out, Math.PI / 2, 0, true);
    lineShape.lineTo(anchorX + R_line_in, centerZ);
    lineShape.absarc(anchorX, centerZ, R_line_in, 0, Math.PI / 2, false);
    lineShape.lineTo(anchorX - rampExt, centerZ + R_line_in);
    lineShape.closePath();

    const lineGeo = new THREE.ExtrudeGeometry(lineShape, { depth: 0.006, bevelEnabled: false, curveSegments: 20 });
    lineGeo.rotateX(Math.PI / 2);
    const lineMesh = new THREE.Mesh(lineGeo, this.materials.rampMarking);
    lineMesh.position.set(0, elevation + 0.006, 0);
    loopGroup.add(lineMesh);

    // 3. Outer Safety Barrier Wall & Top Handrail (Terminates cleanly at the red line)
    const outerWallShape = new THREE.Shape();
    outerWallShape.moveTo(anchorX - rampExt, centerZ + R_out);
    outerWallShape.lineTo(anchorX, centerZ + R_out);
    outerWallShape.absarc(anchorX, centerZ, R_out, Math.PI / 2, 0, true);
    outerWallShape.lineTo(anchorX + (R_out - wallThick), centerZ);
    outerWallShape.absarc(anchorX, centerZ, R_out - wallThick, 0, Math.PI / 2, false);
    outerWallShape.lineTo(anchorX - rampExt, centerZ + (R_out - wallThick));
    outerWallShape.closePath();

    const outerWallGeo = new THREE.ExtrudeGeometry(outerWallShape, { depth: wallH, bevelEnabled: false, curveSegments: 20 });
    outerWallGeo.rotateX(Math.PI / 2);
    const outerWallMesh = new THREE.Mesh(outerWallGeo, this.rampWallMat);
    outerWallMesh.position.set(0, elevation + wallH, 0);
    outerWallMesh.castShadow = true;
    outerWallMesh.receiveShadow = true;
    loopGroup.add(outerWallMesh);

    // Outer Handrail Top Cap Beam
    const railCapGeo = new THREE.ExtrudeGeometry(outerWallShape, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
    railCapGeo.rotateX(Math.PI / 2);
    const railCapMesh = new THREE.Mesh(railCapGeo, this.rampWallMat);
    railCapMesh.position.set(0, elevation + wallH + 0.12, 0);
    railCapMesh.castShadow = true;
    loopGroup.add(railCapMesh);

    // 4. Inner Safety Barrier Wall & Top Handrail
    const innerWallShape = new THREE.Shape();
    innerWallShape.moveTo(anchorX - rampExt, centerZ + (R_in + wallThick));
    innerWallShape.lineTo(anchorX, centerZ + (R_in + wallThick));
    innerWallShape.absarc(anchorX, centerZ, R_in + wallThick, Math.PI / 2, 0, true);
    innerWallShape.lineTo(anchorX + R_in, centerZ);
    innerWallShape.absarc(anchorX, centerZ, R_in, 0, Math.PI / 2, false);
    innerWallShape.lineTo(anchorX - rampExt, centerZ + R_in);
    innerWallShape.closePath();

    const innerWallGeo = new THREE.ExtrudeGeometry(innerWallShape, { depth: wallH, bevelEnabled: false, curveSegments: 20 });
    innerWallGeo.rotateX(Math.PI / 2);
    const innerWallMesh = new THREE.Mesh(innerWallGeo, this.rampWallMat);
    innerWallMesh.position.set(0, elevation + wallH, 0);
    innerWallMesh.castShadow = true;
    innerWallMesh.receiveShadow = true;
    loopGroup.add(innerWallMesh);

    // Inner Handrail Top Cap Beam
    const innerRailCapGeo = new THREE.ExtrudeGeometry(innerWallShape, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
    innerRailCapGeo.rotateX(Math.PI / 2);
    const innerRailCapMesh = new THREE.Mesh(innerRailCapGeo, this.rampWallMat);
    innerRailCapMesh.position.set(0, elevation + wallH + 0.12, 0);
    innerRailCapMesh.castShadow = true;
    loopGroup.add(innerRailCapMesh);

    // Completely clear entrance opening with no obstructing posts or columns!
    return loopGroup;
  }

  /**
   * Creates a 90-degree curved left-entry road turn connecting the floor deck heading South
   * onto the ascending ramp heading East (terminating cleanly at z = centerZ, exactly matching the right side).
   */
  _createLeftEntryTurn(anchorX, elevation, rampZ, floorZ, width, wallH) {
    const loopGroup = new THREE.Group();
    const halfW = width / 2;
    const centerZ = (rampZ + floorZ) / 2;
    const R_center = Math.abs(rampZ - floorZ) / 2;
    const R_in = R_center - halfW;
    const R_out = R_center + halfW;
    const slabThick = 0.28;
    const rampExt = 0.6;
    const wallThick = 0.24;

    // 1. Road Slab Geometry (Quarter-circle 90-degree curve from theta = PI/2 to PI)
    const roadShape = new THREE.Shape();
    roadShape.moveTo(anchorX + rampExt, centerZ + R_out);
    roadShape.lineTo(anchorX, centerZ + R_out);
    roadShape.absarc(anchorX, centerZ, R_out, Math.PI / 2, Math.PI, false);
    roadShape.lineTo(anchorX - R_in, centerZ);
    roadShape.absarc(anchorX, centerZ, R_in, Math.PI, Math.PI / 2, true);
    roadShape.lineTo(anchorX + rampExt, centerZ + R_in);
    roadShape.closePath();

    const roadGeo = new THREE.ExtrudeGeometry(roadShape, { depth: slabThick, bevelEnabled: false, curveSegments: 20 });
    roadGeo.rotateX(Math.PI / 2);
    const roadMesh = new THREE.Mesh(roadGeo, this.materials.rampRoad || this.materials.concreteFloor);
    roadMesh.position.set(0, elevation, 0);
    roadMesh.receiveShadow = true;
    roadMesh.castShadow = true;
    loopGroup.add(roadMesh);

    // 2. Faint White Centerline Marking (Curves 90 degrees)
    const lineShape = new THREE.Shape();
    const lineW = 0.12;
    const R_line_out = R_center + lineW / 2;
    const R_line_in = R_center - lineW / 2;
    lineShape.moveTo(anchorX + rampExt, centerZ + R_line_out);
    lineShape.lineTo(anchorX, centerZ + R_line_out);
    lineShape.absarc(anchorX, centerZ, R_line_out, Math.PI / 2, Math.PI, false);
    lineShape.lineTo(anchorX - R_line_in, centerZ);
    lineShape.absarc(anchorX, centerZ, R_line_in, Math.PI, Math.PI / 2, true);
    lineShape.lineTo(anchorX + rampExt, centerZ + R_line_in);
    lineShape.closePath();

    const lineGeo = new THREE.ExtrudeGeometry(lineShape, { depth: 0.006, bevelEnabled: false, curveSegments: 20 });
    lineGeo.rotateX(Math.PI / 2);
    const lineMesh = new THREE.Mesh(lineGeo, this.materials.rampMarking);
    lineMesh.position.set(0, elevation + 0.006, 0);
    loopGroup.add(lineMesh);

    // 3. Outer Safety Barrier Wall & Top Handrail (Terminates cleanly at z = centerZ)
    const outerWallShape = new THREE.Shape();
    outerWallShape.moveTo(anchorX + rampExt, centerZ + R_out);
    outerWallShape.lineTo(anchorX, centerZ + R_out);
    outerWallShape.absarc(anchorX, centerZ, R_out, Math.PI / 2, Math.PI, false);
    outerWallShape.lineTo(anchorX - (R_out - wallThick), centerZ);
    outerWallShape.absarc(anchorX, centerZ, R_out - wallThick, Math.PI, Math.PI / 2, true);
    outerWallShape.lineTo(anchorX + rampExt, centerZ + (R_out - wallThick));
    outerWallShape.closePath();

    const outerWallGeo = new THREE.ExtrudeGeometry(outerWallShape, { depth: wallH, bevelEnabled: false, curveSegments: 20 });
    outerWallGeo.rotateX(Math.PI / 2);
    const outerWallMesh = new THREE.Mesh(outerWallGeo, this.rampWallMat);
    outerWallMesh.position.set(0, elevation + wallH, 0);
    outerWallMesh.castShadow = true;
    outerWallMesh.receiveShadow = true;
    loopGroup.add(outerWallMesh);

    // Outer Handrail Top Cap Beam
    const railCapGeo = new THREE.ExtrudeGeometry(outerWallShape, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
    railCapGeo.rotateX(Math.PI / 2);
    const railCapMesh = new THREE.Mesh(railCapGeo, this.rampWallMat);
    railCapMesh.position.set(0, elevation + wallH + 0.12, 0);
    railCapMesh.castShadow = true;
    loopGroup.add(railCapMesh);

    // 4. Inner Safety Barrier Wall & Top Handrail (Terminates cleanly at z = centerZ)
    const innerWallShape = new THREE.Shape();
    innerWallShape.moveTo(anchorX + rampExt, centerZ + (R_in + wallThick));
    innerWallShape.lineTo(anchorX, centerZ + (R_in + wallThick));
    innerWallShape.absarc(anchorX, centerZ, R_in + wallThick, Math.PI / 2, Math.PI, false);
    innerWallShape.lineTo(anchorX - R_in, centerZ);
    innerWallShape.absarc(anchorX, centerZ, R_in, Math.PI, Math.PI / 2, true);
    innerWallShape.lineTo(anchorX + rampExt, centerZ + R_in);
    innerWallShape.closePath();

    const innerWallGeo = new THREE.ExtrudeGeometry(innerWallShape, { depth: wallH, bevelEnabled: false, curveSegments: 20 });
    innerWallGeo.rotateX(Math.PI / 2);
    const innerWallMesh = new THREE.Mesh(innerWallGeo, this.rampWallMat);
    innerWallMesh.position.set(0, elevation + wallH, 0);
    innerWallMesh.castShadow = true;
    innerWallMesh.receiveShadow = true;
    loopGroup.add(innerWallMesh);

    // Inner Handrail Top Cap Beam
    const innerRailCapGeo = new THREE.ExtrudeGeometry(innerWallShape, { depth: 0.12, bevelEnabled: false, curveSegments: 20 });
    innerRailCapGeo.rotateX(Math.PI / 2);
    const innerRailCapMesh = new THREE.Mesh(innerRailCapGeo, this.rampWallMat);
    innerRailCapMesh.position.set(0, elevation + wallH + 0.12, 0);
    innerRailCapMesh.castShadow = true;
    loopGroup.add(innerRailCapMesh);

    // Clean open entrance with no obstructing posts or columns
    return loopGroup;
  }
}
