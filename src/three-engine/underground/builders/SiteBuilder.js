import * as THREE from 'three';
import { UG_DIMENSIONS as D } from '../data/undergroundConfig.js';
// Dùng lại asset của bãi ngoài trời: hàng rào lưới thép, cột đèn đôi
import { PerimeterFenceBuilder } from '../../outdoor/builders/PerimeterFenceBuilder.js';
import { LandscapeBuilder } from '../../outdoor/builders/LandscapeBuilder.js';

/**
 * SiteBuilder - Mặt bằng phía trên tầng hầm (mặt đất Y = 0):
 * - Mặt đất dạng kính mờ có lưới để nhìn xuyên xuống các tầng hầm (thành mặt đặc khi camera vào trong hầm).
 * - Hàng rào lưới thép và cột đèn (dùng lại asset bãi ngoài trời), hồ nước giữa 2 ramp, sân lát gạch trước cổng.
 * - 2 ramp ngoài trời (LỐI VÀO / LỐI RA): tường chắn, khung cổng biển báo, thanh giới hạn chiều cao,
 *   barie, camera ANPR, bốt check-in / check-out và mũi tên sơn trắng.
 */
export class SiteBuilder {
  constructor({ materials, signs, textures, arrows }) {
    this.m = materials;
    this.signs = signs;
    this.textures = textures;
    this.arrows = arrows;
  }

  build() {
    const group = new THREE.Group();
    group.name = 'site_ground_level';
    const { entrance, exit } = D.outerRamps;
    this.trenchHalf = entrance.laneWidth / 2 + 0.9;
    this.groundRects = this._groundRects();

    group.add(this._glassGround());
    group.add(this._forecourt());
    group.add(this._fence());
    group.add(this._lampPosts());
    group.add(this._outerRamp(entrance, true));
    group.add(this._outerRamp(exit, false));
    group.add(this._parkingTotem());
    return group;
  }

  _box(w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    return mesh;
  }

  _texturedSlab(ax, bx, az, bz, topMat, thickness, tile = 6, sideMat = this.m.slabEdge) {
    const w = bx - ax, d = bz - az;
    const geo = new THREE.BoxGeometry(w, thickness, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
    const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    mesh.position.set((ax + bx) / 2, -thickness / 2, (az + bz) / 2);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    return mesh;
  }

  /** Các ô mặt đất (chừa rãnh 2 ramp). */
  _groundRects() {
    const s = D.site;
    const { entrance, exit, highZ } = D.outerRamps;
    const southEdge = D.maxZ + D.wallThickness;
    const h = this.trenchHalf;
    return [
      [s.minX, s.maxX, s.minZ, southEdge],
      [s.minX, entrance.centerX - h, southEdge, highZ],
      [entrance.centerX + h, exit.centerX - h, southEdge, highZ],
      [exit.centerX + h, s.maxX, southEdge, highZ]
    ];
  }

  _glassGround() {
    const group = new THREE.Group();
    group.name = 'xray_ground';
    const verts = [];
    const step = 4;
    this.groundRects.forEach(([ax, bx, az, bz]) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bx - ax, 0.12, bz - az), this.m.groundGlass);
      slab.position.set((ax + bx) / 2, -0.06, (az + bz) / 2);
      slab.renderOrder = 1;
      group.add(slab);
      // Lưới mờ trên mặt đất để vẫn đọc được là "mặt đất"
      for (let x = Math.ceil(ax / step) * step; x <= bx; x += step) verts.push(x, 0.01, az, x, 0.01, bz);
      for (let z = Math.ceil(az / step) * step; z <= bz; z += step) verts.push(ax, 0.01, z, bx, 0.01, z);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const grid = new THREE.LineSegments(geo, this.m.groundGrid);
    grid.name = 'xray_ground_grid';
    group.add(grid);

    // Bục nền dưới tòa nhà (đặc)
    const t = D.tower;
    const podium = this._texturedSlab(t.minX - 1.2, t.maxX + 1.2, t.minZ - 1.2, t.maxZ + 6, this.m.paver, 0.3, 4);
    podium.position.y = 0.15;
    group.add(podium);
    return group;
  }

  /** Sân trước cổng (Z từ đỉnh ramp tới hàng rào) + lối xe trải nhựa nối từ cổng rào xuống ramp. */
  _forecourt() {
    const group = new THREE.Group();
    group.name = 'forecourt';
    const s = D.site;
    const { highZ, entrance, exit } = D.outerRamps;
    const court = this._texturedSlab(s.minX, s.maxX, highZ, s.maxZ, this.m.paver, 0.3, 4);
    group.add(court);
    const h = this.trenchHalf - 0.3;
    [entrance, exit].forEach((ramp, k) => {
      // Lối xe bê tông xám (cùng vật liệu với mặt ramp)
      const len = s.maxZ + 2 - highZ;
      const lane = new THREE.Mesh(new THREE.BoxGeometry(h * 2, 0.3, len),
        [this.m.slabEdge, this.m.slabEdge, this.m.driveway, this.m.slabEdge, this.m.slabEdge, this.m.slabEdge]);
      lane.position.set(ramp.centerX, -0.15 + 0.02, highZ + len / 2);
      lane.receiveShadow = true;
      group.add(lane);
      // Lối vào: mũi tên hướng Bắc (vào hầm); lối ra: hướng Nam (ra cổng)
      group.add(this._arrow(ramp.centerX, 0.04, (highZ + s.maxZ) / 2 + 1, k === 0 ? 0 : Math.PI));
    });
    return group;
  }

  /** Hàng rào lưới thép bao quanh khu đất (dùng lại PerimeterFenceBuilder của bãi ngoài trời), chừa 2 cổng xe. */
  _fence() {
    const group = new THREE.Group();
    group.name = 'perimeter_fence';
    const s = D.site;
    const { entrance, exit } = D.outerRamps;
    const gate = this.trenchHalf + 0.8;
    const fence = new PerimeterFenceBuilder();
    [
      [{ x: s.minX, z: s.minZ }, { x: s.maxX, z: s.minZ }],
      [{ x: s.minX, z: s.minZ }, { x: s.minX, z: s.maxZ }],
      [{ x: s.maxX, z: s.minZ }, { x: s.maxX, z: s.maxZ }],
      [{ x: s.minX, z: s.maxZ }, { x: entrance.centerX - gate, z: s.maxZ }],
      [{ x: entrance.centerX + gate, z: s.maxZ }, { x: exit.centerX - gate, z: s.maxZ }],
      [{ x: exit.centerX + gate, z: s.maxZ }, { x: s.maxX, z: s.maxZ }]
    ].forEach(([p1, p2]) => group.add(fence._createFenceSegment(p1, p2)));
    // Trụ cổng 2 bên mỗi lối xe
    [entrance.centerX, exit.centerX].forEach((cx) => {
      [-gate, gate].forEach((dx) => group.add(this._box(0.6, 2.6, 0.6, this.m.gatePillar, cx + dx, 1.3, s.maxZ)));
    });
    return group;
  }

  /** Cột đèn đôi dọc mép khu đất (dùng lại LandscapeBuilder của bãi ngoài trời). */
  _lampPosts() {
    const group = new THREE.Group();
    group.name = 'site_lamp_posts';
    const lamps = new LandscapeBuilder({});
    const s = D.site;
    const spots = [];
    for (let z = -32; z <= 12; z += 22) spots.push([s.minX + 1.6, z, Math.PI / 2], [s.maxX - 1.6, z, -Math.PI / 2]);
    [-36, 36].forEach((x) => spots.push([x, s.minZ + 1.6, 0], [x, D.outerRamps.highZ + 4, Math.PI]));
    spots.forEach(([x, z, rot]) => {
      const lamp = lamps.createLampPost(6.4);
      lamp.position.set(x, 0, z);
      lamp.rotation.y = rot;
      group.add(lamp);
    });
    return group;
  }

  _arrow(x, y, z, rotY) {
    const m = new THREE.Mesh(this.arrows.geo, this.arrows.mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.scale.setScalar(1.3);
    return m;
  }

  _outerRamp(ramp, isEntrance) {
    const group = new THREE.Group();
    group.name = isEntrance ? 'entrance_ramp' : 'exit_ramp';
    const { lowZ, highZ } = D.outerRamps;
    const cx = ramp.centerX;
    const run = highZ - lowZ, rise = D.floorHeight;
    const len = Math.hypot(run, rise);
    const angle = Math.atan2(rise, run);
    const lane = ramp.laneWidth;

    // 1. Mặt ramp (nghiêng, cao dần về phía cổng)
    const deck = new THREE.Group();
    deck.position.set(cx, -rise / 2, (lowZ + highZ) / 2);
    deck.rotation.x = -angle;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(lane + 0.8, 0.3, len), [this.m.slabEdge, this.m.slabEdge, this.m.rampDeck, this.m.ceiling, this.m.slabEdge, this.m.slabEdge]);
    slab.position.y = -0.15;
    slab.receiveShadow = true;
    deck.add(slab);

    const grooveGeo = new THREE.PlaneGeometry(lane - 0.6, 0.1);
    grooveGeo.rotateX(-Math.PI / 2);
    const nGroove = Math.floor(len / 1.2);
    const grooves = new THREE.InstancedMesh(grooveGeo, this.m.grooveDark, nGroove);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nGroove; i++) {
      dummy.position.set(0, 0.01, -len / 2 + 0.6 + i * 1.2);
      dummy.updateMatrix();
      grooves.setMatrixAt(i, dummy.matrix);
    }
    deck.add(grooves);
    [-lane / 2 + 0.1, lane / 2 - 0.1].forEach((x) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, len), this.m.yellowPaint);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.012, 0);
      deck.add(line);
    });
    // Mũi tên sơn trắng: lối vào chỉ xuống hầm (đầu thấp, -Z), lối ra chỉ lên cổng (+Z)
    [-len / 4, len / 4].forEach((z) => deck.add(this._arrow(0, 0.03, z, isEntrance ? 0 : Math.PI)));
    group.add(deck);

    // 2. Tường chắn đất 2 bên (lan can cao 1 m trên mặt đất)
    const wallH = rise + 1.0 + 0.3;
    [-1, 1].forEach((side) => {
      const x = cx + side * (lane / 2 + 0.6);
      const wall = this._box(0.4, wallH, run, this.m.wall, x, 1.0 - wallH / 2, (lowZ + highZ) / 2);
      wall.castShadow = true;
      group.add(wall);
      group.add(this._box(0.5, 0.12, run, this.m.hazard, x, 1.06, (lowZ + highZ) / 2));
    });
    // Dầm che miệng hầm – sơn sọc cảnh báo
    group.add(this._box(lane + 1.6, 0.6, 0.5, this.m.hazard, cx, -0.3, lowZ + 0.25));

    // 3. Khung cổng + biển hộp đèn + thanh giới hạn chiều cao
    const portalZ = highZ - 1.2;
    const postX = lane / 2 + 1.0;
    [-postX, postX].forEach((x) => {
      const post = this._box(0.35, 4.4, 0.35, this.m.darkMetal, cx + x, 2.2, portalZ);
      post.castShadow = true;
      group.add(post);
    });
    const beam = this._box(lane + 2.4, 0.4, 0.45, this.m.darkMetal, cx, 4.3, portalZ);
    beam.castShadow = true;
    group.add(beam);
    const signTex = this.signs.textTexture({
      lines: [{ text: ramp.label, size: 120 }, { text: `${ramp.subLabel} · HẦM B1 – B2`, size: 50, weight: 600 }],
      bg: isEntrance ? '#16a34a' : '#dc2626', width: 768, height: 300
    });
    const sign = this.signs.lightBox(lane + 1.4, 1.5, signTex);
    sign.position.set(cx, 5.3, portalZ);
    group.add(sign);

    const barMat = new THREE.MeshStandardMaterial({ map: this.signs.hazardTexture(10), roughness: 0.6 });
    group.add(this._box(lane + 1.8, 0.22, 0.22, barMat, cx, 2.2, portalZ - 0.6));
    [-lane / 2 - 0.7, lane / 2 + 0.7].forEach((x) => group.add(this._box(0.03, 2.0, 0.03, this.m.darkMetal, cx + x, 3.3, portalZ - 0.6)));
    const hTex = this.signs.textTexture({ lines: [{ text: '2.2m', size: 120, color: '#111827' }], bg: '#ffffff', width: 256, height: 256, border: { color: '#dc2626', width: 26 }, radius: 128 });
    const hSign = new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), new THREE.MeshBasicMaterial({ map: hTex }));
    hSign.position.set(cx, 2.85, portalZ - 0.48);
    hSign.rotation.y = Math.PI;
    const hSign2 = hSign.clone();
    hSign2.rotation.y = 0;
    hSign2.position.z = portalZ - 0.72;
    group.add(hSign, hSign2);

    // 4. Barie tự động + camera nhận diện biển số ANPR (trên sân phẳng trước ramp)
    const gateZ = highZ + 1.4;
    const cabinetX = cx + (isEntrance ? 1 : -1) * (lane / 2 + 0.25);
    group.add(this._box(0.5, 1.1, 0.4, this.m.gateCabinet, cabinetX, 0.55, gateZ));
    const armLen = lane - 0.3;
    const arm = new THREE.Group();
    arm.add(this._box(armLen, 0.1, 0.1, this.m.barrierArm, -armLen / 2, 0, 0));
    for (let i = 0; i < 4; i++) arm.add(this._box(0.35, 0.105, 0.105, this.m.barrierRed, -0.6 - i * 1.1, 0, 0));
    arm.position.set(cabinetX, 1.0, gateZ);
    arm.rotation.y = isEntrance ? 0 : Math.PI;
    if (!isEntrance) arm.rotation.z = -1.0; // barie lối ra đang mở
    group.add(arm);

    const camX = cx - (isEntrance ? 1 : -1) * (lane / 2 + 0.3);
    const camPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8), this.m.darkMetal);
    camPole.position.set(camX, 1.5, gateZ + 0.6);
    group.add(camPole, this._box(0.22, 0.18, 0.45, this.m.steel, camX + (isEntrance ? 0.25 : -0.25), 2.95, gateZ + 0.4));

    // 5. Bốt check-in / check-out cạnh làn, ngay sau barie
    const boothX = cx + (isEntrance ? 1 : -1) * (lane / 2 + 2.6);
    group.add(this._booth(boothX, gateZ + 1.6, isEntrance));
    return group;
  }

  _booth(x, z, isEntrance) {
    const g = new THREE.Group();
    g.add(this._box(2.4, 0.2, 2.4, this.m.curb, 0, 0.1, 0));
    g.add(this._box(2.0, 2.4, 2.0, this.m.boothWall, 0, 1.4, 0));
    g.add(this._box(2.04, 1.1, 2.04, this.m.glass, 0, 1.75, 0));
    g.add(this._box(2.8, 0.18, 2.8, isEntrance ? this.m.roofGreen : this.m.roofRed, 0, 2.7, 0));
    const tex = this.signs.textTexture({ lines: [{ text: isEntrance ? 'BẢO VỆ · CHECK-IN' : 'THU PHÍ · CHECK-OUT', size: 44 }], bg: '#0f172a', width: 512, height: 96 });
    const sign = this.signs.lightBox(1.9, 0.36, tex, { doubleSided: false });
    sign.position.set(0, 2.45, 1.08);
    g.add(sign);
    g.position.set(x, 0, z);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  _parkingTotem() {
    const g = new THREE.Group();
    g.name = 'parking_totem';
    const tex = this.signs.textTexture({
      lines: [{ text: 'P', size: 300, color: '#ffffff' }],
      bg: '#1d4ed8', width: 384, height: 384
    });
    const panel = this.signs.lightBox(1.6, 1.6, tex, { depth: 0.3 });
    panel.position.y = 2.4;
    g.add(panel);
    g.add(this._box(0.22, 1.7, 0.22, this.m.darkMetal, 0, 0.85, 0));
    g.add(this._box(0.9, 0.2, 0.5, this.m.darkMetal, 0, 0.1, 0));
    g.position.set(D.outerRamps.entrance.centerX - 7.5, 0, D.outerRamps.highZ + 2.0);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
}
