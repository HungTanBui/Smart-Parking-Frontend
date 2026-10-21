import {
  toVnLocalInputValue,
  vnLocalInputToUtcIso,
  type LotPricing,
  type PricingFormValues,
} from '@/domain/entities/parking-lot-management.entity';
import { parseNumberInput } from './adminHelpers';

// Form "Đổi giá": tạo phiên bản bảng giá mới (quy tắc giống backend).

export type PricingNumberField =
  | 'graceMinutes'
  | 'roundingMinutes'
  | 'firstBlockMinutes'
  | 'firstBlockPrice'
  | 'hourlyPrice'
  | 'extendedBlockMinutes'
  | 'extendedBlockPrice'
  | 'overnightFee'
  | 'monthlyFee'
  | 'maxDynamicMultiplier';

export interface PricingFormState {
  applyNow: boolean;
  /** Giờ Việt Nam, dạng của <input type="datetime-local">. */
  effectiveFromVn: string;
  numbers: Record<PricingNumberField, string>;
  overnightStart: string;
  overnightEnd: string;
}

export const MINUTE_FIELDS: { key: PricingNumberField; max: number }[] = [
  { key: 'graceMinutes', max: 1440 },
  { key: 'roundingMinutes', max: 1440 },
  { key: 'firstBlockMinutes', max: 1439 },
  { key: 'extendedBlockMinutes', max: 10080 },
];

export const PRICE_FIELDS: PricingNumberField[] = ['firstBlockPrice', 'hourlyPrice', 'extendedBlockPrice', 'overnightFee', 'monthlyFee'];

const MAX_PRICE = 1_000_000_000;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const toPricingFormState = (current: LotPricing | null | undefined, now = new Date()): PricingFormState => ({
  applyNow: true,
  effectiveFromVn: toVnLocalInputValue(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
  numbers: {
    graceMinutes: String(current?.graceMinutes ?? 15),
    roundingMinutes: String(current?.roundingMinutes ?? 15),
    firstBlockMinutes: String(current?.firstBlockMinutes ?? 90),
    firstBlockPrice: String(current?.firstBlockPrice ?? 30000),
    hourlyPrice: String(current?.hourlyPrice ?? 10000),
    extendedBlockMinutes: String(current?.extendedBlockMinutes ?? 720),
    extendedBlockPrice: String(current?.extendedBlockPrice ?? 75000),
    overnightFee: String(current?.overnightFee ?? 50000),
    monthlyFee: String(current?.monthlyFee ?? 1600000),
    maxDynamicMultiplier: String(current?.maxDynamicMultiplier ?? 1.5),
  },
  overnightStart: current?.overnightStart ?? '22:00',
  overnightEnd: current?.overnightEnd ?? '06:00',
});

/** Bỏ dấu chấm/khoảng trắng phân cách nghìn: "30.000" → 30000. */
const parseMoney = (value: string): number | null => {
  const cleaned = value.replace(/[\s.]/g, '');
  return parseNumberInput(cleaned);
};

export const validatePricingForm = (form: PricingFormState, now = new Date()): Record<string, string> => {
  const errors: Record<string, string> = {};

  for (const { key, max } of MINUTE_FIELDS) {
    const v = parseNumberInput(form.numbers[key]);
    if (v === null || !Number.isInteger(v) || v < 1 || v > max) {
      errors[key] =
        key === 'firstBlockMinutes' ? 'Block đầu phải từ 1 đến 1439 phút (ngắn hơn 24 giờ).' : `Số phút phải từ 1 đến ${max.toLocaleString('vi-VN')}.`;
    }
  }

  for (const key of PRICE_FIELDS) {
    const v = parseMoney(form.numbers[key]);
    if (v === null || !Number.isInteger(v) || v < 0 || v > MAX_PRICE) {
      errors[key] = 'Giá phải là số nguyên VND từ 0 đến 1.000.000.000.';
    }
  }

  const multiplier = parseNumberInput(form.numbers.maxDynamicMultiplier);
  if (multiplier === null || Number.isNaN(multiplier) || multiplier < 1 || multiplier > 1.5) {
    errors.maxDynamicMultiplier = 'Hệ số giá động tối đa phải từ 1,0 đến 1,5 (BR-PAY-05).';
  }

  if (!TIME_PATTERN.test(form.overnightStart)) errors.overnightStart = 'Giờ phải có dạng HH:mm, ví dụ 22:00.';
  if (!TIME_PATTERN.test(form.overnightEnd)) errors.overnightEnd = 'Giờ phải có dạng HH:mm, ví dụ 06:00.';
  if (!errors.overnightStart && !errors.overnightEnd && form.overnightStart === form.overnightEnd) {
    errors.overnightEnd = 'Giờ bắt đầu và giờ kết thúc qua đêm không được trùng nhau.';
  }

  if (!form.applyNow) {
    const iso = vnLocalInputToUtcIso(form.effectiveFromVn);
    if (!iso) errors.effectiveFrom = 'Vui lòng chọn thời điểm áp dụng.';
    else if (new Date(iso).getTime() <= now.getTime()) errors.effectiveFrom = 'Thời điểm áp dụng phải ở tương lai. Chọn "Áp dụng ngay" nếu muốn đổi giá bây giờ.';
  }

  return errors;
};

export const toPricingValues = (form: PricingFormState): PricingFormValues => {
  const n = (key: PricingNumberField) => parseNumberInput(form.numbers[key]);
  const money = (key: PricingNumberField) => parseMoney(form.numbers[key]);
  return {
    effectiveFrom: form.applyNow ? null : vnLocalInputToUtcIso(form.effectiveFromVn),
    graceMinutes: n('graceMinutes'),
    roundingMinutes: n('roundingMinutes'),
    firstBlockMinutes: n('firstBlockMinutes'),
    firstBlockPrice: money('firstBlockPrice'),
    hourlyPrice: money('hourlyPrice'),
    extendedBlockMinutes: n('extendedBlockMinutes'),
    extendedBlockPrice: money('extendedBlockPrice'),
    overnightFee: money('overnightFee'),
    overnightStart: form.overnightStart,
    overnightEnd: form.overnightEnd,
    monthlyFee: money('monthlyFee'),
    maxDynamicMultiplier: n('maxDynamicMultiplier'),
  };
};
