import React, { useState } from 'react';
import type { LotPricing, PricingFormValues } from '@/domain/entities/parking-lot-management.entity';
import { Checkbox, Field, Modal, Notice, PrimaryButton, SecondaryButton, TextInput } from './AdminUi';
import { toApiErrorInfo } from './adminHelpers';
import { toPricingFormState, toPricingValues, validatePricingForm, type PricingFormState, type PricingNumberField } from './pricingForm';

const NUMBER_FIELDS: { key: PricingNumberField; label: string; hint?: string; suffix: string }[] = [
  { key: 'graceMinutes', label: 'Thời gian miễn phí', hint: 'Đỗ ngắn hơn thì không tính tiền', suffix: 'phút' },
  { key: 'roundingMinutes', label: 'Làm tròn thời gian', hint: 'Bước làm tròn khi tính tiền', suffix: 'phút' },
  { key: 'firstBlockMinutes', label: 'Block đầu', hint: 'Phải ngắn hơn 24 giờ', suffix: 'phút' },
  { key: 'firstBlockPrice', label: 'Giá block đầu', suffix: '₫' },
  { key: 'hourlyPrice', label: 'Giá mỗi giờ tiếp theo', suffix: '₫' },
  { key: 'extendedBlockMinutes', label: 'Block khi đỗ quá 24 giờ', suffix: 'phút' },
  { key: 'extendedBlockPrice', label: 'Giá mỗi block quá 24 giờ', suffix: '₫' },
  { key: 'overnightFee', label: 'Phí qua đêm', suffix: '₫' },
  { key: 'monthlyFee', label: 'Vé tháng', suffix: '₫' },
  { key: 'maxDynamicMultiplier', label: 'Hệ số giá động tối đa', hint: '1,0 – 1,5', suffix: '×' },
];

interface PricingFormModalProps {
  current: LotPricing | null | undefined;
  onClose: () => void;
  onSubmit: (values: PricingFormValues) => Promise<void>;
}

/** "Đổi giá": tạo phiên bản bảng giá mới, áp dụng ngay hoặc hẹn giờ (nhập giờ Việt Nam, gửi UTC). */
export const PricingFormModal: React.FC<PricingFormModalProps> = ({ current, onClose, onSubmit }) => {
  const [form, setForm] = useState<PricingFormState>(() => toPricingFormState(current));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setNumber = (key: PricingNumberField, value: string) => setForm((f) => ({ ...f, numbers: { ...f.numbers, [key]: value } }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const clientErrors = validatePricingForm(form);
    setErrors(clientErrors);
    setServerError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      await onSubmit(toPricingValues(form));
    } catch (error) {
      const info = toApiErrorInfo(error, 'Không lưu được bảng giá.');
      setErrors(info.fieldErrors);
      setServerError(info.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      wide
      title="Đổi giá – tạo phiên bản bảng giá mới"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={saving}>Hủy</SecondaryButton>
          <PrimaryButton type="submit" form="pricing-form" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu phiên bản mới'}</PrimaryButton>
        </>
      }
    >
      <form id="pricing-form" onSubmit={handleSubmit} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {serverError && <div className="sm:col-span-2"><Notice type="error" text={serverError} /></div>}
        <p className="sm:col-span-2 text-xs text-[var(--text-muted)]">
          Phiên bản cũ được giữ nguyên trong lịch sử. Phiên đỗ đã bắt đầu vẫn tính theo giá cũ. Tiền là số nguyên VND.
        </p>

        {NUMBER_FIELDS.map(({ key, label, hint, suffix }) => (
          <Field key={key} label={`${label} (${suffix})`} htmlFor={`pricing-${key}`} required error={errors[key]} hint={hint}>
            <TextInput
              id={`pricing-${key}`}
              inputMode={key === 'maxDynamicMultiplier' ? 'decimal' : 'numeric'}
              value={form.numbers[key]}
              invalid={!!errors[key]}
              onChange={(e) => setNumber(key, e.target.value)}
            />
          </Field>
        ))}

        <Field label="Qua đêm từ (giờ VN)" htmlFor="pricing-overnightStart" required error={errors.overnightStart}>
          <TextInput id="pricing-overnightStart" type="time" value={form.overnightStart} invalid={!!errors.overnightStart} onChange={(e) => setForm((f) => ({ ...f, overnightStart: e.target.value }))} />
        </Field>
        <Field label="Qua đêm đến (giờ VN)" htmlFor="pricing-overnightEnd" required error={errors.overnightEnd}>
          <TextInput id="pricing-overnightEnd" type="time" value={form.overnightEnd} invalid={!!errors.overnightEnd} onChange={(e) => setForm((f) => ({ ...f, overnightEnd: e.target.value }))} />
        </Field>

        <div className="sm:col-span-2 flex flex-col gap-2 pt-2 border-t border-[var(--border-main)]">
          <Checkbox id="pricing-apply-now" label="Áp dụng ngay" checked={form.applyNow} onChange={(v) => setForm((f) => ({ ...f, applyNow: v }))} />
          {!form.applyNow && (
            <Field label="Áp dụng từ (giờ Việt Nam, UTC+7)" htmlFor="pricing-effective" required error={errors.effectiveFrom}>
              <TextInput
                id="pricing-effective"
                type="datetime-local"
                value={form.effectiveFromVn}
                invalid={!!errors.effectiveFrom}
                onChange={(e) => setForm((f) => ({ ...f, effectiveFromVn: e.target.value }))}
              />
            </Field>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default PricingFormModal;
