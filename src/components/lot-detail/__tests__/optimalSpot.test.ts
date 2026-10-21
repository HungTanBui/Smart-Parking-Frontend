import { describe, it, expect } from 'vitest';
import { pickOptimalSpot, type LayoutSlot } from '../optimalSpot';

const layoutSlot = (id: string, floorIndex: number, x: number, z: number): LayoutSlot => ({
  id,
  floorIndex,
  position: { x, z },
  rotationY: Math.PI,
});

const live = (slotCode: string, status = 0, slotType = 0, isNearElevator = false) => ({ slotCode, status, slotType, isNearElevator });

describe('pickOptimalSpot (AAA Pattern)', () => {
  it('should prefer a free slot near the elevator over a closer one on a lower floor', () => {
    // Arrange
    const layout = [layoutSlot('G-A01', 0, 20, 16), layoutSlot('1-J01', 1, -10, -17.8)];
    const slots = [live('G-A01'), live('1-J01', 0, 0, true)];

    // Act
    const result = pickOptimalSpot(layout, slots);

    // Assert
    expect(result?.slot.id).toBe('1-J01');
    expect(result?.isNearElevator).toBe(true);
  });

  it('should prefer the lower floor when the elevator does not decide', () => {
    // Arrange
    const layout = [layoutSlot('1-G01', 1, 20, 16), layoutSlot('G-A05', 0, -20, 16)];
    const slots = [live('1-G01'), live('G-A05')];

    // Act
    const result = pickOptimalSpot(layout, slots);

    // Assert
    expect(result?.slot.id).toBe('G-A05');
  });

  it('should prefer the shorter drive from the entrance on the same floor', () => {
    // Arrange: the one-way loop starts on the west end of the south lane, so x = -20 is reached before x = 20
    const layout = [layoutSlot('G-A09', 0, 20, 16), layoutSlot('G-A01', 0, -20, 16)];
    const slots = [live('G-A09'), live('G-A01')];

    // Act
    const result = pickOptimalSpot(layout, slots);

    // Assert
    expect(result?.slot.id).toBe('G-A01');
  });

  it('should skip taken, special and unknown slots', () => {
    // Arrange
    const layout = [layoutSlot('G-A01', 0, 0, 16), layoutSlot('G-A02', 0, 2, 16), layoutSlot('G-A03', 0, 4, 16), layoutSlot('G-A04', 0, 6, 16)];
    const slots = [
      live('G-A01', 2), // occupied
      live('G-A02', 0, 3, true), // EV slot
      live('G-A03', 1), // reserved
      live('Z-Z99'), // not on the map
      live('G-A04'),
    ];

    // Act
    const result = pickOptimalSpot(layout, slots);

    // Assert
    expect(result?.slot.id).toBe('G-A04');
  });

  it('should return null when no standard slot is free', () => {
    // Arrange
    const layout = [layoutSlot('G-A01', 0, 0, 16)];

    // Act
    const result = pickOptimalSpot(layout, [live('G-A01', 2)]);

    // Assert
    expect(result).toBeNull();
  });
});
