import { vnDate } from './PayrollUi';

/** Gắn " – tên" sau ngày; tên trống thì bỏ phần này. */
const withName = (date: string, name: string) => {
  const trimmed = name.trim();
  return `${vnDate(date)}${trimmed ? ` – ${trimmed}` : ''}`;
};

/** "Đã thêm ngày lễ 02/09/2026 – Quốc khánh."; không có tên thì bỏ phần sau dấu gạch. */
export const addedHolidayMessage = (date: string, name: string) => `Đã thêm ngày lễ ${withName(date, name)}.`;

/** "Đã thêm ngày nghỉ của bãi 15/03/2026 – Ngày thành lập."; không có tên thì bỏ phần sau dấu gạch. */
export const addedLotDayMessage = (date: string, name: string) => `Đã thêm ngày nghỉ của bãi ${withName(date, name)}.`;
