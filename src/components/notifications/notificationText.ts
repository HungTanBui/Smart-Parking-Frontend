/** Removes `**` pairs for plain-text sinks (toasts); a lone marker is kept as typed. */
export const stripHighlight = (text: string): string => text.replace(/\*\*(.+?)\*\*/g, '$1');

const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const STEPS: [number, Intl.RelativeTimeFormatUnit, number][] = [
  [3600, 'minute', 60],
  [86400, 'hour', 3600],
  [604800, 'day', 86400],
];

export const relativeTime = (iso: string, now = Date.now()): string => {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return iso;
  const seconds = Math.round((time - now) / 1000);
  if (Math.abs(seconds) < 60) return 'Vừa xong';
  for (const [limit, unit, size] of STEPS) {
    if (Math.abs(seconds) < limit) return rtf.format(Math.round(seconds / size), unit);
  }
  return dateFormat.format(time);
};
