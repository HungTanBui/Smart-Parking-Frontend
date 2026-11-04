// Route Navi walks on the 2D map: floor entrance -> one-way lane loop (S -> E -> N -> W) -> slot.
// Coordinates are the SVG map units (x, z of the building slots).

import type { NaviFacing } from '@/components/mascot/navi/Navi';

export type Pt = [number, number];

/** Screen-space step → which way Navi faces: up the screen shows its back, down shows its face. null = standing still. */
export const walkFacing = (dx: number, dy: number): NaviFacing | null => {
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return null;
  if (Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'back' : 'front';
  return dx < 0 ? 'left' : 'right';
};

const LANE_LOOP: Pt[] = [[-32.5, 9.4], [32.5, 9.4], [32.5, -10.3], [-32.5, -10.3]];
export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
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

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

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

  return [...entry, ...corners, access, [x, z]];
};

// Lot B (outdoor, one level, no one-way lanes). SVG units of OutdoorParkingSVGMap, measured from its slot boxes.
// shortcut: hard-coded layout; derive from OUTDOOR_LOT_CONFIG if the lot B layout starts changing often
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

/** Drops repeated points and points in the middle of a straight run, so Navi never pauses mid-lane. */
const simplify = (pts: Pt[]): Pt[] =>
  pts.filter((p, i) => {
    if (i === pts.length - 1) return true; // the slot itself, even when it lies on the last turn
    const prev = pts[i - 1];
    const next = pts[i + 1];
    if (prev && dist(prev, p) < 1e-6) return false;
    return !prev || !next || (prev[0] - p[0]) * (next[1] - p[1]) !== (prev[1] - p[1]) * (next[0] - p[0]);
  });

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
      // shortcut: an unknown zone walks up the centre aisle; add it to B_ZONE_AISLES when lot B gets new zones
      : B_ZONE_AISLES[slot.zoneCode]?.[slot.col <= 10 ? 0 : 1] ?? 0;
  return simplify([B_GATE, [aisle, B_SOUTH_LANE], [aisle, z], [x, z]]);
};

/**
 * Route for Underground parking facility C (SPACEIN Tower, B1/B2).
 * Clockwise traffic loop: North aisle -> East aisle -> South aisle -> West aisle,
 * with middle aisle and cross connecting aisle.
 */
export const buildUndergroundRoute = (
  floorIndex: number,
  slot: { position: { x: number; z: number }; rowCode?: string; zoneCode?: string }
): Pt[] => {
  const { x, z } = slot.position;
  const start: Pt[] = floorIndex === 0
    ? [[-24, 21], [-24, 11]]
    : [[16, 0.2], [5.8, 0.2]];

  const row = (slot.rowCode || slot.zoneCode || 'A').toUpperCase();
  let access: Pt;
  let waypoints: Pt[] = [];

  if (row === 'G') {
    access = [-35.8, z];
    if (floorIndex === 0) {
      waypoints = [[-35.8, 11]];
    } else {
      waypoints = [[5.8, 11], [-35.8, 11]];
    }
  } else if (row === 'H') {
    access = [35.8, z];
    if (floorIndex === 0) {
      waypoints = [[-35.8, 11], [-35.8, -21.8], [35.8, -21.8]];
    } else {
      waypoints = [[5.8, -5.4], [-35.8, -5.4], [-35.8, -21.8], [35.8, -21.8]];
    }
  } else if (row === 'A' || row === 'B') {
    access = [x, -21.8];
    if (floorIndex === 0) {
      waypoints = [[-35.8, 11], [-35.8, -21.8]];
    } else {
      waypoints = [[5.8, -5.4], [-35.8, -5.4], [-35.8, -21.8]];
    }
  } else if (row === 'C' || row === 'D') {
    access = [x, -5.4];
    if (floorIndex === 0) {
      waypoints = [[-35.8, 11], [-35.8, -21.8], [35.8, -21.8], [35.8, -5.4]];
    } else {
      waypoints = [[5.8, -5.4]];
    }
  } else {
    // Row E, F: South aisle z = 11.0
    access = [x, 11];
    if (floorIndex === 0) {
      waypoints = [];
    } else {
      waypoints = [[5.8, 11]];
    }
  }

  return simplify([...start, ...waypoints, access, [x, z]]);
};
