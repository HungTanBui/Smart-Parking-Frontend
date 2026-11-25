import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearAllBookingDrafts,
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
});
