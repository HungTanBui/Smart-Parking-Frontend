/**
 * Cấu hình Google Sign-In. Nếu VITE_GOOGLE_CLIENT_ID trống thì nút Google bị ẩn.
 */
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';
export const isGoogleAuthEnabled = GOOGLE_CLIENT_ID.length > 0;
