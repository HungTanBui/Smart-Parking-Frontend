import * as THREE from 'three';

/**
 * FloorBuilder - Constructs the concrete slabs, column grid (InstancedMesh),
 * foundation apron, and basement retaining walls for all 5 floor levels.
 */
export class FloorBuilder {
  constructor(materials) {
    this.materials = materials;
  }

  /**
   * Builds the foundation ground apron surrounding the building at Ground level (Y=0)
   */
  buildGroundApron(buildingW, buildingD) {
    const apronW = buildingW + 44;
    const apronD = buildingD + 40;

    const group = new THREE.Group();
    group.name = 'ground_apron';

    const groundMat = this.materials.concreteGround || this.materials.concreteFloor;
    const slabH = 0.4;
    const posY = -slabH / 2; // Top face sits flush at y = 0.0

    const northD = (apronD - buildingD) / 2;
    const southD = northD;
    const westW = (apronW - buildingW) / 2;
    const eastW = westW;

    // Trải phẳng texture liền mạch 0..1 theo hệ tọa độ thế giới (Seamless World-space UV Mapping)
    // Đảm bảo toàn bộ mặt sân ngoại cảnh là một mảng bê tông liên tục, không bị lặp ô hay kẻ viền
    const applyWorldUVs = (geo, meshX, meshZ) => {
      const pos = geo.attributes.position;
      const normal = geo.attributes.normal;
      const uv = geo.attributes.uv;

      for (let i = 0; i < pos.count; i++) {
        const ny = normal.getY(i);
        if (ny > 0.5 || ny < -0.5) {
          // Mặt phẳng sàn ngang trên & dưới: map mượt mà 0..1 từ góc Tây Bắc (-apronW/2, -apronD/2) đến Đông Nam (+apronW/2, +apronD/2)
          const wx = pos.getX(i) + meshX;
          const wz = pos.getZ(i) + meshZ;
          const u = (wx + apronW / 2) / apronW;
          const v = (wz + apronD / 2) / apronD;
          uv.setXY(i, u, v);
        } else {
          // Các cạnh viền đứng
          const wy = pos.getY(i);
          uv.setXY(i, 0.5, (wy + slabH) / slabH);
        }
      }
      uv.needsUpdate = true;
    };

    // 1. North apron slab (rear: Z from -apronD/2 to -buildingD/2)
    const northPosX = 0;
    const northPosZ = -buildingD / 2 - northD / 2;
    const northGeo = new THREE.BoxGeometry(apronW, slabH, northD);
    applyWorldUVs(northGeo, northPosX, northPosZ);
    const northMesh = new THREE.Mesh(northGeo, groundMat);
    northMesh.position.set(northPosX, posY, northPosZ);
    northMesh.receiveShadow = true;
    group.add(northMesh);

    // 2. South apron slab (front: Z from buildingD/2 to apronD/2)
    const southPosX = 0;
    const southPosZ = buildingD / 2 + southD / 2;
    const southGeo = new THREE.BoxGeometry(apronW, slabH, southD);
    applyWorldUVs(southGeo, southPosX, southPosZ);
    const southMesh = new THREE.Mesh(southGeo, groundMat);
    southMesh.position.set(southPosX, posY, southPosZ);
    southMesh.receiveShadow = true;
    group.add(southMesh);

    // 3. West apron slab (left: X from -apronW/2 to -buildingW/2)
    const westPosX = -buildingW / 2 - westW / 2;
    const westPosZ = 0;
    const westGeo = new THREE.BoxGeometry(westW, slabH, buildingD);
    applyWorldUVs(westGeo, westPosX, westPosZ);
    const westMesh = new THREE.Mesh(westGeo, groundMat);
    westMesh.position.set(westPosX, posY, westPosZ);
    westMesh.receiveShadow = true;
    group.add(westMesh);

    // 4. East apron slab (right: X from buildingW/2 to apronW/2)
    const eastPosX = buildingW / 2 + eastW / 2;
    const eastPosZ = 0;
    const eastGeo = new THREE.BoxGeometry(eastW, slabH, buildingD);
    applyWorldUVs(eastGeo, eastPosX, eastPosZ);
    const eastMesh = new THREE.Mesh(eastGeo, groundMat);
    eastMesh.position.set(eastPosX, posY, eastPosZ);
    eastMesh.receiveShadow = true;
    group.add(eastMesh);

    // 5. Sub-foundation slab directly beneath Floor G slab (at y <= -0.35)
    // Supports Floor G underneath without any z-fighting at floor level (y = 0.0)
    const subGeo = new THREE.BoxGeometry(buildingW, slabH, buildingD);
    applyWorldUVs(subGeo, 0, 0);
    const subMesh = new THREE.Mesh(subGeo, groundMat);
    subMesh.position.set(0, -0.35 - slabH / 2, 0);
    subMesh.receiveShadow = true;
    group.add(subMesh);

    // 6. Khối bệ đúc chân đế kiến trúc 3D (Solid Foundation Podium Block - Quy chuẩn AGENTS.md 5.2)
    // Đồng bộ cấu trúc khối bệ đúc của bãi đỗ xe ngoài trời, tạo độ dày chân đế vững chắc, loại bỏ hoàn toàn cảm giác lơ lửng
    const plinthH = 3.5;
    const plinthGeo = new THREE.BoxGeometry(apronW - 0.1, plinthH, apronD - 0.1);
    const plinthMat = this.materials.podiumPlinthMat || this.materials.wallBaseLower;
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0, -slabH - plinthH / 2, 0);
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    group.add(plinthMesh);

    // Perimeter curb border outlining the facility grounds
    const curbMat = this.materials.concreteWall;
    const curbH = 0.22;
    const curbW = 0.5;

    // North curb (rear)
    const nCurbGeo = new THREE.BoxGeometry(apronW, curbH, curbW);
    const nCurb = new THREE.Mesh(nCurbGeo, curbMat);
    nCurb.position.set(0, 0.11, -apronD / 2);
    nCurb.castShadow = true;
    group.add(nCurb);

    // South curb (front)
    const sCurb = nCurb.clone();
    sCurb.position.z = apronD / 2;
    group.add(sCurb);

    // West curb
    const wCurbGeo = new THREE.BoxGeometry(curbW, curbH, apronD);
    const wCurb = new THREE.Mesh(wCurbGeo, curbMat);
    wCurb.position.set(-apronW / 2, 0.11, 0);
    wCurb.castShadow = true;
    group.add(wCurb);

    // East curb
    const eCurb = wCurb.clone();
    eCurb.position.x = apronW / 2;
    group.add(eCurb);

    return group;
  }

  /**
   * Builds an individual floor slab group
   * @param {object} floorData 
   * @param {object} dimensions 
   * @param {object} columnsGrid 
   */
  buildFloorSlab(floorData, dimensions, columnsGrid) {
    const { width, depth, slabThickness } = dimensions;
    const { elevation, isRooftop } = floorData;

    const floorGroup = new THREE.Group();
    floorGroup.name = `floor_group_${floorData.index}`;
    floorGroup.userData = {
      floorIndex: floorData.index,
      floorId: floorData.id,
      baseElevation: elevation,
      currentElevation: elevation,
      materials: []
    };

    // 1. Concrete Slab Mesh
    const slabGeo = new THREE.BoxGeometry(width, slabThickness, depth);
    const slabMesh = new THREE.Mesh(slabGeo, this.materials.concreteFloor);
    slabMesh.position.set(0, -slabThickness / 2, 0);
    slabMesh.receiveShadow = true;
    slabMesh.castShadow = true;
    floorGroup.add(slabMesh);
    floorGroup.userData.materials.push(this.materials.concreteFloor);

    // 2. Concrete Column Grid (InstancedMesh) - Columns stand on this slab and rise up
    if (!isRooftop) {
      const { sizeX = 0.65, sizeZ = 0.65, colX, colZ } = columnsGrid;
      const colHeight = dimensions.floorHeight - slabThickness;
      const colGeo = new THREE.BoxGeometry(sizeX, colHeight, sizeZ);
      const colMat = this.materials.concreteColumns || this.materials.concreteWall;

      const colPositions = [];
      const xList = colX || [-30.0, -18.0, -6.0, 6.0, 18.0, 30.0];
      const zList = colZ || [-17.8, -2.8, 2.8, 16.0];

      xList.forEach((x) => {
        zList.forEach((z) => {
          // Clear vehicle entrance zone at right ramp entry (x in [18, 34], z > 8)
          if (x >= 18.0 && x <= 34.0 && z > 8.0) return;

          // Clear vehicle entrance zone at left ramp entry (x <= -28, z > 8)
          if (x <= -28.0 && z > 8.0) return;

          // Clear area immediately in front of elevator door
          if (x >= -18.5 && x <= -11.5 && z < -18.5) return;

          colPositions.push({ x, z });
        });
      });

      // Cột biên hướng Tây (dọc theo X = -42.675) gắn trực tiếp vào floorGroup của từng tầng:
      // - Tầng G (index 0): 4 cột chịu lực toàn bộ chiều sâu (z: -17.8, -2.8, 2.8, 16.0)
      // - Tầng 1 & 2 (index 1 & 2): 2 cột ở đoạn thoáng phía trước billboard (z: 2.8, 16.0)
      const westColX = -42.675;
      if (floorData.index === 0) {
        [-17.8, -2.8, 2.8, 16.0].forEach((z) => {
          colPositions.push({ x: westColX, z });
        });
      } else if (floorData.index === 1 || floorData.index === 2) {
        [2.8, 16.0].forEach((z) => {
          colPositions.push({ x: westColX, z });
        });
      }

      if (colPositions.length > 0) {
        // 1. Thân cột chính (Column Shaft)
        const colInstanced = new THREE.InstancedMesh(colGeo, colMat, colPositions.length);
        colInstanced.name = `columns_floor_${floorData.index}`;
        colInstanced.castShadow = true;
        colInstanced.receiveShadow = true;

        // 2. Chân đế bệ cột mở rộng sát sàn (Wider Square Base Plinth)
        const plinthH = 0.08;
        const plinthGeo = new THREE.BoxGeometry(sizeX + 0.12, plinthH, sizeZ + 0.12);
        const plinthMat = this.materials.columnBase || colMat;
        const plinthInstanced = new THREE.InstancedMesh(plinthGeo, plinthMat, colPositions.length);
        plinthInstanced.name = `column_plinths_floor_${floorData.index}`;
        plinthInstanced.castShadow = true;
        plinthInstanced.receiveShadow = true;

        const dummy = new THREE.Object3D();
        colPositions.forEach((pos, cIdx) => {
          dummy.position.set(pos.x, colHeight / 2, pos.z);
          dummy.updateMatrix();
          colInstanced.setMatrixAt(cIdx, dummy.matrix);

          dummy.position.set(pos.x, plinthH / 2, pos.z);
          dummy.updateMatrix();
          plinthInstanced.setMatrixAt(cIdx, dummy.matrix);
        });
        colInstanced.instanceMatrix.needsUpdate = true;
        plinthInstanced.instanceMatrix.needsUpdate = true;
        floorGroup.add(colInstanced);
        floorGroup.add(plinthInstanced);
      }
    }

    // 3. Front Wall (West) & Tail Wall (East) Large Floor Code Lettering ("Ghi mỗi chữ cái thôi: G, F1, F2,...")
    // Yêu cầu: Chữ phải nằm ở giữa tường (Z = -0.75), Rooftop không cần ghi
    if (!isRooftop) {
      const floorIndex = floorData.index;
      const floorCodes = ['G', 'F1', 'F2'];
      const floorCode = floorCodes[floorIndex] || `F${floorIndex}`;

      const codeTex = this._createFloorCodeTexture(floorCode, '#facc15');

      // Chữ nhỏ gọn vừa vặn tầng (tầng cao 3.8m, chữ cao 1.9m, rộng 2.4m, nằm trọn vẹn trong tầng)
      const signW = 2.4;
      const signH = 1.9;
      // Nằm chính giữa chiều cao của tầng đó (từ sàn 0 lên 1.9m), tuyệt đối không vượt lên tầng khác
      const signY = 1.9;

      const faceGeo = new THREE.PlaneGeometry(signW, signH);
      const faceMat = new THREE.MeshBasicMaterial({
        map: codeTex,
        transparent: true,
        side: THREE.FrontSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });

      const wallMidZ = (-22.5 + 21.0) / 2; // -0.75 (Tâm chính giữa của bức tường theo trục Z)

      const createWallLetter = (xPos) => {
        const mesh = new THREE.Mesh(faceGeo, faceMat);
        mesh.name = `wall_code_${xPos < 0 ? 'front_west' : 'tail_east'}_floor_${floorIndex}`;
        mesh.position.set(xPos, signY, wallMidZ);
        // West wall (xPos < 0) faces East (+X): rotate Y by +PI/2
        // East wall (xPos > 0) faces West (-X): rotate Y by -PI/2
        mesh.rotation.y = xPos < 0 ? Math.PI / 2 : -Math.PI / 2;
        return mesh;
      };

      // A. Front Wall Letter (Mặt Tây X = -42.78, trên tường billboard của Tầng 1 và Tầng 2)
      if (floorIndex > 0) {
        const frontLetter = createWallLetter(-42.78);
        floorGroup.add(frontLetter);
      }

      // B. Tail Wall Letter (Mặt Đông X = +42.78, chính giữa bức tường đuôi)
      const tailLetter = createWallLetter(42.78);
      floorGroup.add(tailLetter);

      // 4. Interior Ceiling LED Light Fixtures (Bật sáng rực rỡ khi vào ban đêm - Night Mode)
      const ceilingLights = this.buildCeilingLights(floorIndex, dimensions);
      floorGroup.add(ceilingLights);
    }

    // Position entire floor at its starting elevation
    floorGroup.position.y = elevation;

    return floorGroup;
  }

  /**
   * Builds ceiling LED linear light fixtures for interior floor levels (Floor G, Floor 1, Floor 2)
   */
  buildCeilingLights(floorIndex, dimensions) {
    const group = new THREE.Group();
    group.name = `ceiling_lights_floor_${floorIndex}`;

    const housingGeo = new THREE.BoxGeometry(2.4, 0.04, 0.22);
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.5,
      metalness: 0.7
    });

    const lensGeo = new THREE.PlaneGeometry(2.3, 0.18);
    lensGeo.rotateX(Math.PI / 2); // Diffuser surface pointing down
    const lensMat = this.materials.interiorCeilingLight;

    // 3 dải đèn trần dọc chiều dài tòa nhà: Làn Bắc (z = -10), Làn Giữa (z = 0), Làn Nam (z = 10)
    const zRows = [-10.0, 0.0, 10.0];
    const xList = [-30.0, -20.0, -10.0, 0.0, 10.0, 20.0, 30.0];
    const lightY = dimensions.floorHeight - dimensions.slabThickness - 0.03; // Sát mép dưới của trần tầng trên (y ≈ 3.42)

    const positions = [];
    zRows.forEach((z) => {
      xList.forEach((x) => {
        // Tránh vị trí thang máy ở phía Bắc
        if (z < -8 && x >= -18.5 && x <= -11.5) return;
        positions.push(new THREE.Vector3(x, lightY, z));
      });
    });

    if (positions.length > 0) {
      const housingInstanced = new THREE.InstancedMesh(housingGeo, housingMat, positions.length);
      housingInstanced.castShadow = false;
      housingInstanced.receiveShadow = false;

      const lensInstanced = new THREE.InstancedMesh(lensGeo, lensMat, positions.length);
      lensInstanced.castShadow = false;
      lensInstanced.receiveShadow = false;

      const dummy = new THREE.Object3D();
      positions.forEach((pos, i) => {
        dummy.position.set(pos.x, pos.y + 0.02, pos.z);
        dummy.updateMatrix();
        housingInstanced.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pos.x, pos.y - 0.002, pos.z);
        dummy.updateMatrix();
        lensInstanced.setMatrixAt(i, dummy.matrix);
      });

      housingInstanced.instanceMatrix.needsUpdate = true;
      lensInstanced.instanceMatrix.needsUpdate = true;

      group.add(housingInstanced);
      group.add(lensInstanced);
    }

    return group;
  }

  /**
   * Helper: Large bold architectural floor code letter texture (G, F1, F2, F3)
   */
  _createFloorCodeTexture(code, textColor = '#facc15') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Large bold stencil architectural floor letter
    ctx.font = '900 320px "Segoe UI", "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Drop shadow for crisp contrast against concrete wall in all lighting conditions
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 6;

    ctx.fillStyle = textColor;
    ctx.fillText(code, 256, 256);

    // Subtle dark outer contour
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeText(code, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    return tex;
  }
}
