// Định dạng ngày / giờ Việt Nam và các phép tính khoảng ngày cho trang Ca & chấm công.
import { addDays, todayVn } from '@/components/manager/dashboardData';

export { addDays, todayVn };

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});


const partsOf = (format: Intl.DateTimeFormat, iso: string) =>
  Object.fromEntries(format.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));

/** ISO UTC → "HH:mm" (giờ VN); null → "—". */
export const formatTime = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const parts = partsOf(timeFormat, iso);
  return `${parts.hour}:${parts.minute}`;
};

/** Giờ làm của một phân công theo giờ VN, ví dụ "06:00–14:00" hoặc "22:00–06:00 (+1)" cho ca qua đêm. */
export const assignmentHoursLabel = (a: { startsAt: string; endsAt: string }): string => {
  const overnight = vnDateOf(a.endsAt) > vnDateOf(a.startsAt);
  return `${formatTime(a.startsAt)}–${formatTime(a.endsAt)}${overnight ? ' (+1)' : ''}`;
};

/** Giờ nghỉ cố định của một phân công, ví dụ "nghỉ 10:00–10:30"; null khi không có nghỉ. */
export const assignmentBreakLabel = (a: { breakStartsAt?: string | null; breakEndsAt?: string | null }): string | null =>
  a.breakStartsAt && a.breakEndsAt ? `nghỉ ${formatTime(a.breakStartsAt)}–${formatTime(a.breakEndsAt)}` : null;

/** Ngày "yyyy-MM-dd" theo giờ VN của một thời điểm ISO UTC. */
const vnDateOf = (iso: string): string => new Date(new Date(iso).getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

/** ISO UTC → "dd/MM/yyyy HH:mm" (giờ VN). */
export const formatDateTime = (iso: string): string => {
  const p = partsOf(dateTimeFormat, iso);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
};

/** "yyyy-MM-dd" → "dd/MM/yyyy" (ngày làm việc, không phụ thuộc múi giờ). */
export const formatDate = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** ISO UTC → giá trị cho <input type="datetime-local"> theo giờ VN. */
export const isoToVnInput = (iso: string | null): string => {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + VN_OFFSET_MS).toISOString().slice(0, 16);
};

/** Giá trị <input type="datetime-local"> (giờ VN) → ISO UTC; rỗng → null. */
export const vnInputToIso = (value: string): string | null => {
  if (!value) return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const utc = new Date(`${withSeconds}.000Z`).getTime() - VN_OFFSET_MS;
  return new Date(utc).toISOString();
};

export const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** "yyyy-MM-dd" → "T2 02/11". */
export const weekdayDateLabel = (date: string): string => {
  const index = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return `${WEEKDAY_LABELS[index]} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
};

/** Thứ Hai của tuần chứa ngày (giờ VN). */
export const mondayOf = (date: string): string => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
};

/** Bảy ngày của tuần bắt đầu từ Thứ Hai. */
export const weekDates = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** Thứ Hai của tuần hiện tại (giờ VN). */
export const currentMonday = (now: Date = new Date()): string => mondayOf(todayVn(now));

/** Khoảng ngày của tháng hiện tại (giờ VN). */
export const currentMonthRange = (now: Date = new Date()): { from: string; to: string } => {
  const today = todayVn(now);
  const first = `${today.slice(0, 7)}-01`;
  const last = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0));
  return { from: first, to: last.toISOString().slice(0, 10) };
};

/** Thời lượng ca (phút), ca qua đêm cộng 24 giờ; end = start → 0. */
export const shiftLengthMinutes = (startTime: string, endTime: string): number => {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  return (end - start + 24 * 60) % (24 * 60);
};

/** true khi ca kết thúc không muộn hơn giờ bắt đầu (qua đêm). */
export const isOvernightShift = (startTime: string, endTime: string): boolean => endTime <= startTime;

/** Lỗi khoảng ngày (tối đa `maxDays` ngày) hoặc null khi hợp lệ. */
export const rangeError = (from: string, to: string, maxDays = 31): string | null => {
  if (!from || !to) return 'Chọn khoảng ngày.';
  if (to < from) return 'Ngày kết thúc phải sau ngày bắt đầu.';
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > maxDays) return `Khoảng ngày tối đa ${maxDays} ngày.`;
  return null;
};

/** Loại ca theo giờ bắt đầu (giờ VN "HH:mm"): trước 11h là sáng, trước 17h là chiều, còn lại là tối. */
export type ShiftTone = 'morning' | 'afternoon' | 'night';
export const shiftTone = (startTime: string): ShiftTone => {
  const hour = Number(startTime.slice(0, 2));
  if (hour >= 4 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  return 'night';
};

/** Giờ của một ca theo mẫu, ví dụ "06:00–14:00" hoặc "19:00–02:00 (+1)". */
export const shiftHoursLabel = (s: { startTime: string; endTime: string }): string =>
  `${s.startTime}–${s.endTime}${isOvernightShift(s.startTime, s.endTime) ? ' (+1)' : ''}`;

/** Giờ nghỉ của một ca theo mẫu, ví dụ "nghỉ 09:45–10:15"; null khi không có nghỉ. */
export const shiftBreakLabel = (s: { breakStartTime?: string | null; breakEndTime?: string | null }): string | null =>
  s.breakStartTime && s.breakEndTime ? `nghỉ ${s.breakStartTime}–${s.breakEndTime}` : null;

/** Phút làm của một phân công (trừ giờ nghỉ). */
export const assignmentPaidMinutes = (a: { startsAt: string; endsAt: string; breakMinutes: number }): number =>
  Math.max(0, Math.round((Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 60_000) - a.breakMinutes);

/** 450 → "7,5 giờ"; 480 → "8 giờ". */
export const hoursText = (minutes: number): string => {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours.toLocaleString('vi-VN')} giờ`;
};

/** 450 → "7g 30p"; 480 → "8g". */
export const minutesText = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}g ${m}p` : `${h}g`;
};

/** Số phút đã trễ tính từ giờ bắt đầu ca (ưu tiên lateMinutes từ backend nếu > 0). */
export const lateMinutesOf = (a: { startsAt: string; lateMinutes?: number }, nowMs = Date.now()): number => {
  if (a.lateMinutes && a.lateMinutes > 0) return a.lateMinutes;
  const diff = Math.floor((nowMs - Date.parse(a.startsAt)) / 60_000);
  return Math.max(0, diff);
};

/** Lưu file tải từ server về máy. */
export const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
