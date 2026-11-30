import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  clearAllBookingDrafts,
  clearBookingDraft,
  getBookingDraftKey,
  loadBookingDraft,
  normalizeDraftOwnerKey,
  purgeLegacyBookingDrafts,
  saveBookingDraft,
} from '../bookingDraft';
import { useUserStore } from '@/stores/useUserStore';

describe('bookingDraft (account-scoped drafts)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('scopes drafts per account and strips contact PII from persisted drafts', () => {
    const ownerA = normalizeDraftOwnerKey('user-a', 'a@example.com');
    const ownerB = normalizeDraftOwnerKey('user-b', 'b@example.com');

    saveBookingDraft(ownerA, 'lot-a', 'A-01', {
      bookingType: 'hourly',
      bookingDate: '2026-11-23',
      endDate: '2026-11-23',
      startTime: '10:00',
      endTime: '12:00',
      selectedVehicleId: 'veh-a',
      ...( {
        contactLastName: 'NGUYEN',
        contactFirstName: 'VAN A',
        contactPhone: '0901112222',
        contactEmail: 'a@example.com',
      } as Record<string, string> ),
    });

    const loadedA = loadBookingDraft(ownerA, 'lot-a', 'A-01');
    expect(loadedA?.selectedVehicleId).toBe('veh-a');
    expect(loadedA).not.toHaveProperty('contactEmail');
    expect(loadedA).not.toHaveProperty('contactPhone');
    expect(loadedA).not.toHaveProperty('contactLastName');
    expect(loadBookingDraft(ownerB, 'lot-a', 'A-01')).toBeNull();
    expect(getBookingDraftKey(ownerA, 'lot-a', 'A-01')).not.toBe(getBookingDraftKey(ownerB, 'lot-a', 'A-01'));
  });

  it('strips legacy contact PII from pre-existing v2 drafts on load and purges unowned drafts', () => {
    const ownerA = normalizeDraftOwnerKey('user-a', 'a@example.com');
    sessionStorage.setItem(
      getBookingDraftKey(ownerA, 'lot-a', 'A-01'),
      JSON.stringify({
        ownerKey: ownerA,
        bookingType: 'hourly',
        bookingDate: '2026-11-23',
        endDate: '2026-11-23',
        startTime: '10:00',
        endTime: '12:00',
        selectedVehicleId: 'veh-a',
        contactEmail: 'legacy-pii@example.com',
        contactPhone: '0901112222',
        savedAt: Date.now(),
      })
    );
    sessionStorage.setItem(
      'spacein_booking_draft_lot-a_a-01',
      JSON.stringify({
        contactEmail: 'leaked@example.com',
        contactLastName: 'LEAKED',
        savedAt: Date.now(),
      })
    );

    const loadedA = loadBookingDraft(ownerA, 'lot-a', 'A-01');
    expect(loadedA).not.toHaveProperty('contactEmail');
    expect(loadedA).not.toHaveProperty('contactPhone');
    expect(loadedA?.selectedVehicleId).toBe('veh-a');

    const loaded = loadBookingDraft('user-b', 'lot-a', 'A-01');
    expect(loaded).toBeNull();
    expect(sessionStorage.getItem('spacein_booking_draft_lot-a_a-01')).toBeNull();
  });

  it('clears all booking drafts on user logout', () => {
    const ownerA = normalizeDraftOwnerKey('user-a', 'a@example.com');
    saveBookingDraft(ownerA, 'lot-a', 'A-01', {
      bookingType: 'hourly',
      bookingDate: '2026-11-23',
      endDate: '2026-11-23',
      startTime: '10:00',
      endTime: '12:00',
      selectedVehicleId: 'veh-a',
    });
    sessionStorage.setItem('spacein_booking_draft_legacy_key', '{}');

    useUserStore.getState().logout({ remote: false });

    expect(loadBookingDraft(ownerA, 'lot-a', 'A-01')).toBeNull();
    expect(sessionStorage.getItem('spacein_booking_draft_legacy_key')).toBeNull();
  });

  it('keeps scoped v2 drafts intact when purging only legacy keys', () => {
    const ownerA = normalizeDraftOwnerKey('user-a', 'a@example.com');
    saveBookingDraft(ownerA, 'lot-a', 'A-01', {
      bookingType: 'hourly',
      bookingDate: '2026-11-23',
      endDate: '2026-11-23',
      startTime: '10:00',
      endTime: '12:00',
      selectedVehicleId: 'veh-a',
    });
    sessionStorage.setItem('spacein_booking_draft_old', '{}');

    purgeLegacyBookingDrafts();

    expect(sessionStorage.getItem('spacein_booking_draft_old')).toBeNull();
    expect(loadBookingDraft(ownerA, 'lot-a', 'A-01')).not.toBeNull();

    clearAllBookingDrafts();
    expect(loadBookingDraft(ownerA, 'lot-a', 'A-01')).toBeNull();
  });

  it('handles fallback keys, monthly drafts, TTL expiry, malformed JSON, clearBookingDraft, and storage errors', () => {
    expect(normalizeDraftOwnerKey(null, ' B@Example.com ')).toBe('b@example.com');
    expect(normalizeDraftOwnerKey(undefined, undefined)).toBe('');
    expect(getBookingDraftKey('user-1', 'lot-1', '   ')).toContain('_random');

    // Empty owner or lotId no-ops safely
    saveBookingDraft('', 'lot-1', 'A-01', {
      bookingType: 'monthly',
      bookingDate: '2026-11-23',
      endDate: '2026-12-23',
      startTime: '08:00',
      endTime: '08:00',
      selectedVehicleId: 'veh-1',
    });
    expect(loadBookingDraft('', 'lot-1', 'A-01')).toBeNull();
    clearBookingDraft('', 'lot-1', 'A-01');

    // Monthly draft round-trip and clearBookingDraft
    saveBookingDraft('user-1', 'lot-1', '', {
      bookingType: 'monthly',
      bookingDate: '2026-11-23',
      endDate: '2026-12-23',
      startTime: '08:00',
      endTime: '08:00',
      selectedVehicleId: 'veh-1',
    });
    const monthly = loadBookingDraft('user-1', 'lot-1', '');
    expect(monthly?.bookingType).toBe('monthly');
    clearBookingDraft('user-1', 'lot-1', '');
    expect(loadBookingDraft('user-1', 'lot-1', '')).toBeNull();

    // Missing optional fields default to empty strings
    const partialKey = getBookingDraftKey('user-1', 'lot-1', 'B-01');
    sessionStorage.setItem(
      partialKey,
      JSON.stringify({
        ownerKey: 'user-1',
        bookingType: 'monthly',
        savedAt: Date.now(),
      })
    );
    expect(loadBookingDraft('user-1', 'lot-1', 'B-01')).toEqual({
      ownerKey: 'user-1',
      bookingType: 'monthly',
      bookingDate: '',
      endDate: '',
      startTime: '',
      endTime: '',
      selectedVehicleId: '',
      savedAt: expect.any(Number),
    });

    // Expired draft (> 30 mins) is evicted
    const expiredKey = getBookingDraftKey('user-1', 'lot-1', 'B-02');
    sessionStorage.setItem(
      expiredKey,
      JSON.stringify({
        ownerKey: 'user-1',
        savedAt: Date.now() - 31 * 60 * 1000,
      })
    );
    expect(loadBookingDraft('user-1', 'lot-1', 'B-02')).toBeNull();
    expect(sessionStorage.getItem(expiredKey)).toBeNull();

    // Malformed JSON returns null
    const badJsonKey = getBookingDraftKey('user-1', 'lot-1', 'B-03');
    sessionStorage.setItem(badJsonKey, '{not-json');
    expect(loadBookingDraft('user-1', 'lot-1', 'B-03')).toBeNull();

    // Storage access errors are swallowed gracefully
    const keySpy = vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(() => purgeLegacyBookingDrafts()).not.toThrow();
    keySpy.mockRestore();
  });
});
