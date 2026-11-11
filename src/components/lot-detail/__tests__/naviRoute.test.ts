import { describe, it, expect } from 'vitest';
import { buildGuideRoute, buildOutdoorRoute, buildUndergroundRoute, dist, type Pt } from '../naviRoute';

const slot = (x: number, z: number, rotationY: number) => ({ position: { x, z }, rotationY });

describe('naviRoute (AAA Pattern)', () => {
  describe('dist', () => {
    it('should return the euclidean distance between two points', () => {
      // Arrange
      const a: [number, number] = [0, 0];
      const b: [number, number] = [3, 4];

      // Act
      const result = dist(a, b);

      // Assert
      expect(result).toBe(5);
    });
  });

  describe('buildGuideRoute', () => {
    it('should go straight along the south lane when the slot is on the south row of floor G', () => {
      // Arrange
      const target = slot(0, 16, Math.PI);

      // Act
      const route = buildGuideRoute(0, target);

      // Assert
      expect(route).toEqual([[-38, 22], [-38, 12.5], [-32.5, 9.4], [0, 9.4], [0, 16]]);
    });

    it('should drive the whole one-way loop when the slot is on the west row of floor G', () => {
      // Arrange
      const target = slot(-38.5, 0, Math.PI / 2);

      // Act
      const route = buildGuideRoute(0, target);

      // Assert: the west lane runs south, so the slot just north of the entrance is reached the long way round
      expect(route).toEqual([
        [-38, 22], [-38, 12.5], [-32.5, 9.4],
        [32.5, 9.4], [32.5, -10.3], [-32.5, -10.3],
        [-32.5, 0], [-38.5, 0],
      ]);
    });

    it('should enter from the south-east ramp when the floor is above ground', () => {
      // Arrange
      const target = slot(0, -17.8, 0);

      // Act
      const route = buildGuideRoute(1, target);

      // Assert
      expect(route).toEqual([[28, 21], [28, 9.4], [32.5, 9.4], [32.5, -10.3], [0, -10.3], [0, -17.8]]);
    });

    it('should clamp the lane access point when a north-row slot lies beyond the loop', () => {
      // Arrange
      const target = slot(40, -17.8, 0);

      // Act
      const route = buildGuideRoute(1, target);

      // Assert
      expect(route.at(-2)).toEqual([32.5, -10.3]);
      expect(route.at(-1)).toEqual([40, -17.8]);
    });

    it('should clamp the lane access point when an east-row slot lies beyond the loop', () => {
      // Arrange
      const target = slot(38.5, -12.6, -Math.PI / 2);

      // Act
      const route = buildGuideRoute(0, target);

      // Assert
      expect(route.at(-2)).toEqual([32.5, -10.3]);
      expect(route).toContainEqual([32.5, 9.4]);
    });

    it('should add no lane corner when the slot is reached right where the entrance joins the loop', () => {
      // Arrange
      const target = slot(-32.5, 16, Math.PI);

      // Act
      const route = buildGuideRoute(0, target);

      // Assert
      expect(route).toEqual([[-38, 22], [-38, 12.5], [-32.5, 9.4], [-32.5, 16]]);
    });

    it('should always end on the slot centre', () => {
      // Arrange
      const targets = [slot(5, 2.8, 0), slot(-20, -2.8, Math.PI), slot(-38.5, 6.8, Math.PI / 2)];

      // Act
      const ends = targets.map((t) => buildGuideRoute(2, t).at(-1));

      // Assert
      expect(ends).toEqual([[5, 2.8], [-20, -2.8], [-38.5, 6.8]]);
    });
  });

  describe('buildUndergroundRoute (lot C)', () => {
    it('drives the one-way loop to a south row E slot east of the B1 entrance (the south lane runs west)', () => {
      const target = { rowCode: 'E', position: { x: -10, z: 5.4 } };
      const route = buildUndergroundRoute(0, target);
      expect(route).toEqual([
        [-24, 21], [-24, 11], [-35.8, 11], [-35.8, -21.8], [35.8, -21.8], [35.8, 11], [-10, 11], [-10, 5.4],
      ]);
    });

    it('goes straight along the south lane to a slot west of the B1 entrance', () => {
      const target = { rowCode: 'F', position: { x: -30, z: 16.6 } };
      const route = buildUndergroundRoute(0, target);
      expect(route).toEqual([[-24, 21], [-24, 11], [-30, 11], [-30, 16.6]]);
    });

    it('never drives against the lane arrows on B1 or B2', () => {
      // Lane arrows of the lot C map: north eastward, east southward, south westward, west northward,
      // middle westward, cross northward
      const allowed = ([ax, az]: Pt, [bx, bz]: Pt) => {
        if (az === bz && az === -21.8) return bx > ax;
        if (ax === bx && ax === 35.8) return bz > az;
        if (az === bz && az === 11) return bx < ax;
        if (ax === bx && ax === -35.8) return bz < az;
        if (az === bz && az === -5.4) return bx < ax;
        if (ax === bx && ax === 5.8) return bz < az;
        return true; // ramps and the last step into the slot
      };
      const targets = [
        { rowCode: 'A', position: { x: 10, z: -27.4 } }, { rowCode: 'C', position: { x: 20, z: -10 } },
        { rowCode: 'E', position: { x: 20, z: 16 } }, { rowCode: 'G', position: { x: -41.4, z: 5 } },
        { rowCode: 'H', position: { x: 41.4, z: 5 } }, { rowCode: 'K', position: { x: -20, z: -10 } },
      ];
      for (const floor of [0, 1]) {
        for (const t of targets) {
          const route = buildUndergroundRoute(floor, t);
          route.slice(1, -1).forEach((p, i) => expect(allowed(route[i], p), `${floor} ${t.rowCode} ${route[i]} -> ${p}`).toBe(true));
        }
      }
    });

    it('routes directly to west EV row G via south-west turn', () => {
      const target = { rowCode: 'G', position: { x: -41.4, z: -10.8 } };
      const route = buildUndergroundRoute(0, target);
      expect(route).toEqual([[-24, 21], [-24, 11], [-35.8, 11], [-35.8, -10.8], [-41.4, -10.8]]);
    });

    it('reaches east EV row H through the north lane, since the south lane runs west', () => {
      const target = { rowCode: 'H', position: { x: 41.4, z: -10.8 } };
      const route = buildUndergroundRoute(0, target);
      expect(route).toEqual([[-24, 21], [-24, 11], [-35.8, 11], [-35.8, -21.8], [35.8, -21.8], [35.8, -10.8], [41.4, -10.8]]);
    });
  });

  describe('buildOutdoorRoute (lot B)', () => {
    const bSlot = (zoneCode: string, col: number, x: number, z: number) => ({ zoneCode, col, position: { x, z } });
    // Slot blocks of the lot B 2D map (x0, y0, x1, y1), measured from the rendered slots; a route may only touch its own slot
    const BLOCKS: [number, number, number, number][] = [
      [-33.17, 3.58, -22.82, 30.23], [-14.51, 3.58, -4.15, 30.23], [4.16, 3.58, 14.51, 30.23], [22.82, 3.58, 33.17, 30.23],
      [-33.17, -30.23, -22.82, -3.57], [-14.51, -30.23, -4.15, -3.57], [4.16, -30.23, 14.51, -3.57], [22.82, -30.23, 33.17, -3.57],
      [-46.22, -30.23, -41.47, 30.23], [41.47, -30.23, 46.22, 30.23], [-41.47, -38.17, 41.47, -33.42],
    ];
    const cases = [
      bSlot('A', 1, -30.79, 4.75), bSlot('A', 11, -25.19, 4.75), bSlot('B', 20, -6.53, 28.6), bSlot('C', 1, 6.53, 4.75),
      bSlot('D', 15, 30.79, 15), bSlot('G', 5, 25.19, -10), bSlot('J', 12, -25.19, -28.6), bSlot('I', 3, -12.13, -4.75),
      bSlot('EV', 5, -43.85, 14), bSlot('K', 3, -43.85, -24), bSlot('E', 7, 43.85, 20), bSlot('F', 2, 43.85, -6),
      bSlot('L', 1, -40.3, -35.8), bSlot('L', 16, -1, -35.8), bSlot('L', 32, 40.3, -35.8),
    ];
    const len = (r: Pt[]) => r.slice(1).reduce((s, p, i) => s + dist(r[i], p), 0);
    // A segment that is axis-aligned crosses a block when it overlaps the block's inside on both axes
    const crosses = ([ax, ay]: Pt, [bx, by]: Pt, [x0, y0, x1, y1]: [number, number, number, number]) =>
      Math.max(ax, bx) > x0 + 0.01 && Math.min(ax, bx) < x1 - 0.01 && Math.max(ay, by) > y0 + 0.01 && Math.min(ay, by) < y1 - 0.01;

    it('starts inside the entry gate and ends on the slot centre', () => {
      for (const s of cases) {
        // Act
        const route = buildOutdoorRoute(s);

        // Assert
        expect(route[0]).toEqual([-6.5, 31]);
        expect(route[route.length - 1]).toEqual([s.position.x, s.position.z]);
      }
    });

    it('walks only along lanes: straight segments, no detour, no slot block crossed before the last step', () => {
      for (const s of cases) {
        // Act
        const route = buildOutdoorRoute(s);

        // Assert
        const segments = route.slice(1).map((p, i) => [route[i], p] as [Pt, Pt]);
        segments.forEach(([a, b]) => expect(a[0] === b[0] || a[1] === b[1]).toBe(true));
        // Every slot is north of the gate: never heading back south means no doubling back
        route.slice(1).forEach((p, i) => expect(p[1]).toBeLessThanOrEqual(route[i][1]));
        expect(len(route)).toBeGreaterThan(0);
        segments.slice(0, -1).forEach(([a, b]) => BLOCKS.forEach((blk) => expect(crosses(a, b, blk)).toBe(false)));
      }
    });

    it('uses the aisle on the side of the slot column', () => {
      // Act + Assert
      expect(buildOutdoorRoute(bSlot('A', 1, -30.79, 4.75))).toEqual([[-6.5, 31], [-37.32, 31], [-37.32, 4.75], [-30.79, 4.75]]);
      expect(buildOutdoorRoute(bSlot('A', 11, -25.19, 4.75))).toEqual([[-6.5, 31], [-18.67, 31], [-18.67, 4.75], [-25.19, 4.75]]);
      expect(buildOutdoorRoute(bSlot('C', 1, 6.53, 4.75))).toEqual([[-6.5, 31], [0, 31], [0, 4.75], [6.53, 4.75]]);
      expect(buildOutdoorRoute(bSlot('E', 7, 43.85, 20))[1]).toEqual([37.32, 31]);
    });

    it('keeps the slot as the last point even when it lies on the last turn', () => {
      // Act
      const route = buildOutdoorRoute(bSlot('X', 1, 0, 10));

      // Assert
      expect(route).toEqual([[-6.5, 31], [0, 31], [0, 10]]);
    });

    it('reaches row L by the north lane from the closest aisle', () => {
      // Act
      const route = buildOutdoorRoute(bSlot('L', 16, -1, -35.8));

      // Assert
      expect(route).toEqual([[-6.5, 31], [0, 31], [0, -31.8], [-1, -31.8], [-1, -35.8]]);
    });
  });
});
