// Small formatters for the lot owner's staff page.

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hourCycle: 'h23',
});

/** "2026-10-28T08:14:00Z" → "28/10/2026 15:14" (Vietnam time, same layout as the admin staff page). */
export const formatOnDutySince = (iso: string): string => {
  const parts = Object.fromEntries(dateTimeFormat.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
};

/** "Nguyễn Văn An" → "NA"; "An" → "AN"; empty → "?". */
export const staffInitials = (name: string | null): string => {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
};

/** Longest shift note the server accepts. */
export const NOTE_MAX = 500;

/** Message of a thrown error (ApiError carries the server's Vietnamese message), or the fallback. */
export const errorText = (e: unknown, fallback: string): string => (e instanceof Error && e.message ? e.message : fallback);

/** Lower-case, accent-free text so "nguyen" finds "Nguyễn". */
export const normalizeSearch = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
