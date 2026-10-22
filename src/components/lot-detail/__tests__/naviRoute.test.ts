import { describe, it, expect } from 'vitest';
import { buildGuideRoute, dist } from '../naviRoute';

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

      // Assert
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
      expect(route).toEqual([[-38, 22], [-38, 12.5], [-32.5, 9.4], [-32.5, 9.4], [-32.5, 16]]);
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
});
