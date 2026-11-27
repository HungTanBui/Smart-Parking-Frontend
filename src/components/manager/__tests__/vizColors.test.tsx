import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { SLOT_STATUS_VIZ_COLORS, useVizColors } from '../vizColors';
import { useThemeStore } from '@/stores/useThemeStore';

describe('vizColors', () => {
  it('exposes canonical slot status tokens and returns theme-aware viz colors', () => {
    expect(SLOT_STATUS_VIZ_COLORS.available).toContain('--status-avail');
    expect(SLOT_STATUS_VIZ_COLORS.occupied).toContain('--status-occ');
    expect(SLOT_STATUS_VIZ_COLORS.reserved).toContain('--status-res');
    expect(SLOT_STATUS_VIZ_COLORS.maintenance).toContain('--status-maint');
    expect(SLOT_STATUS_VIZ_COLORS.unavailable).toContain('--status-unavail');

    const { result } = renderHook(() => useVizColors());
    expect(result.current).toEqual({
      s1: 'var(--primary, #059669)',
      s2: 'var(--status-info, #0284c7)',
      surface: 'var(--bg-surface)',
      primary: 'var(--primary, #059669)',
      occupied: SLOT_STATUS_VIZ_COLORS.occupied,
      reserved: SLOT_STATUS_VIZ_COLORS.reserved,
      available: SLOT_STATUS_VIZ_COLORS.available,
      maintenance: SLOT_STATUS_VIZ_COLORS.maintenance,
      unavailable: SLOT_STATUS_VIZ_COLORS.unavailable,
    });

    act(() => {
      useThemeStore.getState().toggleTheme?.();
    });
    expect(result.current.primary).toBe('var(--primary, #059669)');
  });
});
