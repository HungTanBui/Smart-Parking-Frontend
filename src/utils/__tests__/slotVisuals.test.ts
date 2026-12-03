import { describe, it, expect } from 'vitest';
import { getSlotVisuals } from '../slotVisuals';

describe('getSlotVisuals', () => {
  it('returns default visuals for available spot', () => {
    const visuals = getSlotVisuals('available');
    expect(visuals.fillColor).toBe('var(--status-avail)');
    expect(visuals.fillOpacity).toBe(0.45);
    expect(visuals.textColor).toBe('var(--slot-avail-text, var(--text-main))');
    expect(visuals.strokeColor).toBe('none');
    expect(visuals.strokeWidth).toBe(0);
    expect(visuals.isAvailable).toBe(true);
    expect(visuals.isOccupied).toBe(false);
  });

  it('returns synchronized visuals for occupied spot with dark maroon text', () => {
    const visuals = getSlotVisuals({ status: 'occupied' });
    expect(visuals.fillColor).toBe('var(--status-occ)');
    expect(visuals.fillOpacity).toBe(0.45);
    expect(visuals.textColor).toBe('var(--slot-occ-text, #881337)');
    expect(visuals.isOccupied).toBe(true);
  });

  it('supports numeric status enum (1: occupied, 2: reserved, 3: maintenance)', () => {
    const occ = getSlotVisuals({ status: 1 });
    expect(occ.isOccupied).toBe(true);
    expect(occ.fillColor).toBe('var(--status-occ)');
    expect(occ.textColor).toBe('var(--slot-occ-text, #881337)');

    const res = getSlotVisuals({ status: 2 });
    expect(res.isReserved).toBe(true);
    expect(res.fillColor).toBe('var(--status-res)');
    expect(res.textColor).toBe('var(--slot-res-text, #78350f)');

    const maint = getSlotVisuals({ status: 3 });
    expect(maint.isMaintenance).toBe(true);
    expect(maint.fillColor).toBe('var(--status-maint)');
    expect(maint.textColor).toBe('var(--slot-maint-text, #ffffff)');
  });

  it('gives priority to liveData status when provided', () => {
    const visuals = getSlotVisuals(
      { status: 'available' },
      { liveData: { status: 'occupied', plate: '51K-123.45' } }
    );
    expect(visuals.isOccupied).toBe(true);
    expect(visuals.fillColor).toBe('var(--status-occ)');
  });

  it('handles admin lotStatus and lotState correctly', () => {
    const spot = {
      id: 'A01',
      code: 'A01',
      lotStatus: 'occupied' as const,
      lotState: 'available' as const,
    };
    const visuals = getSlotVisuals(spot);
    expect(visuals.isOccupied).toBe(true);
    expect(visuals.fillColor).toBe('var(--status-occ)');
    expect(visuals.textColor).toBe('var(--slot-occ-text, #881337)');
  });

  it('handles safety switch pendingState with warning stroke and dash', () => {
    const spot = {
      id: 'A01',
      status: 'occupied',
      lotStatus: 'occupied' as const,
      pendingState: 'maintenance' as const,
    };
    const visuals = getSlotVisuals(spot);
    expect(visuals.isPending).toBe(true);
    expect(visuals.strokeColor).toBe('#f59e0b');
    expect(visuals.strokeWidth).toBe(0.35);
    expect(visuals.strokeDasharray).toBe('0.4 0.4');
  });

  it('applies glowing gold ring and filter on selection', () => {
    const visuals = getSlotVisuals('available', { isSelected: true, isAdmin: true });
    expect(visuals.strokeColor).toBe('#facc15');
    expect(visuals.strokeWidth).toBe(0.45);
    expect(visuals.filter).toBe('url(#select-glow)');
    expect(visuals.fillOpacity).toBe(0.85);

    const customerVisuals = getSlotVisuals('available', { isSelected: true, isAdmin: false });
    expect(customerVisuals.strokeColor).toBe('#facc15');
    expect(customerVisuals.strokeWidth).toBe(0.35);
    expect(customerVisuals.filter).toBe('url(#select-glow)');
  });

  it('applies batch selection visual styling', () => {
    const visuals = getSlotVisuals('available', { isBatchSelected: true, isAdmin: true });
    expect(visuals.strokeColor).toBe('#facc15');
    expect(visuals.strokeWidth).toBe(0.45);
    expect(visuals.fillOpacity).toBe(0.85);
  });

  it('handles unavailable state with slate fill and dashed stroke for admin editor', () => {
    const spot = {
      status: 'unavailable',
      lotState: 'unavailable' as const,
      lotStatus: 'free' as const,
    };
    const visuals = getSlotVisuals(spot);
    expect(visuals.isUnavailable).toBe(true);
    expect(visuals.isGhostUnavailable).toBe(false);
    expect(visuals.fillColor).toBe('var(--slot-unavail-fill, #475569)');
    expect(visuals.strokeColor).toBe('#94a3b8');
    expect(visuals.strokeDasharray).toBe('0.6 0.6');
    expect(visuals.textColor).toBe('var(--slot-unavail-text, #f8fafc)');
  });

  it('handles unavailable state on user lot view with dashed outline only, no background fill, and no hover/selection highlight', () => {
    const fromString = getSlotVisuals('unavailable', {
      isAdmin: false,
      isSelected: true,
      isHovered: true,
    });
    expect(fromString.isUnavailable).toBe(true);
    expect(fromString.isGhostUnavailable).toBe(true);
    expect(fromString.fillColor).toBe('none');
    expect(fromString.fillOpacity).toBe(0);
    expect(fromString.textColor).toBe('transparent');
    expect(fromString.strokeColor).toBe('#94a3b8');
    expect(fromString.strokeDasharray).toBe('0.6 0.6');
    expect(fromString.filter).toBeUndefined();

    const fromNumeric = getSlotVisuals(4, { isAdmin: false });
    expect(fromNumeric.isUnavailable).toBe(true);
    expect(fromNumeric.isGhostUnavailable).toBe(true);
    expect(fromNumeric.fillColor).toBe('none');
    expect(fromNumeric.fillOpacity).toBe(0);
  });

  it('handles numeric fallback, numeric liveData, hover strokes for admin/user, and selected admin unavailable opacity', () => {
    expect(getSlotVisuals(0).isAvailable).toBe(true);
    expect(getSlotVisuals({}).isAvailable).toBe(true);
    expect(getSlotVisuals({ status: 'available' }, { liveData: { status: 2 } }).isReserved).toBe(true);

    const adminUnavailableSelected = getSlotVisuals(
      { status: 'unavailable', lotState: 'unavailable', lotStatus: 'free' },
      { isSelected: true, isAdmin: true }
    );
    expect(adminUnavailableSelected.fillOpacity).toBe(0.75);

    const userHover = getSlotVisuals('available', { isHovered: true, isAdmin: false });
    expect(userHover.fillOpacity).toBe(0.65);
    expect(userHover.strokeColor).toBe('rgba(255, 255, 255, 0.75)');
    expect(userHover.strokeWidth).toBe(0.2);

    const adminHover = getSlotVisuals('available', { isHovered: true, isAdmin: true });
    expect(adminHover.fillOpacity).toBe(0.65);
    expect(adminHover.strokeColor).toBe('#38bdf8');
    expect(adminHover.strokeWidth).toBe(0.25);
  });

  it('uses --status-penalty for both free and occupied penalty slots and highlights own parked car', () => {
    const freePenalty = getSlotVisuals({ status: 'available', isPenaltySlot: true });
    expect(freePenalty.isPenalty).toBe(true);
    expect(freePenalty.fillColor).toBe('var(--status-penalty)');
    expect(freePenalty.strokeColor).toBe('var(--status-penalty)');

    const occPenalty = getSlotVisuals({ status: 'occupied', isPenaltySlot: true });
    expect(occPenalty.isPenalty).toBe(true);
    expect(occPenalty.isOccupied).toBe(true);
    expect(occPenalty.fillColor).toBe('var(--status-penalty)');

    const ownCarPenalty = getSlotVisuals(
      { status: 'occupied', isPenaltyZone: true },
      { isOwnParkedCar: true }
    );
    expect(ownCarPenalty.strokeColor).toBe('var(--slot-selected-stroke)');
    expect(ownCarPenalty.filter).toBe('url(#select-glow)');
  });
});
