import {
  AMENITY_LABELS,
  type LotAmenity,
  type LotFormValues,
  type ManagedParkingLot,
} from '@/domain/entities/parking-lot-management.entity';
import { parseNumberInput } from './adminHelpers';

// Trạng thái + kiểm tra phía client của form bãi đỗ (quy tắc giống backend).

/** Giá trị thô của form (chuỗi), để người dùng gõ số thập phân tự nhiên. */
export interface LotFormState {
  code: string;
  name: string;
  address: string;
  description: string;
  latitude: string;
  longitude: string;
  entranceLatitude: string;
  entranceLongitude: string;
  is24Hours: boolean;
  openTime: string;
  closeTime: string;
  contactPhone: string;
  heightLimitMeters: string;
  isCovered: boolean;
  amenities: LotAmenity[];
  searchRadiusMeters: string;
}

export const ALL_AMENITIES = Object.keys(AMENITY_LABELS) as LotAmenity[];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PHONE_PATTERN = /^0(2\d{9}|[35789]\d{8})$/;

const numberText = (value: number | null | undefined): string => (value == null ? '' : String(value));

export const toLotFormState = (lot?: ManagedParkingLot | null): LotFormState => ({
  code: lot?.code ?? '',
  name: lot?.name ?? '',
  address: lot?.address ?? '',
  description: lot?.description ?? '',
  latitude: numberText(lot?.latitude),
  longitude: numberText(lot?.longitude),
  entranceLatitude: numberText(lot?.entranceLatitude),
  entranceLongitude: numberText(lot?.entranceLongitude),
  is24Hours: lot?.is24Hours ?? true,
  openTime: lot?.openTime ?? '',
  closeTime: lot?.closeTime ?? '',
  contactPhone: lot?.contactPhone ?? '',
  heightLimitMeters: numberText(lot?.heightLimitMeters),
  isCovered: lot?.isCovered ?? false,
  amenities: lot?.amenities ?? [],
  searchRadiusMeters: numberText(lot?.searchRadiusMeters ?? 1000),
});

/** Chuẩn hóa số điện thoại VN giống backend; null nếu không hợp lệ. */
export const normalizeVnPhone = (value: string): string | null => {
  let digits = value.trim().replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('84') && digits.length >= 11) digits = `0${digits.slice(2)}`;
  return PHONE_PATTERN.test(digits) ? digits : null;
};

/** Kiểm tra phía client (giống quy tắc backend). Trả về lỗi theo trường; rỗng = hợp lệ. */
export const validateLotForm = (form: LotFormState, isCreate: boolean): Record<string, string> => {
  const errors: Record<string, string> = {};
  const num = (v: string) => parseNumberInput(v);

  if (isCreate && form.code.trim()) {
    const code = form.code.trim().toLowerCase();
    if (code.length < 3 || code.length > 50 || !CODE_PATTERN.test(code)) {
      errors.code = 'Mã chỉ gồm chữ thường không dấu, số và dấu gạch nối, dài 3–50 ký tự (ví dụ: bai-xe-ben-thanh).';
    }
  }

  if (!form.name.trim()) errors.name = 'Vui lòng nhập tên bãi đỗ.';
  else if (form.name.trim().length > 150) errors.name = 'Tên bãi đỗ tối đa 150 ký tự.';

  if (!form.address.trim()) errors.address = 'Vui lòng nhập địa chỉ bãi đỗ.';
  else if (form.address.trim().length > 255) errors.address = 'Địa chỉ tối đa 255 ký tự.';

  if (form.description.trim().length > 1000) errors.description = 'Mô tả tối đa 1000 ký tự.';

  const lat = num(form.latitude);
  const lng = num(form.longitude);
  if (lat === null) errors.latitude = 'Vui lòng nhập vĩ độ.';
  else if (Number.isNaN(lat) || lat < -90 || lat > 90) errors.latitude = 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
  if (lng === null) errors.longitude = 'Vui lòng nhập kinh độ.';
  else if (Number.isNaN(lng) || lng < -180 || lng > 180) errors.longitude = 'Kinh độ phải nằm trong khoảng -180 đến 180.';

  const eLat = num(form.entranceLatitude);
  const eLng = num(form.entranceLongitude);
  if ((eLat === null) !== (eLng === null)) {
    errors.entranceLatitude = 'Tọa độ cổng vào cần có đủ vĩ độ và kinh độ.';
  } else {
    if (eLat !== null && (Number.isNaN(eLat) || eLat < -90 || eLat > 90)) errors.entranceLatitude = 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
    if (eLng !== null && (Number.isNaN(eLng) || eLng < -180 || eLng > 180)) errors.entranceLongitude = 'Kinh độ phải nằm trong khoảng -180 đến 180.';
  }

  if (!form.is24Hours) {
    if (!TIME_PATTERN.test(form.openTime)) errors.openTime = 'Nhập giờ mở cửa dạng HH:mm, ví dụ 06:00.';
    if (!TIME_PATTERN.test(form.closeTime)) errors.closeTime = 'Nhập giờ đóng cửa dạng HH:mm, ví dụ 22:00.';
    if (!errors.openTime && !errors.closeTime && form.openTime === form.closeTime) {
      errors.closeTime = 'Giờ mở cửa và giờ đóng cửa không được trùng nhau.';
    }
  }

  if (form.contactPhone.trim() && !normalizeVnPhone(form.contactPhone)) {
    errors.contactPhone = 'Số điện thoại không hợp lệ. Ví dụ: 0901234567 hoặc 02838123456.';
  }

  const height = num(form.heightLimitMeters);
  if (height !== null && (Number.isNaN(height) || height < 1.5 || height > 5)) {
    errors.heightLimitMeters = 'Giới hạn chiều cao phải từ 1,5 đến 5,0 mét.';
  }

  const radius = num(form.searchRadiusMeters);
  if (radius !== null && (Number.isNaN(radius) || !Number.isInteger(radius) || radius < 100 || radius > 10000)) {
    errors.searchRadiusMeters = 'Bán kính tìm kiếm phải là số nguyên từ 100 đến 10.000 mét.';
  }

  return errors;
};

export const toLotFormValues = (form: LotFormState): LotFormValues => ({
  code: form.code.trim() ? form.code.trim().toLowerCase() : null,
  name: form.name,
  address: form.address,
  description: form.description,
  latitude: parseNumberInput(form.latitude),
  longitude: parseNumberInput(form.longitude),
  entranceLatitude: parseNumberInput(form.entranceLatitude),
  entranceLongitude: parseNumberInput(form.entranceLongitude),
  is24Hours: form.is24Hours,
  openTime: form.openTime,
  closeTime: form.closeTime,
  contactPhone: form.contactPhone,
  heightLimitMeters: parseNumberInput(form.heightLimitMeters),
  isCovered: form.isCovered,
  amenities: form.amenities,
  searchRadiusMeters: parseNumberInput(form.searchRadiusMeters),
});
