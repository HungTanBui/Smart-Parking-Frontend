export const DRAFT_TTL_MS = 30 * 60 * 1000;
export const LEGACY_DRAFT_PREFIX = 'spacein_booking_draft_';
export const DRAFT_V2_PREFIX = 'spacein_booking_draft_v2_';

export interface BookingDraft {
  ownerKey: string;
  bookingType: 'hourly' | 'monthly';
  bookingDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  selectedVehicleId: string;
  savedAt: number;
}

export function normalizeDraftOwnerKey(userId?: string | null, email?: string | null): string {
  return (userId || email || '').trim().toLowerCase();
}

export function getBookingDraftKey(ownerKey: string, lotId: string, slotCode: string): string {
  const safeOwner = encodeURIComponent(ownerKey.trim().toLowerCase());
  const safeLot = lotId.trim().toLowerCase();
  const safeSlot = slotCode.trim().toLowerCase() || 'random';
  return `${DRAFT_V2_PREFIX}${safeOwner}_${safeLot}_${safeSlot}`;
}

function collectStorageKeys(prefix: string): string[] {
  if (typeof window === 'undefined') return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keys.push(k);
      }
    }
  } catch {
    return [];
  }
  return keys;
}

/**
 * Removes legacy unowned drafts (`spacein_booking_draft_<lot>_<slot>`) that do not carry an account scope.
 */
export function purgeLegacyBookingDrafts(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = collectStorageKeys(LEGACY_DRAFT_PREFIX);
    for (const k of keys) {
      if (!k.startsWith(DRAFT_V2_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Clears all booking drafts (both legacy and account-scoped v2) from sessionStorage.
 */
export function clearAllBookingDrafts(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = collectStorageKeys(LEGACY_DRAFT_PREFIX);
    for (const k of keys) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadBookingDraft(ownerKey: string, lotId: string, slotCode: string): BookingDraft | null {
  purgeLegacyBookingDrafts();
  if (typeof window === 'undefined' || !ownerKey || !lotId) return null;
  const key = getBookingDraftKey(ownerKey, lotId, slotCode);
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookingDraft>;
    if (
      !parsed?.savedAt ||
      parsed.ownerKey !== ownerKey ||
      Date.now() - parsed.savedAt > DRAFT_TTL_MS
    ) {
      sessionStorage.removeItem(key);
      return null;
    }
    // Strip any legacy contact PII fields that might exist in old sessionStorage entries.
    return {
      ownerKey: parsed.ownerKey,
      bookingType: parsed.bookingType === 'monthly' ? 'monthly' : 'hourly',
      bookingDate: parsed.bookingDate ?? '',
      endDate: parsed.endDate ?? '',
      startTime: parsed.startTime ?? '',
      endTime: parsed.endTime ?? '',
      selectedVehicleId: parsed.selectedVehicleId ?? '',
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function saveBookingDraft(
  ownerKey: string,
  lotId: string,
  slotCode: string,
  draft: Omit<BookingDraft, 'ownerKey' | 'savedAt'>
): void {
  if (typeof window === 'undefined' || !ownerKey || !lotId) return;
  try {
    const sanitizedDraft: BookingDraft = {
      ownerKey,
      bookingType: draft.bookingType === 'monthly' ? 'monthly' : 'hourly',
      bookingDate: draft.bookingDate,
      endDate: draft.endDate,
      startTime: draft.startTime,
      endTime: draft.endTime,
      selectedVehicleId: draft.selectedVehicleId,
      savedAt: Date.now(),
    };
    sessionStorage.setItem(
      getBookingDraftKey(ownerKey, lotId, slotCode),
      JSON.stringify(sanitizedDraft)
    );
  } catch {
    // ignore storage errors
  }
}

export function clearBookingDraft(ownerKey: string, lotId: string, slotCode: string): void {
  if (typeof window === 'undefined' || !ownerKey || !lotId) return;
  try {
    sessionStorage.removeItem(getBookingDraftKey(ownerKey, lotId, slotCode));
  } catch {
    // ignore storage errors
  }
}
