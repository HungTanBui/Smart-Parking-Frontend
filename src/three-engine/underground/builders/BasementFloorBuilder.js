import * as THREE from 'three';
import { UG_DIMENSIONS as D, UG_ROWS, rowStallCenters, EV_TOTEM_SPOT } from '../data/undergroundConfig.js';
// Dùng lại model trụ sạc của bãi ngoài trời
import { EVChargingStationBuilder } from '../../outdoor/builders/EVChargingStationBuilder.js';

const CLEAR_HEIGHT = D.floorHeight - D.slabThickness; // 3.3 m từ sàn tới mặt dưới sàn tầng trên
const CEILING_Y = CLEAR_HEIGHT;
const A = D.aisles;
const R = D.innerRamp;
const T = D.wallThickness;
const DOWN_LANE_Z = (R.minZ + R.medianZ) / 2; // làn Bắc của ramp: đi xuống
const UP_LANE_Z = (R.medianZ + R.maxZ) / 2;   // làn Nam của ramp: đi lên

/**
 * BasementFloorBuilder - Dựng một tầng hầm trong hệ tọa độ cục bộ (mặt sàn Y = 0).
 * Sàn (có lỗ mở cho ramp nội bộ nếu còn tầng bên dưới), tường vây nhìn xuyên được,
 * lưới cột bê tông, lõi thang máy, phòng kỹ thuật ở 4 góc, trụ sạc EV, mũi tên sơn trắng,
 * thiết bị trần (chỉ hiện khi camera ở trong hầm), ô đỗ và xe.
 */
export class BasementFloorBuilder {
  constructor({ materials, signs, slotBuilder, carInstancer, textures, arrows, floors }) {
    this.m = materials;
    this.signs = signs;
    this.slotBuilder = slotBuilder;
    this.carInstancer = carInstancer;
    this.textures = textures;
    this.arrows = arrows;
    this.floors = floors;
  }

  build(floor, floorSlots) {
    const i = floor.index;
    const isB1 = i === 0;
    const below = this.floors[i + 1] || null; // tầng ngay dưới (có lỗ ramp đi xuống)
    const above = this.floors[i - 1] || null; // tầng ngay trên (tầng này có ramp đi lên)

    const group = new THREE.Group();
    group.name = `basement_floor_${floor.shortName}`;
    group.position.y = floor.elevation;
    group.userData = { floorIndex: i, baseElevation: floor.elevation };

    group.add(this._slab(!!below));
    group.add(this._perimeterWalls(isB1));
    group.add(this._columns());
    group.add(this._core(floor));
    group.add(this._cornerRooms());
    group.add(this._equipment(floor));
    group.add(this._floorDecals(floor));
    if (below && !above) group.add(this._holeParapets());
    if (above) group.add(this._innerRamp(floor, above));

    const label = this._levelLabel(floor, floorSlots);
    group.add(label);

    const ceiling = this._ceilingFixtures(floor, below, above);
    group.add(ceiling);

    const slotResult = this.slotBuilder.buildSlots(floorSlots);
    group.add(slotResult.group);
    if (isB1) group.add(this.slotBuilder.buildPortalArrows());

    // Xe đỗ: InstancedMesh (mỗi ô giữ sẵn 1 instance) để bật/tắt xe không bị giật
    const cars = this.carInstancer.build(floorSlots, { name: `parked_vehicles_${floor.shortName}` });
    group.add(cars.group);

    // Bóng của tòa nhà / mặt đất không rơi xuống hầm
    group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = false;
    });

    return { group, padMesh: slotResult.padMesh, vehicles: cars.group, cars, ceiling, label };
  }

  // ─── Kết cấu ───────────────────────────────────────────────────────────────

  _box(w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    return mesh;
  }

  _slab(hasHole) {
    const group = new THREE.Group();
    group.name = 'floor_slab';
    const t = D.slabThickness;
    const x0 = D.minX - T, x1 = D.maxX + T;
    const z0 = D.minZ - T, z1 = D.maxZ + T;

    const rects = hasHole
      ? [
          [x0, x1, z0, R.minZ],
          [x0, x1, R.maxZ, z1],
          [x0, R.minX, R.minZ, R.maxZ],
          [R.maxX, x1, R.minZ, R.maxZ]
        ]
      : [[x0, x1, z0, z1]];

    rects.forEach(([ax, bx, az, bz]) => {
      const w = bx - ax, d = bz - az;
      const geo = new THREE.BoxGeometry(w, t, d);
      // UV theo tọa độ thật để texture bê tông macro phủ liền cả mặt sàn (kể cả khi sàn bị chia quanh lỗ ramp)
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, (pos.getX(k) + cx - x0) / (x1 - x0), (z1 - (pos.getZ(k) + cz)) / (z1 - z0));
      }
      const slab = new THREE.Mesh(geo, [this.m.slabEdge, this.m.slabEdge, this.m.floor, this.m.ceiling, this.m.slabEdge, this.m.slabEdge]);
      slab.position.set((ax + bx) / 2, -t / 2, (az + bz) / 2);
      group.add(slab);
    });
    return group;
  }

  _perimeterWalls(isB1) {
    const group = new THREE.Group();
    group.name = 'retaining_walls';
    const h = CLEAR_HEIGHT, y = h / 2;
    const width = D.maxX - D.minX + 2 * T;
    const depth = D.maxZ - D.minZ;
    const midZ = (D.minZ + D.maxZ) / 2;
    const wallMat = this.m.basementWall;

    group.add(this._box(width, h, T, wallMat, 0, y, D.minZ - T / 2));
    group.add(this._box(T, h, depth, wallMat, D.minX - T / 2, y, midZ));
    group.add(this._box(T, h, depth, wallMat, D.maxX + T / 2, y, midZ));

    // Tường Nam: B1 chừa 2 miệng hầm cho ramp lối vào / lối ra
    const zS = D.maxZ + T / 2;
    const southSegs = [];
    if (isB1) {
      const half = D.outerRamps.openingHalf;
      const cuts = [D.outerRamps.entrance.centerX, D.outerRamps.exit.centerX].sort((a, b) => a - b);
      southSegs.push([D.minX - T, cuts[0] - half], [cuts[0] + half, cuts[1] - half], [cuts[1] + half, D.maxX + T]);
    } else {
      southSegs.push([D.minX - T, D.maxX + T]);
    }
    southSegs.forEach(([a, b]) => group.add(this._box(b - a, h, T, wallMat, (a + b) / 2, y, zS)));

    // Mặt trong: dải sơn chân tường xám đậm (chống bẩn)
    const band = (w, x, z, rotY) => {
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.9), this.m.wallBand);
      dark.position.set(x, 0.45, z);
      dark.rotation.y = rotY;
      group.add(dark);
    };
    band(D.maxX - D.minX, 0, D.minZ + 0.01, 0);
    band(depth, D.minX + 0.01, midZ, Math.PI / 2);
    band(depth, D.maxX - 0.01, midZ, -Math.PI / 2);
    southSegs.forEach(([a, b]) => {
      const a2 = Math.max(a, D.minX), b2 = Math.min(b, D.maxX);
      band(b2 - a2, (a2 + b2) / 2, D.maxZ - 0.01, Math.PI);
    });
    return group;
  }

  /** Nhãn tầng nổi bên ngoài tường Đông: "B1 · n chỗ · trống m". */
  _levelLabel(floor, floorSlots) {
    const free = floorSlots.filter((s) => s.status === 'available').length;
    const tex = this.signs.textTexture({
      lines: [
        { text: floor.shortName, size: 120, color: '#ffffff' },
        { text: `${floorSlots.length} chỗ · trống ${free}`, size: 38, color: '#cbd5e1', weight: 700 }
      ],
      bg: 'rgba(15,23,42,0.88)', width: 384, height: 220
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    sprite.scale.set(5.2, 3.0, 1);
    sprite.position.set(D.maxX + 4.2, CLEAR_HEIGHT / 2, D.maxZ - 6);
    sprite.name = `level_label_${floor.shortName}`;
    return sprite;
  }

  _columns() {
    const group = new THREE.Group();
    group.name = 'column_grid';
    const xs = [-31.05, -22.95, -14.85, -6.75, 1.35, 9.45, 17.55, 25.65, 31.05];
    const portals = [D.outerRamps.entrance.centerX, D.outerRamps.exit.centerX];
    const nearPortal = (x) => portals.some((cx) => Math.abs(x - cx) < D.outerRamps.openingHalf + 0.5);
    const posts = [];
    const lines = [
      { z: -24.8, filter: (x) => Math.abs(x) > D.core.maxX + 0.5 },
      { z: -13.6, filter: () => true },
      { z: R.medianZ, filter: (x) => x < R.minX - 3 },
      { z: 14.0, filter: (x) => !nearPortal(x) }
    ];
    lines.forEach((line) => xs.filter(line.filter).forEach((x) => posts.push({ x, z: line.z })));
    [-16.2, -8.1, 0, 8.1].forEach((z) => posts.push({ x: -38.8, z }, { x: 38.8, z }));

    const size = 0.6;
    const colGeo = new THREE.BoxGeometry(size, CLEAR_HEIGHT, size);
    const cols = new THREE.InstancedMesh(colGeo, this.m.column, posts.length);
    const dummy = new THREE.Object3D();
    posts.forEach(({ x, z }, k) => {
      dummy.position.set(x, CLEAR_HEIGHT / 2, z);
      dummy.updateMatrix();
      cols.setMatrixAt(k, dummy.matrix);
    });
    cols.castShadow = true;
    group.add(cols);
    return group;
  }

  _core(floor) {
    const group = new THREE.Group();
    group.name = 'elevator_stair_core';
    const c = D.core;
    const w = c.maxX - c.minX, d = c.maxZ - c.minZ;
    group.add(this._box(w, CLEAR_HEIGHT, d, this.m.coreWall, (c.minX + c.maxX) / 2, CLEAR_HEIGHT / 2, (c.minZ + c.maxZ) / 2));
    // Mặt sau cửa / kính cách mặt tường vài cm để không trùng mặt (tránh nhấp nháy z-fighting)
    [-1.8, 1.8].forEach((x) => group.add(this._box(1.4, 2.3, 0.06, this.m.steel, x, 1.15, c.maxZ + 0.06)));
    group.add(this._box(1.2, 2.4, 0.04, this.m.glass, 0, 1.2, c.maxZ + 0.05));

    const liftTex = this.signs.textTexture({
      lines: [{ text: 'THANG MÁY · LIFT', size: 54 }, { text: `${floor.shortName} → SẢNH TÒA NHÀ`, size: 40, weight: 600 }],
      bg: '#1d4ed8', width: 640, height: 200
    });
    const liftSign = this.signs.lightBox(3.8, 1.15, liftTex, { doubleSided: false });
    liftSign.position.set(0, 2.85, c.maxZ + 0.12);
    group.add(liftSign);
    return group;
  }

  /** 4 góc hầm: phòng bơm PCCC, phòng điện, 2 thang bộ thoát hiểm. */
  _cornerRooms() {
    const group = new THREE.Group();
    group.name = 'corner_rooms';
    const rooms = [
      { x0: D.minX, x1: -32.8, z0: D.minZ, z1: -24.8, face: 1, text: 'PHÒNG BƠM PCCC', sub: 'FIRE PUMP', bg: '#b91c1c' },
      { x0: 32.8, x1: D.maxX, z0: D.minZ, z1: -24.8, face: 1, text: 'PHÒNG ĐIỆN', sub: 'ELECTRICAL', bg: '#ca8a04' },
      { x0: D.minX, x1: -32.8, z0: 14.0, z1: D.maxZ, face: -1, text: 'THANG BỘ · EXIT', sub: 'THOÁT HIỂM', bg: '#15803d' },
      { x0: 32.8, x1: D.maxX, z0: 14.0, z1: D.maxZ, face: -1, text: 'THANG BỘ · EXIT', sub: 'THOÁT HIỂM', bg: '#15803d' }
    ];
    rooms.forEach((r) => {
      const w = r.x1 - r.x0, d = r.z1 - r.z0;
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      group.add(this._box(w, CLEAR_HEIGHT, d, this.m.roomWall, cx, CLEAR_HEIGHT / 2, cz));
      const faceZ = r.face > 0 ? r.z1 : r.z0;
      const door = this._box(1.2, 2.2, 0.08, this.m.door, cx, 1.1, faceZ + r.face * 0.07);
      group.add(door);
      const tex = this.signs.textTexture({ lines: [{ text: r.text, size: 52 }, { text: r.sub, size: 36, weight: 600 }], bg: r.bg, width: 512, height: 160 });
      const sign = this.signs.lightBox(3.0, 0.95, tex, { doubleSided: false });
      sign.position.set(cx, 2.75, faceZ + r.face * 0.12);
      sign.rotation.y = r.face > 0 ? 0 : Math.PI;
      group.add(sign);
    });
    return group;
  }

  /** Tủ chữa cháy trên cột, trụ sạc xe điện ở B1. */
  _equipment(floor) {
    const group = new THREE.Group();
    group.name = 'equipment';
    [[-22.95, -13.6], [9.45, -13.6], [-14.85, R.medianZ], [-31.05, -24.8], [31.05, -24.8]].forEach(([x, z]) => {
      group.add(this._box(0.7, 0.9, 0.22, this.m.fireCabinet, x, 1.4, z - 0.42));
    });

    // Hệ thống nhiều Zone EV sạc xe điện thông minh (Dãy G phía Tây & Dãy H phía Đông)
    const ev = new EVChargingStationBuilder();

    // ── Zone EV Dãy G (Sát tường Tây) ──────────────────────────────────────────
    const gStalls = rowStallCenters(UG_ROWS.find((r) => r.code === 'G'));
    gStalls.filter(({ z }) => z <= EV_TOTEM_SPOT.minZ).forEach(({ z }, k) => {
      const charger = ev._createChargerPedestal((k + floor.index) % 3 !== 1);
      charger.position.set(D.minX + 0.2, 0, z);
      charger.rotation.y = Math.PI / 2;
      group.add(charger);
    });

    // Bảng EV Totem tối giản Dãy G (quay mặt ra làn xe phía Nam)
    const gSpot = gStalls.find(({ z }) => z > EV_TOTEM_SPOT.minZ);
    if (gSpot) {
      const totemG = ev._createEVZoneTotem();
      totemG.position.set(gSpot.x + 0.35, 0, gSpot.z);
      totemG.rotation.y = Math.PI / 2;
      group.add(totemG);
    }

    // ── Zone EV Dãy H (Sát tường Đông) ──────────────────────────────────────────
    const hStalls = rowStallCenters(UG_ROWS.find((r) => r.code === 'H'));
    hStalls.filter(({ z }) => z <= EV_TOTEM_SPOT.minZ).forEach(({ z }, k) => {
      const charger = ev._createChargerPedestal((k + floor.index + 1) % 3 !== 1);
      charger.position.set(D.maxX - 0.2, 0, z);
      charger.rotation.y = -Math.PI / 2;
      group.add(charger);
    });

    // Bảng EV Totem tối giản Dãy H (quay mặt ra làn xe phía Nam)
    const hSpot = hStalls.find(({ z }) => z > EV_TOTEM_SPOT.minZ);
    if (hSpot) {
      const totemH = ev._createEVZoneTotem();
      totemH.position.set(hSpot.x - 0.35, 0, hSpot.z);
      totemH.rotation.y = -Math.PI / 2;
      group.add(totemH);
    }
    return group;
  }

  _holeParapets() {
    // Lan can bê tông quanh lỗ mở ramp nội bộ (chừa đầu cao X = 32.8 cho xe xuống)
    const group = new THREE.Group();
    group.name = 'inner_ramp_parapets';
    const h = 1.05;
    group.add(this._box(R.maxX - R.minX, h, 0.25, this.m.wall, (R.minX + R.maxX) / 2, h / 2, R.minZ - 0.125));
    group.add(this._box(R.maxX - R.minX, h, 0.25, this.m.wall, (R.minX + R.maxX) / 2, h / 2, R.maxZ + 0.125));
    group.add(this._box(0.25, h, R.maxZ - R.minZ + 0.5, this.m.wall, R.minX - 0.125, h / 2, (R.minZ + R.maxZ) / 2));
    const stripe = new THREE.MeshStandardMaterial({ map: this.signs.hazardTexture(20), roughness: 0.6 });
    stripe.map.repeat.set(5, 1);
    [R.minZ - 0.125, R.maxZ + 0.125].forEach((z) => {
      group.add(this._box(R.maxX - R.minX, 0.12, 0.27, stripe, (R.minX + R.maxX) / 2, h + 0.06, z));
    });
    return group;
  }

  _innerRamp(floor, above) {
    // Chân ramp tại X = 8.8 (cao độ tầng này), đỉnh tại X = 32.8 chạm cao độ tầng trên (+3.6)
    const group = new THREE.Group();
    group.name = `inner_ramp_${floor.shortName}_${above.shortName}`;
    const run = R.maxX - R.minX, rise = D.floorHeight;
    const len = Math.hypot(run, rise);
    const angle = Math.atan2(rise, run);
    const width = R.maxZ - R.minZ;
    const midZ = (R.minZ + R.maxZ) / 2;

    const deck = new THREE.Group();
    deck.position.set((R.minX + R.maxX) / 2, rise / 2, midZ);
    deck.rotation.z = angle;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, width), [this.m.slabEdge, this.m.slabEdge, this.m.rampDeck, this.m.ceiling, this.m.slabEdge, this.m.slabEdge]);
    slab.position.y = -0.14;
    deck.add(slab);

    const median = new THREE.Mesh(new THREE.BoxGeometry(len, 0.55, 0.3), this.m.wall);
    median.position.set(0, 0.275, R.medianZ - midZ);
    deck.add(median);
    [-width / 2 + 0.12, width / 2 - 0.12].forEach((zz) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.24), this.m.wall);
      p.position.set(0, 0.45, zz);
      deck.add(p);
    });

    // Mũi tên sơn trắng trên mặt ramp: làn Bắc đi xuống (về phía Tây), làn Nam đi lên (về phía Đông)
    [-len / 4, len / 4].forEach((x) => {
      const down = new THREE.Mesh(this.arrows.geo, this.arrows.mat);
      down.position.set(x, 0.02, DOWN_LANE_Z - midZ);
      down.rotation.y = Math.PI / 2;
      down.scale.setScalar(1.25);
      const up = new THREE.Mesh(this.arrows.geo, this.arrows.mat);
      up.position.set(x, 0.02, UP_LANE_Z - midZ);
      up.rotation.y = -Math.PI / 2;
      up.scale.setScalar(1.25);
      deck.add(down, up);
    });
    group.add(deck);

    // Gờ giảm tốc ở chân ramp
    const bump = new THREE.MeshStandardMaterial({ map: this.signs.hazardTexture(12), roughness: 0.6 });
    group.add(this._box(0.35, 0.07, width - 0.6, bump, R.minX - 1.2, 0.035, midZ));
    return group;
  }

  // ─── Trần (ẩn khi nhìn từ bên ngoài) ───────────────────────────────────────

  _ceilingFixtures(floor, below, above) {
    const group = new THREE.Group();
    group.name = `ceiling_fixtures_${floor.shortName}`;
    const dummy = new THREE.Object3D();
    const inRamp = (x, z) => x > R.minX - 0.5 && x < R.maxX + 0.5 && z > R.minZ - 0.5 && z < R.maxZ + 0.5;

    // 1. Đèn tuýp LED theo các làn xe và phía trên các dãy đỗ
    const tubePositions = [];
    [A.north, A.middle, A.south].forEach((z) => {
      for (let x = -38; x <= 38; x += 3.4) tubePositions.push([x, z, 0]);
    });
    [A.west, A.east].forEach((x) => {
      for (let z = -24; z <= 13; z += 3.4) tubePositions.push([x, z, Math.PI / 2]);
    });
    UG_ROWS.forEach((row) => {
      rowStallCenters(row).forEach(({ x, z }, k) => {
        if (k % 2 === 0 && !inRamp(x, z)) tubePositions.push([x, z, row.axis === 'x' ? 0 : Math.PI / 2]);
      });
    });
    const tubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 0.05, 0.1), this.m.fluorescent, tubePositions.length);
    const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(1.32, 0.06, 0.18), this.m.steel, tubePositions.length);
    tubePositions.forEach(([x, z, rot], k) => {
      dummy.position.set(x, CEILING_Y - 0.12, z);
      dummy.rotation.set(0, rot, 0);
      dummy.updateMatrix();
      tubes.setMatrixAt(k, dummy.matrix);
      dummy.position.y = CEILING_Y - 0.07;
      dummy.updateMatrix();
      housings.setMatrixAt(k, dummy.matrix);
    });
    group.add(tubes, housings);

    // 2. Ống chữa cháy (đỏ) + ống gió tôn + quạt hút khói (jet fan)
    [-26, -15, -3, 9.5, 16.5].forEach((z) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, D.maxX - D.minX - 1, 8), this.m.sprinkler);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, CEILING_Y - 0.22, z);
      group.add(pipe);
    });
    group.add(this._box(64, 0.45, 0.9, this.m.duct, 0, CEILING_Y - 0.32, -13.6));
    group.add(this._box(R.minX + 31, 0.45, 0.9, this.m.duct, (-31 + R.minX - 1) / 2, CEILING_Y - 0.32, R.medianZ));
    [[-24, A.north], [12, A.north], [-24, A.south], [16, A.south], [A.west, -6], [A.east, -14]].forEach(([x, z]) => {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 16), this.m.duct);
      fan.rotation.z = Math.PI / 2;
      if (x === A.west || x === A.east) fan.rotation.set(Math.PI / 2, 0, 0);
      fan.position.set(x, CEILING_Y - 0.55, z);
      group.add(fan);
    });

    // 3. Biển chỉ hướng (chỉ giữ biển lối ra / lên xuống tầng)
    const dirSign = (text, bg, x, z, rot = 0, w = 3.4) => {
      const tex = this.signs.textTexture({ lines: [{ text, size: 66 }], bg, width: 768, height: 150 });
      const s = this.signs.lightBox(w, 0.7, tex);
      s.position.set(x, CEILING_Y - 0.5, z);
      s.rotation.y = rot;
      group.add(s);
    };
    if (below) {
      const deepest = this.floors[this.floors.length - 1].shortName;
      const target = below.shortName === deepest ? below.shortName : `${below.shortName} · ${deepest}`;
      dirSign(`↓ XUỐNG ${target}`, '#1d4ed8', R.maxX + 2.6, DOWN_LANE_Z, Math.PI / 2, 4.2);
      dirSign('XE TỪ DƯỚI LÊN', '#475569', R.maxX + 2.6, UP_LANE_Z, Math.PI / 2, 4.2);
      dirSign(`XUỐNG ${below.shortName} ↓`, '#1d4ed8', A.east, -12, 0);
    }
    if (above) {
      dirSign(floor.index === 1 ? '↑ LÊN B1 · LỐI RA' : `↑ LÊN ${above.shortName} · LỐI RA`, '#dc2626', R.minX - 2.4, UP_LANE_Z, Math.PI / 2, 4.2);
      dirSign('LỐI RA · EXIT →', '#dc2626', A.cross, A.south + 1.4, 0, 4.2);
    }
    if (floor.index === 0) {
      dirSign('CHÀO MỪNG · B1', '#15803d', D.outerRamps.entrance.centerX, D.maxZ - 1.2, 0, 4.2);
      dirSign('LỐI RA · EXIT ↓', '#dc2626', D.outerRamps.exit.centerX, A.south + 1.6, 0);
    }
    return group;
  }

  // ─── Sơn sàn ──────────────────────────────────────────────────────────────

  _floorDecals(floor) {
    const group = new THREE.Group();
    group.name = 'floor_decals';

    const levelTex = this.signs.textTexture({ lines: [{ text: floor.shortName, size: 210, color: '#f8fafc' }], bg: null, width: 512, height: 256 });
    [[A.west, -14], [A.east, -18]].forEach(([x, z]) => {
      const level = this.signs.floorDecal(5.0, 2.5, levelTex, 0.85);
      level.position.set(x, 0.065, z);
      level.rotation.z = Math.PI / 2;
      group.add(level);
    });

    // Vạch qua đường cho người đi bộ trước lõi thang máy
    const zebraGeo = new THREE.PlaneGeometry(0.5, 5.0);
    zebraGeo.rotateX(-Math.PI / 2);
    const zebra = new THREE.InstancedMesh(zebraGeo, this.m.whitePaint, 8);
    const dummy = new THREE.Object3D();
    for (let k = 0; k < 8; k++) {
      dummy.position.set(-3.15 + k * 0.9, 0.062, A.north);
      dummy.updateMatrix();
      zebra.setMatrixAt(k, dummy.matrix);
    }
    group.add(zebra);

    return group;
  }
}
