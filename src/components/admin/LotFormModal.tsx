import React, { useState } from 'react';
import {
  AMENITY_LABELS,
  type LotAmenity,
  type LotFormValues,
  type ManagedParkingLot,
} from '@/domain/entities/parking-lot-management.entity';
import { Checkbox, Field, Modal, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from './AdminUi';
import { toApiErrorInfo } from './adminHelpers';
import { ALL_AMENITIES, toLotFormState, toLotFormValues, validateLotForm, type LotFormState } from './lotForm';

interface LotFormModalProps {
  /** null = tạo mới */
  lot: ManagedParkingLot | null;
  onClose: () => void;
  onSubmit: (values: LotFormValues) => Promise<void>;
}

export const LotFormModal: React.FC<LotFormModalProps> = ({ lot, onClose, onSubmit }) => {
  const isCreate = lot === null;
  const [form, setForm] = useState<LotFormState>(() => toLotFormState(lot));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof LotFormState>(key: K, value: LotFormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const toggleAmenity = (amenity: LotAmenity, checked: boolean) =>
    set('amenities', checked ? [...form.amenities, amenity] : form.amenities.filter((a) => a !== amenity));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const clientErrors = validateLotForm(form, isCreate);
    setErrors(clientErrors);
    setServerError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      await onSubmit(toLotFormValues(form));
    } catch (error) {
      const info = toApiErrorInfo(error, 'Không lưu được bãi đỗ. Vui lòng thử lại.');
      setErrors(info.fieldErrors);
      setServerError(info.message);
    } finally {
      setSaving(false);
    }
  };

  const err = (key: string) => errors[key];

  return (
    <Modal
      wide
      title={isCreate ? 'Thêm bãi đỗ' : `Sửa bãi đỗ: ${lot.name}`}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={saving}>Hủy</SecondaryButton>
          <PrimaryButton type="submit" form="lot-form" disabled={saving}>
            {saving ? 'Đang lưu...' : isCreate ? 'Tạo bãi đỗ' : 'Lưu thay đổi'}
          </PrimaryButton>
        </>
      }
    >
      <form id="lot-form" onSubmit={handleSubmit} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {serverError && <div className="md:col-span-2"><Notice type="error" text={serverError} /></div>}

        <Field label="Tên bãi đỗ" htmlFor="lot-name" required error={err('name')} className="md:col-span-2">
          <TextInput id="lot-name" value={form.name} invalid={!!err('name')} onChange={(e) => set('name', e.target.value)} maxLength={150} />
        </Field>

        {isCreate ? (
          <Field label="Mã bãi" htmlFor="lot-code" error={err('code')} hint="Để trống để hệ thống tự tạo từ tên (không dấu, gạch nối).">
            <TextInput id="lot-code" value={form.code} invalid={!!err('code')} placeholder="vd: bai-xe-ben-thanh" onChange={(e) => set('code', e.target.value)} />
          </Field>
        ) : (
          <Field label="Mã bãi" htmlFor="lot-code" hint="Mã bãi không thể thay đổi.">
            <TextInput id="lot-code" value={form.code} disabled />
          </Field>
        )}

        <Field label="Điện thoại liên hệ" htmlFor="lot-phone" error={err('contactPhone')}>
          <TextInput id="lot-phone" value={form.contactPhone} invalid={!!err('contactPhone')} placeholder="vd: 0901 234 567" onChange={(e) => set('contactPhone', e.target.value)} />
        </Field>

        <Field label="Địa chỉ" htmlFor="lot-address" required error={err('address')} className="md:col-span-2">
          <TextInput id="lot-address" value={form.address} invalid={!!err('address')} onChange={(e) => set('address', e.target.value)} maxLength={255} />
        </Field>

        <Field label="Mô tả" htmlFor="lot-description" error={err('description')} className="md:col-span-2">
          <TextArea id="lot-description" rows={2} value={form.description} invalid={!!err('description')} onChange={(e) => set('description', e.target.value)} />
        </Field>

        <Field label="Vĩ độ (latitude)" htmlFor="lot-lat" required error={err('latitude')}>
          <TextInput id="lot-lat" inputMode="decimal" value={form.latitude} invalid={!!err('latitude')} placeholder="vd: 10.774364" onChange={(e) => set('latitude', e.target.value)} />
        </Field>
        <Field label="Kinh độ (longitude)" htmlFor="lot-lng" required error={err('longitude')}>
          <TextInput id="lot-lng" inputMode="decimal" value={form.longitude} invalid={!!err('longitude')} placeholder="vd: 106.703950" onChange={(e) => set('longitude', e.target.value)} />
        </Field>

        <Field label="Vĩ độ cổng vào" htmlFor="lot-elat" error={err('entranceLatitude')} hint="Tùy chọn, dùng để dẫn đường.">
          <TextInput id="lot-elat" inputMode="decimal" value={form.entranceLatitude} invalid={!!err('entranceLatitude')} onChange={(e) => set('entranceLatitude', e.target.value)} />
        </Field>
        <Field label="Kinh độ cổng vào" htmlFor="lot-elng" error={err('entranceLongitude')}>
          <TextInput id="lot-elng" inputMode="decimal" value={form.entranceLongitude} invalid={!!err('entranceLongitude')} onChange={(e) => set('entranceLongitude', e.target.value)} />
        </Field>

        <div className="md:col-span-2 flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)]">Giờ hoạt động (giờ Việt Nam)</span>
          <Checkbox id="lot-24h" label="Mở cửa 24/7" checked={form.is24Hours} onChange={(v) => set('is24Hours', v)} />
          {!form.is24Hours && (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Giờ mở cửa" htmlFor="lot-open" required error={err('openTime')}>
                <TextInput id="lot-open" type="time" value={form.openTime} invalid={!!err('openTime')} onChange={(e) => set('openTime', e.target.value)} />
              </Field>
              <Field label="Giờ đóng cửa" htmlFor="lot-close" required error={err('closeTime')} hint="Nhỏ hơn giờ mở cửa = mở qua đêm.">
                <TextInput id="lot-close" type="time" value={form.closeTime} invalid={!!err('closeTime')} onChange={(e) => set('closeTime', e.target.value)} />
              </Field>
            </div>
          )}
        </div>

        <Field label="Giới hạn chiều cao (m)" htmlFor="lot-height" error={err('heightLimitMeters')} hint="Tùy chọn, 1,5 – 5,0 m.">
          <TextInput id="lot-height" inputMode="decimal" value={form.heightLimitMeters} invalid={!!err('heightLimitMeters')} onChange={(e) => set('heightLimitMeters', e.target.value)} />
        </Field>
        <Field label="Bán kính tìm kiếm (m)" htmlFor="lot-radius" error={err('searchRadiusMeters')} hint="100 – 10.000 m, mặc định 1.000.">
          <TextInput id="lot-radius" inputMode="numeric" value={form.searchRadiusMeters} invalid={!!err('searchRadiusMeters')} onChange={(e) => set('searchRadiusMeters', e.target.value)} />
        </Field>

        <div className="md:col-span-2 flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)]">Tiện ích</span>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Checkbox id="lot-covered" label="Có mái che" checked={form.isCovered} onChange={(v) => set('isCovered', v)} />
            {ALL_AMENITIES.map((amenity) => (
              <Checkbox
                key={amenity}
                id={`lot-amenity-${amenity}`}
                label={AMENITY_LABELS[amenity]}
                checked={form.amenities.includes(amenity)}
                onChange={(checked) => toggleAmenity(amenity, checked)}
              />
            ))}
          </div>
          {err('amenities') && <span className="text-xs text-red-500" role="alert">{err('amenities')}</span>}
          <span className="text-[11px] text-[var(--text-muted)]">Loại xe hỗ trợ: chỉ ô tô (theo quy định hiện tại).</span>
        </div>
      </form>
    </Modal>
  );
};

export default LotFormModal;
