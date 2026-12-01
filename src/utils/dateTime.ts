const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

/**
 * Returns the current or given date formatted as YYYY-MM-DD in Vietnam timezone (Asia/Ho_Chi_Minh).
 */
export function todayVnDate(now: Date = new Date()): string {
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
}

/**
 * Formats an ISO timestamp in vi-VN locale pinned to Asia/Ho_Chi_Minh timezone.
 */
export function formatVnDateTime(dateStr?: string | null, { showSeconds = true } = {}): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('vi-VN', {
      timeZone: VN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: showSeconds ? '2-digit' : undefined,
    });
  } catch {
    return dateStr;
  }
}

/**
 * Formats a date-only string in vi-VN locale pinned to Asia/Ho_Chi_Minh timezone.
 */
export function formatVnDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  try {
    const d = dateStr instanceof Date ? dateStr : new Date(dateStr);
    if (Number.isNaN(d.getTime())) return typeof dateStr === 'string' ? dateStr : '—';
    return d.toLocaleDateString('vi-VN', {
      timeZone: VN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return typeof dateStr === 'string' ? dateStr : '—';
  }
}

/**
 * Formats an amount in VND cleanly.
 */
export function formatVnd(amount?: number | null, suffix: 'đ' | '₫' = 'đ'): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return `0 ${suffix}`;
  return `${Math.round(amount).toLocaleString('vi-VN')} ${suffix}`;
}
