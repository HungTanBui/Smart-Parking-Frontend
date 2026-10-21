// Route Navi walks on the 2D map: floor entrance -> one-way lane loop (S -> E -> N -> W) -> slot.
// Coordinates are the SVG map units (x, z of the building slots).

export type Pt = [number, number];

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
