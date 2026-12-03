// Mirrors the Booking service rule: a booked car may enter at most this many minutes before its start.
export const EARLY_ENTRY_MINUTES = 15;

/** True when a booking starting at `startTimeIso` cannot be used to enter yet; false when the time is unknown. */
export function isTooEarlyForCheckIn(startTimeIso: string | undefined, nowMs = Date.now()): boolean {
  return !!startTimeIso && Date.parse(startTimeIso) - nowMs > EARLY_ENTRY_MINUTES * 60_000;
}
