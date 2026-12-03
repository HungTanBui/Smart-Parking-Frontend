// Route Navi walks on the 2D map: floor entrance -> shortest path along parking aisles -> slot.
// Coordinates are the SVG map units (x, z of the building slots).

import type { NaviFacing } from '@/components/mascot/navi/Navi';

export type Pt = [number, number];

/** Screen-space step → which way Navi faces: up the screen shows its back, down shows its face. null = standing still. */
export const walkFacing = (dx: number, dy: number): NaviFacing | null => {
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return null;
  if (Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'back' : 'front';
  return dx < 0 ? 'left' : 'right';
};

export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Drops repeated points and points in the middle of a straight run, so Navi never pauses mid-lane. */
const simplify = (pts: Pt[]): Pt[] => {
  const dedup: Pt[] = [];
  for (const p of pts) {
    if (dedup.length === 0 || dist(dedup[dedup.length - 1], p) > 1e-4) {
      dedup.push(p);
    }
  }
  return dedup.filter((p, i) => {
    if (i === 0 || i === dedup.length - 1) return true;
    const prev = dedup[i - 1];
    const next = dedup[i + 1];
    const cross = (prev[0] - p[0]) * (next[1] - p[1]) - (prev[1] - p[1]) * (next[0] - p[0]);
    return Math.abs(cross) > 1e-4;
  });
};

/* ─────────────────────────────────────────────────────────────────────────────
 * LOT A (Building A - Central Park)
 * Rectangle loop of one-way driving lanes: S -> E -> N -> W. Navi follows the traffic (Khôi 11/11: never against it),
 * even when the other way round would be shorter.
 * ───────────────────────────────────────────────────────────────────────────── */
const LANE_LOOP: Pt[] = [[-32.5, 9.4], [32.5, 9.4], [32.5, -10.3], [-32.5, -10.3]];
const LOOP_CUM = LANE_LOOP.map((_, i) => LANE_LOOP.slice(0, i).reduce((s, p, j) => s + dist(p, LANE_LOOP[j + 1]), 0));
const LOOP_LEN = LOOP_CUM[3] + dist(LANE_LOOP[3], LANE_LOOP[0]);

const loopDistance = (p: Pt) => {
  for (let i = 0; i < LANE_LOOP.length; i++) {
    const a = LANE_LOOP[i];
    const b = LANE_LOOP[(i + 1) % LANE_LOOP.length];
    if (Math.abs(dist(a, p) + dist(p, b) - dist(a, b)) < 1e-3) return LOOP_CUM[i] + dist(a, p);
  }
  return 0;
};

export const buildGuideRoute = (floorIndex: number, slot: { position: { x: number; z: number }; rotationY: number }): Pt[] => {
  const entry: Pt[] = floorIndex === 0 ? [[-38, 22], [-38, 12.5], [-32.5, 9.4]] : [[28, 21], [28, 9.4]];
  const { x, z } = slot.position;
  const access: Pt = Math.abs(Math.cos(slot.rotationY)) > 0.5
    ? [clamp(x, -32.5, 32.5), z < 0 ? -10.3 : 9.4]
    : [x < 0 ? -32.5 : 32.5, clamp(z, -10.3, 9.4)];

  const s0 = loopDistance(entry[entry.length - 1]);
  const span = (loopDistance(access) - s0 + LOOP_LEN) % LOOP_LEN;
  const corners = LANE_LOOP
    .map((p, i) => ({ p, ahead: (LOOP_CUM[i] - s0 + LOOP_LEN) % LOOP_LEN }))
    .filter((c) => c.ahead > 0 && c.ahead < span)
    .sort((a, b) => a.ahead - b.ahead)
    .map((c) => c.p);

  return simplify([...entry, ...corners, access, [x, z]]);
};

// Lot B (outdoor, one level, no one-way lanes). SVG units of OutdoorParkingSVGMap, measured from its slot boxes.
const B_GATE: Pt = [-6.5, 31];          // just inside the entry gate, on the south lane
const B_SOUTH_LANE = 31;
const B_NORTH_LANE = -31.8;             // in front of row L
const B_AISLES = [-37.32, -18.67, 0, 18.67, 37.32];
// Each canopy zone holds two slot columns: col 1-10 is reached from the aisle on its left, col 11-20 from the right
const B_ZONE_AISLES: Record<string, [number, number]> = {
  A: [-37.32, -18.67], J: [-37.32, -18.67],
  B: [-18.67, 0], I: [-18.67, 0],
  C: [0, 18.67], H: [0, 18.67],
  D: [18.67, 37.32], G: [18.67, 37.32],
};

export const buildOutdoorRoute = (slot: { zoneCode: string; col: number; position: { x: number; z: number } }): Pt[] => {
  const { x, z } = slot.position;
  if (slot.zoneCode === 'L') {
    // Row L faces the north lane: up the aisle closest to the slot, along the lane, then into the slot
    const aisle = B_AISLES.reduce((best, a) => (Math.abs(a - x) < Math.abs(best - x) ? a : best));
    return simplify([B_GATE, [aisle, B_SOUTH_LANE], [aisle, B_NORTH_LANE], [x, B_NORTH_LANE], [x, z]]);
  }
  const aisle = ['K', 'EV'].includes(slot.zoneCode)
    ? B_AISLES[0]
    : ['F', 'E'].includes(slot.zoneCode)
      ? B_AISLES[B_AISLES.length - 1]
      : B_ZONE_AISLES[slot.zoneCode]?.[slot.col <= 10 ? 0 : 1] ?? 0;
  return simplify([B_GATE, [aisle, B_SOUTH_LANE], [aisle, z], [x, z]]);
};

/* ─────────────────────────────────────────────────────────────────────────────
 * LOT C (Underground C - SPACEIN Tower B1 / B2)
 * Network of North, Middle, South, West, East, and Cross connecting aisles.
 * Routes Navi along the shortest path that follows the one-way traffic (Khôi 11/11: never against it):
 * clockwise loop N -> E -> S -> W, middle aisle westward, cross aisle northward.
 * ───────────────────────────────────────────────────────────────────────────── */
const UG_NODES: Record<string, Pt> = {
  NW: [-35.8, -21.8],
  NE: [35.8, -21.8],
  MW: [-35.8, -5.4],
  ME: [35.8, -5.4],
  SW: [-35.8, 11.0],
  SE: [35.8, 11.0],
  CM: [5.8, -5.4],
  CS: [5.8, 11.0],
};

// Directed [from, to] in the direction of traffic
const UG_EDGES: [string, string][] = [
  ['NW', 'NE'],
  ['ME', 'CM'], ['CM', 'MW'],
  ['SE', 'CS'], ['CS', 'SW'],
  ['SW', 'MW'], ['MW', 'NW'],
  ['NE', 'ME'], ['ME', 'SE'],
  ['CS', 'CM'],
];

const pointOnSeg = (p: Pt, a: Pt, b: Pt): boolean => {
  const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
  if (Math.abs(cross) > 1e-3) return false;
  return (
    p[0] >= Math.min(a[0], b[0]) - 1e-3 &&
    p[0] <= Math.max(a[0], b[0]) + 1e-3 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-3 &&
    p[1] <= Math.max(a[1], b[1]) + 1e-3
  );
};

const findShortestUGPath = (startPt: Pt, targetPt: Pt): Pt[] => {
  // Both points on the same edge with the target ahead in the direction of traffic
  for (const [u, v] of UG_EDGES) {
    if (pointOnSeg(startPt, UG_NODES[u], UG_NODES[v]) && pointOnSeg(targetPt, UG_NODES[u], UG_NODES[v])
      && dist(UG_NODES[u], targetPt) >= dist(UG_NODES[u], startPt) - 1e-3) {
      return [startPt, targetPt];
    }
  }

  // Leave the start only forwards, reach the target only from behind
  const startConns: { node: string; dist: number }[] = [];
  const targetConns: { node: string; dist: number }[] = [];
  for (const [u, v] of UG_EDGES) {
    if (pointOnSeg(startPt, UG_NODES[u], UG_NODES[v])) startConns.push({ node: v, dist: dist(startPt, UG_NODES[v]) });
    if (pointOnSeg(targetPt, UG_NODES[u], UG_NODES[v])) targetConns.push({ node: u, dist: dist(targetPt, UG_NODES[u]) });
  }

  const nodeKeys = Object.keys(UG_NODES);
  const distMap: Record<string, number> = {};
  const pathMap: Record<string, Pt[]> = {};
  const unvisited = new Set<string>(nodeKeys);

  for (const k of nodeKeys) {
    distMap[k] = Infinity;
    pathMap[k] = [];
  }

  for (const sc of startConns) {
    if (sc.dist < distMap[sc.node]) {
      distMap[sc.node] = sc.dist;
      pathMap[sc.node] = [startPt, UG_NODES[sc.node]];
    }
  }

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let minD = Infinity;
    for (const u of unvisited) {
      if (distMap[u] < minD) {
        minD = distMap[u];
        curr = u;
      }
    }
    if (!curr || minD === Infinity) break;
    unvisited.delete(curr);

    for (const [u, v] of UG_EDGES) {
      const nxt = u === curr ? v : null;
      if (nxt && unvisited.has(nxt)) {
        const d = minD + dist(UG_NODES[curr], UG_NODES[nxt]);
        if (d < distMap[nxt]) {
          distMap[nxt] = d;
          pathMap[nxt] = [...pathMap[curr], UG_NODES[nxt]];
        }
      }
    }
  }

  let bestDist = Infinity;
  let bestPath: Pt[] = [startPt, targetPt];

  for (const tc of targetConns) {
    const totalD = distMap[tc.node] + tc.dist;
    if (totalD < bestDist) {
      bestDist = totalD;
      bestPath = [...pathMap[tc.node], targetPt];
    }
  }

  return bestPath;
};

export const buildUndergroundRoute = (
  floorIndex: number,
  slot: { position: { x: number; z: number }; rowCode?: string; zoneCode?: string }
): Pt[] => {
  const { x, z } = slot.position;
  const startPrefix: Pt[] = floorIndex === 0
    ? [[-24, 21]]
    : [[8.8, 2.8]];
  const startPt: Pt = floorIndex === 0 ? [-24, 11] : [5.8, 2.8];

  let row = (slot.rowCode || slot.zoneCode || 'A').toUpperCase();
  const b2ToB1: Record<string, string> = {
    I: 'A', J: 'B', K: 'C', L: 'D', M: 'E', N: 'F', O: 'G', P: 'H'
  };
  if (b2ToB1[row]) {
    row = b2ToB1[row];
  }

  // Corner slots (G01, H01 …) sit past the lane ends: clamp onto the network, else no lane reaches them and the route cuts through the rows
  const laneZ = clamp(z, -21.8, 11.0);
  const laneX = clamp(x, -35.8, 35.8);
  let access: Pt;
  if (row === 'G') {
    access = [-35.8, laneZ];
  } else if (row === 'H') {
    access = [35.8, laneZ];
  } else if (row === 'A' || row === 'B') {
    access = [laneX, -21.8];
  } else if (row === 'C' || row === 'D') {
    access = [laneX, -5.4];
  } else {
    // Row E, F: South aisle z = 11.0
    access = [laneX, 11.0];
  }

  const networkPath = findShortestUGPath(startPt, access);
  return simplify([...startPrefix, ...networkPath, [x, z]]);
};

/**
 * Route for Outdoor Diagonal parking facility D (144 herringbone slots).
 * Enters from West Entrance, navigates along West perimeter aisle directly to
 * the driving aisle in front of the slot, then straight into the slot.
 */
export const buildDiagonalRoute = (
  slot: { zoneCode: string; col?: number; position: { x: number; z: number } }
): Pt[] => {
  const { x, z } = slot.position;
  const start: Pt[] = [[-48.4, 34.5]];
  const zone = (slot.zoneCode || 'A').toUpperCase();
  const col = slot.col ?? 1;

  let aisleZ = -4.75;
  if (zone === 'EV') {
    aisleZ = 11.75;
  } else if (zone === 'A') {
    aisleZ = col > 18 ? 11.75 : -4.75;
  } else if (zone === 'B') {
    aisleZ = col > 18 ? -4.75 : -21.25;
  } else if (zone === 'C') {
    aisleZ = col > 18 ? -21.25 : -37.75;
  } else if (zone === 'D') {
    aisleZ = -37.75;
  }

  const waypoints: Pt[] = [
    [-48.4, aisleZ],
    [x, aisleZ],
  ];

  return simplify([...start, ...waypoints, [x, z]]);
};

/* ─────────────────────────────────────────────────────────────────────────────
 * Walk timing and spoken directions shared by every 2D map (NaviWalker).
 * ───────────────────────────────────────────────────────────────────────────── */
const WALK_PX_PER_SEC = 260;
// Largest on-screen move per frame: anything bigger reads as a jump (QA acceptance <= 10 px)
const MAX_STEP_PX = 8;

/** Walk time in seconds for a route of `lengthPx` screen pixels: long routes and small screens finish in the same 1.5–5 s. */
export const walkDuration = (lengthPx: number) => clamp(lengthPx / WALK_PX_PER_SEC, 1.5, 5);

/**
 * Next distance along the route (map units; `pxPerUnit` = screen pixels per unit). Each frame moves at most 8 screen px,
 * so a main-thread stall (WebGL start-up, chunk load) or a fast long route never makes Navi jump ahead.
 */
export const stepAlong = (along: number, dtMs: number, speed: number, length: number, pxPerUnit = 1) =>
  Math.min(length, along + Math.min((Math.max(dtMs, 0) / 1000) * speed, MAX_STEP_PX / pxPerUnit));

const MAX_STEPS = 6;

// Signed turn angle in degrees from heading a to heading b; SVG y points down, so positive is a right turn
const turnAngle = (a: Pt, b: Pt) => (Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180) / Math.PI;

const turnWord = (deg: number) => {
  const side = deg > 0 ? 'phải' : 'trái';
  const abs = Math.abs(deg);
  if (abs < 20) return 'Đi tiếp';
  if (abs < 60) return `Chếch ${side}`;
  if (abs > 150) return 'Quay đầu';
  return `Rẽ ${side}`;
};

/** Text directions for a route (1 SVG unit ≈ 1 m), e.g. "Rẽ phải, đi 30 m" … "Ô A20 ở bên trái". */
export const routeSteps = (route: Pt[], slotLabel?: string): string[] => {
  if (route.length < 2) return [];
  const target = slotLabel ? `Ô ${slotLabel}` : 'Chỗ đỗ';
  const segs = route.slice(1).map((p, i) => {
    const len = dist(route[i], p) || 1;
    return { dir: [(p[0] - route[i][0]) / len, (p[1] - route[i][1]) / len] as Pt, m: Math.max(1, Math.round(len)) };
  });
  if (segs.length === 1) return [`Đi thẳng ${segs[0].m} m`, `${target} ở phía trước`];

  const drive = segs.slice(0, -1);
  const steps = [`Từ lối vào, đi thẳng ${drive[0].m} m`];
  for (let i = 1; i < drive.length; i++) steps.push(`${turnWord(turnAngle(drive[i - 1].dir, drive[i].dir))}, đi ${drive[i].m} m`);
  if (steps.length > MAX_STEPS - 1) {
    const rest = drive.slice(MAX_STEPS - 2).reduce((s, d) => s + d.m, 0);
    steps.splice(MAX_STEPS - 2, Infinity, `Đi tiếp theo mũi tên ${rest} m`);
  }
  const last = turnAngle(drive[drive.length - 1].dir, segs[segs.length - 1].dir);
  steps.push(`${target} ở ${Math.abs(last) < 20 ? 'phía trước' : last > 0 ? 'bên phải' : 'bên trái'}`);
  return steps;
};

/** Navi's pixel size for a map host this wide: about 12% of the width, 72 px at most, in 8 px steps so a resize rarely rebuilds its WebGL scene. */
export const naviSizeFor = (hostWidth: number) => clamp(Math.round((hostWidth * 0.12) / 8) * 8, 40, 72);
