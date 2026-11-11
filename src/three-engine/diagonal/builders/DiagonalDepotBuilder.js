import * as THREE from 'three';

/**
 * DiagonalDepotBuilder - Dựng chính xác cụm mô hình 3D theo ảnh cận cảnh thực tế:
 * 1. Tòa Nhà Xưởng & Văn Phòng đặt ở Góc Trên Cùng Phía Bắc Bên Phải (North-East Corner):
 *    - KHÔNG có vỉa hè/bệ bê tông ở đằng trước, nằm trực tiếp trên mặt nhựa đường với vạch kẻ sọc trắng-đen sát chân tường
 *    - Khối xưởng bên trái có 4 cửa cuốn màu đỏ sẫm, 4 đèn pha chiếu vệt sáng trắng xuống mặt đường, cửa phụ đỏ, cọc nón cam, biển hiệu
 *    - Mái nhà phẳng màu trắng sáng kết hợp tấm mái xám phía sau, kèm mái che khung thép 6 cột bên hông trái
 *    - Khối văn phòng 2 tầng bên phải nhô ra phía trước, ốp mảng tường màu đỏ gạch (terracotta) chữ H, cửa sổ phát sáng, hàng cọc tiêu đỏ-trắng và vạch giới hạn tốc độ (10)
 * 2. Khu Vực Phía Bắc Bên Trái (North-West): Bố trí 2 Tòa Nhà Vệ Sinh hướng mặt về phía Nam.
 * 3. Mẫu Ghế Ngồi / Chòi Nghỉ Có Mái Che Phẳng (Canopy Seating Shelter - khớp ảnh thứ 2):
 *    - Mái phẳng chữ nhật màu xám đen, 6 cột vuông (2 hàng × 3 cột) đặt trên 2 dải bệ bê tông bo tròn 2 đầu
 *    - Ở giữa có dải bệ ghế ngồi bê tông bo tròn 2 đầu kèm trụ tròn ở mũi
 *    - Thay thế vào vị trí nhà vệ sinh phía Nam và bố trí dọc 2 bên cánh Tây & Đông.
 */
export class DiagonalDepotBuilder {
  constructor() {
    this._initMaterials();
  }

  _initMaterials() {
    // 1. Tường tôn/panel gợn sóng dọc màu ghi xám pha kem nhạt (khớp ảnh cận cảnh)
    const corrugatedTex = this._createCorrugatedWallTexture('#c6cab9', '#b8bca9');
    corrugatedTex.repeat.set(12, 2);
    this.corrugatedWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: corrugatedTex,
      roughness: 0.65,
      metalness: 0.12
    });

    // 2. Mảng tường ốp màu đỏ gạch / nâu đất (Terracotta Brick-Red Cladding ở khối văn phòng)
    const redCladTex = this._createCorrugatedWallTexture('#8f493a', '#7c3d30');
    redCladTex.repeat.set(4, 2);
    this.terracottaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: redCladTex,
      roughness: 0.62,
      metalness: 0.10
    });

    // 3. Mái bằng màu trắng sáng (Bright White Flat Roof)
    this.whiteRoofMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.05
    });

    // 4. Phần mái xám phía sau nhà xưởng (Rear Grey Roof Panel)
    const greyRoofTex = this._createCorrugatedWallTexture('#9aa0a6', '#888e94');
    greyRoofTex.repeat.set(8, 4);
    this.greyRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: greyRoofTex,
      roughness: 0.68,
      metalness: 0.15
    });

    // 5. Cửa cuốn màu đỏ sẫm công nghiệp (Dark Crimson Rollup Doors)
    const rollupTex = this._createRollupDoorTexture();
    this.redRollupMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rollupTex,
      roughness: 0.52,
      metalness: 0.28
    });

    // 6. Cửa phụ nhân viên màu đỏ gạch
    this.smallRedDoorMat = new THREE.MeshStandardMaterial({
      color: 0x99382e,
      roughness: 0.55,
      metalness: 0.18
    });

    // 7. Khung thép & cột màu đen xám than (Canopy Pillars & Beams)
    this.darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x22252a,
      roughness: 0.55,
      metalness: 0.58
    });

    // 8. Mái phẳng màu xám đen của Chòi Ghế Ngồi (Canopy Flat Roof)
    this.canopyRoofMat = new THREE.MeshStandardMaterial({
      color: 0x484d54,
      roughness: 0.50,
      metalness: 0.35
    });

    // 9. Bệ bê tông bo tròn 2 đầu (Rounded Concrete Curb / Bench Islands)
    this.concreteIslandMat = new THREE.MeshStandardMaterial({
      color: 0x7b8087,
      roughness: 0.78,
      metalness: 0.06
    });
    this.concreteIslandEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x383c42,
      roughness: 0.82,
      metalness: 0.08
    });

    // 10. Cửa sổ tầng 2 phát sáng trắng ấm & cửa sổ tầng 1 kính sáng
    this.glowWindowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 0.95,
      roughness: 0.15
    });
    this.lowerWindowMat = new THREE.MeshStandardMaterial({
      color: 0xcce3f5,
      emissive: 0x8ab4d8,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.65
    });

    // 11. Vật liệu cọc tiêu đỏ-trắng & nón giao thông cam
    this.coneOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xe65100,
      roughness: 0.45
    });
    this.greenBinMat = new THREE.MeshStandardMaterial({
      color: 0x2e7d32,
      roughness: 0.55
    });

    // 12. Vật liệu màu xám kiến trúc cho các thanh băng ghế nghỉ ngơi (Slate Grey Bench Slats)
    const greySlatTex = this._createCorrugatedWallTexture('#949ba3', '#7f8790');
    greySlatTex.repeat.set(4, 1);
    this.benchWoodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: greySlatTex,
      roughness: 0.48,
      metalness: 0.24
    });
  }

  _createCorrugatedWallTexture(c1, c2) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 256, 256);

    const stripes = 32;
    const w = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = c2;
      ctx.fillRect(i * w, 0, w * 0.38, 256);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  _createRollupDoorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#732222';
    ctx.fillRect(0, 0, 256, 256);

    const slats = 28;
    const h = 256 / slats;
    for (let i = 0; i < slats; i++) {
      const y = i * h;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(0, y, 256, 1.5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(0, y + h - 2, 256, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 1. Dựng Tòa Nhà Xưởng & Văn Phòng tại GÓC TRÊN CÙNG PHÍA BẮC BÊN PHẢI (North-East Corner):
   *    - Không có vỉa hè/bệ bê tông đằng trước
   *    - Giống 100% ảnh cận cảnh người dùng gửi
   */
  buildNorthEastDepotBuilding() {
    const group = new THREE.Group();
    group.name = 'northeast_depot_building';

    // Đặt sát góc Đông Bắc: X từ +3.5m đến +50.5m, Z từ -69.5m đến -51.5m
    const hallW = 25.0; // X: +9.0 đến +34.0 (center X = 21.5)
    const hallD = 14.0; // Z: -68.5 đến -54.5 (center Z = -61.5)
    const hallH = 6.0;
    const hallX = 21.5;
    const hallZ = -61.5;
    const hallFrontZ = hallZ + hallD / 2; // -54.5

    // --- A. KHỐI XƯỞNG CHÍNH 4 CỬA CUỐN ĐỎ ---
    const hallGeo = new THREE.BoxGeometry(hallW, hallH, hallD);
    const hallMesh = new THREE.Mesh(hallGeo, this.corrugatedWallMat);
    hallMesh.position.set(hallX, hallH / 2, hallZ);
    hallMesh.castShadow = true;
    hallMesh.receiveShadow = true;
    group.add(hallMesh);

    // Mái nhà xưởng 2 mảng: Mảng trắng chữ L phía trước/trái + Mảng xám chữ nhật phía sau/phải
    const roofFrontGeo = new THREE.BoxGeometry(hallW + 0.3, 0.22, hallD * 0.56);
    const roofFront = new THREE.Mesh(roofFrontGeo, this.whiteRoofMat);
    roofFront.position.set(hallX, hallH + 0.11, hallZ + hallD * 0.22);
    group.add(roofFront);

    const roofLeftBackGeo = new THREE.BoxGeometry(hallW * 0.35, 0.22, hallD * 0.44);
    const roofLeftBack = new THREE.Mesh(roofLeftBackGeo, this.whiteRoofMat);
    roofLeftBack.position.set(hallX - hallW * 0.325, hallH + 0.11, hallZ - hallD * 0.28);
    group.add(roofLeftBack);

    const roofGreyBackGeo = new THREE.BoxGeometry(hallW * 0.65, 0.18, hallD * 0.44);
    const roofGreyBack = new THREE.Mesh(roofGreyBackGeo, this.greyRoofMat);
    roofGreyBack.position.set(hallX + hallW * 0.175, hallH + 0.09, hallZ - hallD * 0.28);
    group.add(roofGreyBack);

    // 4 CỬA CUỐN ĐỎ SẪM + 4 ĐÈN PHA CHIẾU VỆT SÁNG TRÒN TRÊN MẶT NHỰA ĐƯỜNG
    const doorXList = [13.8, 18.0, 22.2, 26.4];
    const doorW = 3.3;
    const doorH = 3.7;
    const lightPoolTex = this._createSpotlightPoolTexture();
    const lightPoolMat = new THREE.MeshBasicMaterial({
      map: lightPoolTex,
      transparent: true,
      depthWrite: false
    });

    doorXList.forEach((dx) => {
      // Hốc khung cửa tối màu
      const frameGeo = new THREE.BoxGeometry(doorW + 0.26, doorH + 0.15, 0.18);
      const frame = new THREE.Mesh(frameGeo, this.darkSteelMat);
      frame.position.set(dx, doorH / 2, hallFrontZ + 0.02);
      group.add(frame);

      // Tấm cửa cuốn đỏ sẫm
      const doorGeo = new THREE.PlaneGeometry(doorW, doorH);
      const door = new THREE.Mesh(doorGeo, this.redRollupMat);
      door.position.set(dx, doorH / 2, hallFrontZ + 0.12);
      group.add(door);

      // Đèn pha gắn tường phía trên mỗi cửa cuốn
      const fixtureGeo = new THREE.BoxGeometry(0.46, 0.18, 0.28);
      const fixture = new THREE.Mesh(fixtureGeo, this.darkSteelMat);
      fixture.position.set(dx, doorH + 0.55, hallFrontZ + 0.16);
      group.add(fixture);

      const bulbGeo = new THREE.PlaneGeometry(0.38, 0.18);
      bulbGeo.rotateX(Math.PI / 2);
      const bulb = new THREE.Mesh(bulbGeo, this.glowWindowMat);
      bulb.position.set(dx, doorH + 0.45, hallFrontZ + 0.18);
      group.add(bulb);

      // Vệt sáng trắng elip dưới mặt đường ngay trước cửa cuốn (khớp ảnh mẫu)
      const poolGeo = new THREE.PlaneGeometry(3.8, 2.8);
      poolGeo.rotateX(-Math.PI / 2);
      const pool = new THREE.Mesh(poolGeo, lightPoolMat);
      pool.position.set(dx, 0.028, hallFrontZ + 1.25);
      group.add(pool);
    });

    // Cửa phụ đỏ bên trái Door 1 & bên phải Door 4
    [10.5, 29.5].forEach((sdx) => {
      const sDoorGeo = new THREE.BoxGeometry(0.95, 2.15, 0.12);
      const sDoor = new THREE.Mesh(sDoorGeo, this.smallRedDoorMat);
      sDoor.position.set(sdx, 1.075, hallFrontZ + 0.04);
      group.add(sDoor);
    });

    // Cửa sổ ngang đôi bên phải cửa phụ thứ 2
    const sideWinFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.05, 0.12),
      this.darkSteelMat
    );
    sideWinFrame.position.set(32.0, 1.95, hallFrontZ + 0.04);
    group.add(sideWinFrame);

    const sideWinGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.85),
      this.lowerWindowMat
    );
    sideWinGlass.position.set(32.0, 1.95, hallFrontZ + 0.11);
    group.add(sideWinGlass);

    // 3 Cọc nón giao thông màu cam phía bên trái nhà xưởng
    [
      { x: 6.5, z: hallFrontZ + 1.6 },
      { x: 7.8, z: hallFrontZ + 1.6 },
      { x: 9.1, z: hallFrontZ + 0.6 }
    ].forEach((c) => {
      group.add(this._createTrafficCone(c.x, c.z));
    });

    // --- B. MÁI CHE PHẲNG GẮN LIỀN BÊN TRÁI NHÀ XƯỞNG (Dài bằng đúng chiều dài bức tường hallD = 14.0m) ---
    const leftShelter = this.createCanopySeatingShelter(5.2, hallZ, 0, false, hallD);
    group.add(leftShelter);

    // --- C. KHỐI VĂN PHÒNG 2 TẦNG BÊN PHẢI (NHÔ RA PHÍA TRƯỚC + ỐP ĐỎ GẠCH CHỮ H) ---
    const offW = 16.0; // X: +34.0 đến +50.0 (center X = 42.0)
    const offD = 17.2; // Z: -68.5 đến -51.3 (nhô ra trước 3.2m so với xưởng!)
    const offH = 6.5;
    const offX = 42.0;
    const offZ = -59.9;
    const offFrontZ = offZ + offD / 2; // -51.3

    const offBody = new THREE.Mesh(
      new THREE.BoxGeometry(offW, offH, offD),
      this.corrugatedWallMat
    );
    offBody.position.set(offX, offH / 2, offZ);
    offBody.castShadow = true;
    offBody.receiveShadow = true;
    group.add(offBody);

    // Mái trắng phẳng khối văn phòng
    const offRoof = new THREE.Mesh(
      new THREE.BoxGeometry(offW + 0.3, 0.24, offD + 0.3),
      this.whiteRoofMat
    );
    offRoof.position.set(offX, offH + 0.12, offZ);
    group.add(offRoof);

    // Mảng ốp màu đỏ gạch (Terracotta) mặt tiền văn phòng đúng bố cục ảnh mẫu:
    // 2 dải cột đứng đỏ gạch + mảng ngang lớn ở giữa + mảng chân tường dưới cửa sổ
    const leftTerracottaCol = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, offH - 0.8, 0.08),
      this.terracottaMat
    );
    leftTerracottaCol.position.set(38.0, (offH - 0.8) / 2, offFrontZ + 0.02);
    group.add(leftTerracottaCol);

    const rightTerracottaCol = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, offH - 0.8, 0.08),
      this.terracottaMat
    );
    rightTerracottaCol.position.set(46.0, (offH - 0.8) / 2, offFrontZ + 0.02);
    group.add(rightTerracottaCol);

    const midTerracottaBand = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.45, 0.08),
      this.terracottaMat
    );
    midTerracottaBand.position.set(offX, 3.15, offFrontZ + 0.02);
    group.add(midTerracottaBand);

    const leftSpandrel = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.8, 0.07),
      this.terracottaMat
    );
    leftSpandrel.position.set(35.8, 2.6, offFrontZ + 0.015);
    group.add(leftSpandrel);

    const rightSpandrel = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.8, 0.07),
      this.terracottaMat
    );
    rightSpandrel.position.set(48.2, 2.6, offFrontZ + 0.015);
    group.add(rightSpandrel);

    // Hốc cửa chính thụt vào ở giữa tầng 1 văn phòng
    const entryRecess = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.4, 0.25),
      this.darkSteelMat
    );
    entryRecess.position.set(offX, 1.2, offFrontZ - 0.02);
    group.add(entryRecess);

    // 4 Cửa sổ phát sáng trắng tầng 2 & 4 cửa sổ kính tầng 1 (chia 2 cánh)
    const winXCoords = [35.8, 38.0, 46.0, 48.2];
    winXCoords.forEach((wx) => {
      // Cửa sổ tầng 2 (phát sáng trắng rực)
      group.add(this._createDividedWindow(wx, 4.45, offFrontZ + 0.07, 1.25, 1.10, this.glowWindowMat));
      // Cửa sổ tầng 1
      group.add(this._createDividedWindow(wx, 1.45, offFrontZ + 0.07, 1.25, 1.10, this.lowerWindowMat));
    });

    // Biển hiệu lớn "GARAGE" đặt chính giữa mặt tiền tầng 2 khối nhà bên phải (đúng vị trí khoanh đỏ)
    group.add(this._createGarageSignboard(offX, 4.75, offFrontZ + 0.08));

    // Thùng rác xanh lá nhỏ ở góc phải văn phòng
    const greenBin = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.95, 0.55),
      this.greenBinMat
    );
    greenBin.position.set(50.3, 0.475, offFrontZ - 0.2);
    group.add(greenBin);

    // --- D. VẠCH KẺ SỌC TRẮNG-ĐEN SÁT CHÂN TƯỜNG + HÀNG CỌC TIÊU ĐỎ-TRẮNG + BIỂN TỐC ĐỘ (10) ---
    // 1. Vạch sọc trước nhà xưởng
    group.add(this._createZebraStrip(hallX, hallFrontZ + 0.42, hallW, 0.65));
    // 2. Vạch sọc đoạn gấp khúc nối xưởng sang văn phòng
    group.add(this._createZebraStrip(34.0, (hallFrontZ + offFrontZ) / 2 + 0.2, 0.65, 3.4));
    // 3. Vạch sọc trước khối văn phòng
    group.add(this._createZebraStrip(offX, offFrontZ + 0.42, offW, 0.65));

    // Hàng cọc tiêu đỏ-trắng nhỏ dọc vạch sọc trước văn phòng & xưởng
    for (let bx = 33.8; bx <= 49.6; bx += 1.75) {
      group.add(this._createRedWhiteMiniPost(bx, offFrontZ + 0.82));
    }
    [10.0, 29.0, 31.2, 33.4].forEach((bx) => {
      group.add(this._createRedWhiteMiniPost(bx, hallFrontZ + 0.82));
    });

    // Mũi tên trắng chỉ hướng & Vòng tròn giới hạn tốc độ (10) sơn trực tiếp trên nhựa đường
    const speed10Tex = this._createSpeed10Texture();
    const speed10Geo = new THREE.PlaneGeometry(2.6, 2.6);
    speed10Geo.rotateX(-Math.PI / 2);
    const speed10Mesh = new THREE.Mesh(
      speed10Geo,
      new THREE.MeshBasicMaterial({ map: speed10Tex, transparent: true, depthWrite: false })
    );
    speed10Mesh.position.set(30.5, 0.025, -48.2);
    group.add(speed10Mesh);

    const arrowTex = this._createRoadArrowTexture();
    const arrowGeo = new THREE.PlaneGeometry(4.2, 1.2);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMesh = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false })
    );
    arrowMesh.position.set(18.5, 0.025, -50.2);
    group.add(arrowMesh);

    return group;
  }

  /**
   * 2. Dựng 2 Tòa Nhà Vệ Sinh ở Góc Trên Cùng Bên Trái (North-West Corner),
   *    nằm sát ngay bờ tường góc trái và quay mặt về hướng Đông (rotY = 0):
   *    - 1 Tòa dành cho Nữ (phía Bắc, Z = -65.8m)
   *    - 1 Tòa dành cho Nam (phía Nam, Z = -54.2m)
   */
  buildNorthWestRestrooms(restroomBuilder) {
    const group = new THREE.Group();
    group.name = 'northwest_twin_restrooms';

    // Đặt sát bờ tường góc Tây Bắc (X = -48.6m), xếp dọc theo bờ tường trái và quay mặt về hướng Đông (rotY = 0)
    // Tòa 1 (phía Bắc): Nhà vệ sinh Nữ (Women)
    const wcWomen = restroomBuilder.createRestroomBuilding(-48.6, -65.8, 0, 'women');
    wcWomen.name = 'north_west_restroom_women';
    group.add(wcWomen);

    // Tòa 2 (phía Nam): Nhà vệ sinh Nam (Men)
    const wcMen = restroomBuilder.createRestroomBuilding(-48.6, -54.2, 0, 'men');
    wcMen.name = 'north_west_restroom_men';
    group.add(wcMen);

    return group;
  }

  /**
   * 2b. Dựng 2 Máy Bán Nước Tự Động (Soda Vending Machines từ file `soda-vending-machine.zip`)
   *     đặt sát bờ tường phía Bắc tại khoảng trống giữa cụm Nhà Vệ Sinh Tây Bắc và Tòa Nhà Xưởng Đông Bắc.
   */
  buildNorthVendingMachines() {
    const group = new THREE.Group();
    group.name = 'north_wall_soda_vending_machines';

    // Vị trí sát bờ tường phía Bắc (Z = -70.1m, lưng sát gờ tường Bắc Z = -71.5m), tại khoảng trống X = -22.0m
    const centerX = -22.0;
    const wallZ = -70.1;

    // Bệ bê tông kê 2 máy bán nước sát tường phía Bắc
    const padGeo = new THREE.BoxGeometry(5.6, 0.16, 2.2);
    const padMesh = new THREE.Mesh(padGeo, this.concreteIslandMat);
    padMesh.position.set(centerX, 0.08, wallZ);
    padMesh.receiveShadow = true;
    padMesh.castShadow = true;
    group.add(padMesh);

    // Khung giữ chỗ cho 2 máy đặt cạnh nhau, mặt kính hướng về phía Nam (+Z, rotY = Math.PI)
    const vm1Slot = new THREE.Group();
    vm1Slot.name = 'soda_vending_machine_1';
    vm1Slot.position.set(centerX - 1.25, 0.16, wallZ);
    vm1Slot.rotation.y = Math.PI;
    group.add(vm1Slot);

    const vm2Slot = new THREE.Group();
    vm2Slot.name = 'soda_vending_machine_2';
    vm2Slot.position.set(centerX + 1.25, 0.16, wallZ);
    vm2Slot.rotation.y = Math.PI;
    group.add(vm2Slot);

    this._loadSodaVendingMachineModel([vm1Slot, vm2Slot]);

    return group;
  }

  async _loadSodaVendingMachineModel(targetSlots) {
    try {
      const baseUrl = '/models/soda-vending-machine';
      const [manifestRes, binRes] = await Promise.all([
        fetch(`${baseUrl}/manifest.json`),
        fetch(`${baseUrl}/vending_machine.bin`)
      ]);
      if (!manifestRes.ok || !binRes.ok) return;

      const manifest = await manifestRes.json();
      const arrayBuffer = await binRes.arrayBuffer();

      const texLoader = new THREE.TextureLoader();
      const loadTex = (file, isSRGB = false) => {
        const t = texLoader.load(`${baseUrl}/${file}`);
        if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };

      const materials = {
        body: new THREE.MeshStandardMaterial({
          map: loadTex('body_albedo.jpeg', true),
          emissiveMap: loadTex('body_emissive.jpeg', true),
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.25,
          roughnessMap: loadTex('body_roughness.jpeg'),
          metalnessMap: loadTex('body_metallic.jpeg'),
          normalMap: loadTex('body_normal.png'),
          roughness: 0.7,
          metalness: 0.3
        }),
        drinks: new THREE.MeshStandardMaterial({
          map: loadTex('drinks_albedo.jpeg', true),
          roughnessMap: loadTex('drinks_roughness.jpeg'),
          metalnessMap: loadTex('drinks_metallic.jpeg'),
          normalMap: loadTex('drinks_normal.png'),
          emissive: new THREE.Color(0x2a2a2a),
          roughness: 0.45,
          metalness: 0.25
        }),
        buttons: new THREE.MeshStandardMaterial({
          map: loadTex('buttons_albedo.jpeg', true),
          roughnessMap: loadTex('buttons_roughness.jpeg'),
          metalnessMap: loadTex('buttons_metallic.jpeg'),
          normalMap: loadTex('buttons_normal.png'),
          roughness: 0.55,
          metalness: 0.35
        }),
        lambert1: new THREE.MeshStandardMaterial({
          map: loadTex('lambert1_albedo.jpeg', true),
          emissiveMap: loadTex('lambert1_emissive.jpeg', true),
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.5,
          roughnessMap: loadTex('lambert1_roughness.jpeg'),
          metalnessMap: loadTex('lambert1_metallic.jpeg'),
          normalMap: loadTex('lambert1_normal.png'),
          roughness: 0.6,
          metalness: 0.25
        }),
        glass: new THREE.MeshStandardMaterial({
          map: loadTex('glass_albedo.jpeg', true),
          alphaMap: loadTex('glass_opacity.jpeg'),
          transparent: true,
          opacity: 0.28,
          roughness: 0.08,
          metalness: 0.1,
          depthWrite: false
        })
      };

      const templateGroup = new THREE.Group();
      // Scale = 1.85 để máy cao ~3.7m, rộng ~1.8m cân đối với nhà vệ sinh (4.2m) và nhà xưởng (6.4m)
      templateGroup.scale.set(1.85, 1.85, 1.85);

      for (const m of manifest.meshes) {
        const geo = new THREE.BufferGeometry();
        const posArr = new Float32Array(arrayBuffer, m.posOffset, m.posBytes / 4);
        const normArr = new Float32Array(arrayBuffer, m.normOffset, m.normBytes / 4);
        const uvArr = new Float32Array(arrayBuffer, m.uvOffset, m.uvBytes / 4);
        const idxArr = new Uint32Array(arrayBuffer, m.idxOffset, m.idxBytes / 4);

        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        geo.setIndex(new THREE.BufferAttribute(idxArr, 1));

        const mesh = new THREE.Mesh(geo, materials[m.material]);
        mesh.castShadow = m.material !== 'glass' && m.material !== 'drinks';
        mesh.receiveShadow = true;
        templateGroup.add(mesh);
      }

      targetSlots.forEach((slot) => {
        slot.add(templateGroup.clone());
      });
    } catch (err) {
      console.error('Failed to load soda vending machine 3D model:', err);
    }
  }

  /**
   * 3. Dựng mẫu Ghế Ngồi / Chòi Nghỉ Mái Phẳng 6 Cột & 3 Bệ Bê Tông Bo Tròn (khớp 100% ảnh thứ 2):
   *    - Đặt tại Quảng trường phía Nam (thay thế nhà vệ sinh phía Nam)
   *    - Đặt dọc 2 bên xung quanh (cánh Tây & cánh Đông)
   */
  buildAllCanopySeatingShelters() {
    const group = new THREE.Group();
    group.name = 'canopy_seating_shelters_system';

    // A. Hai ghế ngồi mái che đối xứng trên Vỉa hè / Quảng trường Phía Nam (X = -19.5m và X = +19.5m, Z = +35.8m)
    const southSeatingWest = this.createCanopySeatingShelter(-19.5, 35.8, 0, true);
    southSeatingWest.position.y = 0.18;
    southSeatingWest.name = 'south_promenade_canopy_seating_west';
    group.add(southSeatingWest);

    const southSeatingEast = this.createCanopySeatingShelter(19.5, 35.8, 0, true);
    southSeatingEast.position.y = 0.18;
    southSeatingEast.name = 'south_promenade_canopy_seating_east';
    group.add(southSeatingEast);

    // B. Các ghế ngồi mái che ở 2 bên cánh Tây và cánh Đông
    const flankLocations = [
      { x: -50.0, z: -28.0, rotY: Math.PI / 2 },
      { x: -50.0, z: -4.0,  rotY: Math.PI / 2 },
      { x: 50.0,  z: -28.0, rotY: -Math.PI / 2 },
      { x: 50.0,  z: -4.0,  rotY: -Math.PI / 2 }
    ];

    flankLocations.forEach((loc, idx) => {
      const shelter = this.createCanopySeatingShelter(loc.x, loc.z, loc.rotY, true);
      shelter.name = `flank_canopy_seating_${idx + 1}`;
      group.add(shelter);
    });

    return group;
  }

  /**
   * Mô hình 3D chuẩn xác từ ảnh `media_1794280985548_825c4698.jpg`:
   * - Mái phẳng dày màu xám đen (7.4m × 5.6m)
   * - 6 cột vuông màu đen (3 cột trái, 3 cột phải)
   * - 2 dải bệ bê tông bo tròn 2 đầu dưới chân 2 hàng cột
   * - 1 dải ghế bê tông bo tròn 2 đầu ở chính giữa kèm trụ tròn đen ở đầu
   */
  createCanopySeatingShelter(x, z, rotY = 0, includeCenterBench = true, customRoofD = 5.6) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const roofW = 7.6;
    const roofD = customRoofD;
    const pillarH = 3.0;
    const sideX = 2.75;
    const islandLen = Math.max(5.2, roofD - 0.5);

    // 1. Hai dải bệ bê tông bo tròn 2 đầu dưới chân 2 hàng cột (Left & Right Capsule Islands)
    const leftIsland = this._createCapsuleIsland(0.88, islandLen, 0.16);
    leftIsland.position.set(-sideX, 0, 0);
    group.add(leftIsland);

    const rightIsland = this._createCapsuleIsland(0.88, islandLen, 0.16);
    rightIsland.position.set(sideX, 0, 0);
    group.add(rightIsland);

    // 2. Dải ghế ngồi bê tông bo tròn ở chính giữa + Trụ tròn đen ở mũi + Ghế băng đôi có tựa lưng
    if (includeCenterBench) {
      const centerBench = this._createCapsuleIsland(0.88, 3.6, 0.16);
      centerBench.position.set(0, 0, 0.1);
      group.add(centerBench);

      // Ghế băng đôi 2 mặt (Double-sided wooden slat bench) đặt chính giữa bệ bê tông trung tâm
      const doubleBench = this._createDoubleSidedBench(2.35);
      doubleBench.position.set(0, 0.16, -0.22);
      group.add(doubleBench);

      const postGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.65, 16);
      const post = new THREE.Mesh(postGeo, this.darkSteelMat);
      post.position.set(0, 0.16 + 0.325, 1.55);
      post.castShadow = true;
      group.add(post);
    }

    // 3. Hàng cột vuông màu đen đỡ mái & các băng ghế gỗ có tựa lưng đặt giữa các nhịp cột
    const pillarGeo = new THREE.BoxGeometry(0.26, pillarH, 0.26);
    const halfSpan = islandLen / 2 - 0.65;
    const zPositions = roofD > 8.0
      ? [-halfSpan, -halfSpan / 3, halfSpan / 3, halfSpan]
      : [-1.95, 0.0, 1.95];
    [-sideX, sideX].forEach((px) => {
      zPositions.forEach((pz) => {
        const pillar = new THREE.Mesh(pillarGeo, this.darkSteelMat);
        pillar.position.set(px, 0.16 + pillarH / 2, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        group.add(pillar);
      });
    });

    // Bố trí các ghế băng gỗ có tựa lưng (Park Benches) trên 2 dải bệ bê tông trái & phải quay mặt vào trong
    const sideBenchLen = roofD > 8.0 ? 2.1 : 1.44;
    for (let i = 0; i < zPositions.length - 1; i++) {
      const midZ = (zPositions[i] + zPositions[i + 1]) / 2;

      // Ghế bên dải đảo trái (quay mặt vào tâm nhà nghỉ +X)
      const benchLeft = this._createParkBench(sideBenchLen);
      benchLeft.position.set(-sideX + 0.04, 0.16, midZ);
      benchLeft.rotation.y = Math.PI / 2;
      group.add(benchLeft);

      // Ghế bên dải đảo phải (quay mặt vào tâm nhà nghỉ -X)
      const benchRight = this._createParkBench(sideBenchLen);
      benchRight.position.set(sideX - 0.04, 0.16, midZ);
      benchRight.rotation.y = -Math.PI / 2;
      group.add(benchRight);
    }

    // 4. Khung dầm đỡ dưới mái
    const beamFrameGeo = new THREE.BoxGeometry(roofW - 0.4, 0.22, roofD - 0.4);
    const beamFrame = new THREE.Mesh(beamFrameGeo, this.darkSteelMat);
    beamFrame.position.set(0, 0.16 + pillarH + 0.05, 0);
    group.add(beamFrame);

    // 5. Tấm mái phẳng dày màu xám đen
    const roofGeo = new THREE.BoxGeometry(roofW, 0.30, roofD);
    const roof = new THREE.Mesh(roofGeo, this.canopyRoofMat);
    roof.position.set(0, 0.16 + pillarH + 0.26, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    return group;
  }

  /**
   * Tạo bệ bê tông hình con nhộng bo tròn 2 đầu (Stadium / Capsule Extruded Shape)
   */
  _createCapsuleIsland(width, length, height) {
    const group = new THREE.Group();
    const r = width / 2;
    const straightHalf = Math.max(0.1, (length - width) / 2);

    const shape = new THREE.Shape();
    shape.absarc(0, straightHalf, r, 0, Math.PI, false);
    shape.lineTo(-r, -straightHalf);
    shape.absarc(0, -straightHalf, r, Math.PI, Math.PI * 2, false);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16
    });
    geo.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(geo, [this.concreteIslandMat, this.concreteIslandEdgeMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    return group;
  }

  /**
   * Tạo ghế băng công viên / nhà chờ 1 mặt có tựa lưng gỗ & khung tay vịn thép đen
   * (Chiều dài dọc trục X, mặt ghế hướng về phía +Z)
   */
  _createParkBench(length = 1.44) {
    const group = new THREE.Group();
    const seatH = 0.44;
    const seatD = 0.46;
    const backH = 0.42;

    // 1. Chân ghế, thanh đỡ mặt ghế & tay vịn khung thép đen ở 2 đầu (và ở giữa nếu ghế dài)
    const legXList = length > 1.8
      ? [-length / 2 + 0.14, 0, length / 2 - 0.14]
      : [-length / 2 + 0.14, length / 2 - 0.14];

    legXList.forEach((lx) => {
      // Chân trước & chân sau
      const frontLeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, seatH, 0.06),
        this.darkSteelMat
      );
      frontLeg.position.set(lx, seatH / 2, 0.16);
      frontLeg.castShadow = true;
      group.add(frontLeg);

      const backLeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, seatH + backH, 0.06),
        this.darkSteelMat
      );
      backLeg.position.set(lx, (seatH + backH) / 2, -0.18);
      backLeg.rotation.x = -0.12;
      backLeg.castShadow = true;
      group.add(backLeg);

      // Thanh ngang đỡ mặt ghế
      const seatSupport = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.05, seatD),
        this.darkSteelMat
      );
      seatSupport.position.set(lx, seatH - 0.03, 0.0);
      group.add(seatSupport);

      // Tay vịn hai bên
      const armrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.04, seatD - 0.04),
        this.darkSteelMat
      );
      armrest.position.set(lx, seatH + 0.18, -0.02);
      group.add(armrest);

      const armFrontPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.18, 0.05),
        this.darkSteelMat
      );
      armFrontPost.position.set(lx, seatH + 0.09, 0.16);
      group.add(armFrontPost);
    });

    // 2. Các thanh gỗ mặt ghế (4 thanh gỗ ghép song song)
    const slatCount = 4;
    const slatW = (seatD - 0.08) / slatCount;
    for (let i = 0; i < slatCount; i++) {
      const sz = -0.14 + i * (slatW + 0.015);
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(length, 0.04, slatW),
        this.benchWoodMat
      );
      slat.position.set(0, seatH + 0.015, sz);
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }

    // 3. Các thanh gỗ tựa lưng (3 thanh gỗ bản rộng hơi ngả về sau)
    const backSlatCount = 3;
    for (let i = 0; i < backSlatCount; i++) {
      const sy = seatH + 0.12 + i * 0.115;
      const sz = -0.19 - i * 0.014;
      const backSlat = new THREE.Mesh(
        new THREE.BoxGeometry(length, 0.085, 0.035),
        this.benchWoodMat
      );
      backSlat.position.set(0, sy, sz);
      backSlat.rotation.x = -0.12;
      backSlat.castShadow = true;
      backSlat.receiveShadow = true;
      group.add(backSlat);
    }

    return group;
  }

  /**
   * Tạo ghế băng đôi 2 mặt quay lưng vào nhau đặt trên đảo bê tông trung tâm
   * (Chiều dài dọc trục Z, 2 mặt ghế hướng ra -X và +X)
   */
  _createDoubleSidedBench(length = 2.35) {
    const group = new THREE.Group();
    const seatH = 0.44;
    const totalW = 0.78;
    const backH = 0.44;

    // 1. Khung chân thép đen & vách đỡ tựa lưng giữa
    const frameZList = [-length / 2 + 0.18, 0, length / 2 - 0.18];
    frameZList.forEach((fz) => {
      [-0.28, 0.28].forEach((fx) => {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, seatH, 0.06),
          this.darkSteelMat
        );
        leg.position.set(fx, seatH / 2, fz);
        leg.castShadow = true;
        group.add(leg);
      });

      const crossBar = new THREE.Mesh(
        new THREE.BoxGeometry(totalW, 0.05, 0.06),
        this.darkSteelMat
      );
      crossBar.position.set(0, seatH - 0.03, fz);
      group.add(crossBar);

      const centerPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, seatH + backH, 0.06),
        this.darkSteelMat
      );
      centerPost.position.set(0, (seatH + backH) / 2, fz);
      centerPost.castShadow = true;
      group.add(centerPost);

      // Tay vịn 2 phía
      [-0.22, 0.22].forEach((ax) => {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.04, 0.05),
          this.darkSteelMat
        );
        arm.position.set(ax, seatH + 0.17, fz);
        group.add(arm);
      });
    });

    // 2. Các thanh gỗ mặt ghế 2 bên (-X và +X)
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 3; i++) {
        const sx = side * (0.11 + i * 0.105);
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(0.085, 0.04, length),
          this.benchWoodMat
        );
        slat.position.set(sx, seatH + 0.015, 0);
        slat.castShadow = true;
        slat.receiveShadow = true;
        group.add(slat);
      }

      // 3. Các thanh gỗ tựa lưng mỗi bên
      for (let i = 0; i < 3; i++) {
        const sy = seatH + 0.12 + i * 0.115;
        const backSlat = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.085, length),
          this.benchWoodMat
        );
        backSlat.position.set(side * 0.045, sy, 0);
        backSlat.castShadow = true;
        backSlat.receiveShadow = true;
        group.add(backSlat);
      }
    });

    return group;
  }

  _createDividedWindow(x, y, z, w, h, glassMat) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.04),
      this.darkSteelMat
    );
    group.add(frame);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    glass.position.z = 0.025;
    group.add(glass);

    const mullion = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, h, 0.05),
      this.darkSteelMat
    );
    mullion.position.z = 0.025;
    group.add(mullion);

    return group;
  }

  _createZebraStrip(x, z, w, d) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#1e2228';
    ctx.fillRect(0, 0, 512, 64);

    ctx.fillStyle = '#f1f5f9';
    const count = 24;
    const step = 512 / count;
    for (let i = 0; i < count; i++) {
      ctx.fillRect(i * step, 4, step * 0.55, 56);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 6)), 1);

    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: tex, depthWrite: false })
    );
    mesh.position.set(x, 0.022, z);
    return mesh;
  }

  _createRedWhiteMiniPost(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const postH = 0.52;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, postH, 10),
      this.whiteRoofMat
    );
    body.position.y = postH / 2;
    group.add(body);

    [0.14, 0.38].forEach((ry) => {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.11, 10),
        this.smallRedDoorMat
      );
      ring.position.y = ry;
      group.add(ring);
    });

    return group;
  }

  _createTrafficCone(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.04, 0.36),
      this.darkSteelMat
    );
    base.position.y = 0.02;
    group.add(base);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.55, 12),
      this.coneOrangeMat
    );
    cone.position.y = 0.295;
    group.add(cone);

    return group;
  }

  _createSpotlightPoolTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.45, 'rgba(240, 248, 255, 0.28)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createSpeed10Texture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.font = 'bold 110px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('10', 128, 132);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createRoadArrowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.beginPath();
    ctx.moveTo(20, 64);
    ctx.lineTo(90, 24);
    ctx.lineTo(90, 48);
    ctx.lineTo(236, 48);
    ctx.lineTo(236, 80);
    ctx.lineTo(90, 80);
    ctx.lineTo(90, 104);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createGarageSignboard(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const w = 5.8;
    const h = 1.45;

    // Khung hộp biển hiệu 3D
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.12),
      this.darkSteelMat
    );
    backing.castShadow = true;
    group.add(backing);

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Nền bảng hiệu màu trắng sáng
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 256);

    // Viền khung đỏ sắc nét
    ctx.strokeStyle = '#c62828';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, 996, 228);

    // Chữ "GARAGE" màu đỏ in hoa đậm, rõ nét từ mọi cự ly camera
    ctx.fillStyle = '#c62828';
    ctx.font = '900 148px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GARAGE', 512, 134);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    face.position.z = 0.065;
    group.add(face);

    return group;
  }

  _createSmallGateCabin(x, z, rotY) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY || 0;

    const w = 3.2;
    const d = 2.2;
    const h = 2.6;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: 0x8d6e53, roughness: 0.72 })
    );
    body.position.set(0, h / 2, 0);
    body.castShadow = true;
    group.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.14, d + 0.6),
      this.whiteRoofMat
    );
    roof.position.set(0, h + 0.08, 0.1);
    roof.rotation.x = -0.06;
    roof.castShadow = true;
    group.add(roof);

    return group;
  }

  createRedSlidingGate(x, z, rotY, width = 6.4, height = 2.4) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY || 0;

    const frameMat = this.smallRedDoorMat;

    const borderGeo = new THREE.BoxGeometry(width, 0.14, 0.12);
    const topBar = new THREE.Mesh(borderGeo, frameMat);
    topBar.position.set(0, height, 0);
    group.add(topBar);

    const btmBar = new THREE.Mesh(borderGeo, frameMat);
    btmBar.position.set(0, 0.1, 0);
    group.add(btmBar);

    const barGeo = new THREE.BoxGeometry(0.04, height - 0.2, 0.04);
    for (let bx = -width / 2 + 0.2; bx <= width / 2 - 0.2; bx += 0.25) {
      const bar = new THREE.Mesh(barGeo, frameMat);
      bar.position.set(bx, height / 2, 0);
      group.add(bar);
    }

    const braceGeo = new THREE.BoxGeometry(width * 0.98, 0.06, 0.04);
    const brace1 = new THREE.Mesh(braceGeo, frameMat);
    brace1.position.set(0, height / 2, 0);
    brace1.rotation.z = Math.atan2(height, width);
    group.add(brace1);

    const brace2 = new THREE.Mesh(braceGeo, frameMat);
    brace2.position.set(0, height / 2, 0);
    brace2.rotation.z = -Math.atan2(height, width);
    group.add(brace2);

    const trackGeo = new THREE.BoxGeometry(width * 1.6, 0.08, 0.18);
    const track = new THREE.Mesh(trackGeo, this.darkSteelMat);
    track.position.set(0, 0.04, 0);
    group.add(track);

    return group;
  }
}
