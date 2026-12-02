import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  RotateCcw,
  Save,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Card, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import type { LotAmenity, ParkingLot, UpdateParkingLotRequest } from '@/domain/entities/parking-lot.entity';
import { useUserStore } from '@/stores/useUserStore';

// Thông tin bãi đỗ theo hợp đồng PUT /api/v1/manager/parking-lots/{id} (OR-LOT-01). PUT là cập nhật toàn bộ:
// luôn gửi đủ mọi trường, nếu không backend sẽ xóa các trường bị thiếu. Mã bãi không đổi được.

const AMENITIES: { value: LotAmenity; label: string; Icon: typeof Zap }[] = [
  { value: 'EvCharging', label: 'Sạc xe điện', Icon: Zap },
  { value: 'AccessibleSlots', label: 'Chỗ cho người khuyết tật', Icon: Accessibility },
  { value: 'Security24h', label: 'Bảo vệ 24/7', Icon: ShieldCheck },
  { value: 'Camera', label: 'Camera giám sát', Icon: Camera },
];

interface LotForm {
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

const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));

/** "06:00:00" hoặc "06:00" → "06:00". */
const hhmm = (value: string | null | undefined) => (value ? value.slice(0, 5) : '');

const toAmenities = (value: ParkingLot['amenities']): LotAmenity[] =>
  Array.isArray(value) ? AMENITIES.map((a) => a.value).filter((a) => (value as string[]).includes(a)) : [];

const toForm = (lot: ParkingLot): LotForm => ({
  name: lot.name ?? '',
  address: lot.address ?? '',
  description: lot.description ?? '',
  latitude: text(lot.latitude),
  longitude: text(lot.longitude),
  entranceLatitude: text(lot.entranceLatitude),
  entranceLongitude: text(lot.entranceLongitude),
  is24Hours: lot.is24Hours ?? true,
  openTime: hhmm(lot.openTime),
  closeTime: hhmm(lot.closeTime),
  contactPhone: lot.contactPhone ?? '',
  heightLimitMeters: text(lot.heightLimitMeters),
  isCovered: lot.isCovered ?? false,
  amenities: toAmenities(lot.amenities),
  searchRadiusMeters: text(lot.searchRadiusMeters ?? 1000),
});

/** Số thập phân (chấp nhận dấu phẩy); chuỗi rỗng → null; không phải số → NaN. */
const parseDecimal = (raw: string): number | null => {
  const value = raw.trim().replace(',', '.');
  if (!value) return null;
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Di động / bàn Việt Nam: 0xxxxxxxxx (10–11 số), chấp nhận khoảng trắng, dấu chấm, gạch nối, +84. */
const isVnPhone = (raw: string) => /^0\d{9,10}$/.test(raw.replace(/[\s.-]/g, '').replace(/^\+84/, '0'));

const blankToNull = (value: string) => (value.trim() ? value.trim() : null);

/** Kiểm tra giống backend; trả về body đủ trường hoặc lỗi theo từng ô (khóa camelCase như backend). */
const buildRequest = (form: LotForm): { body?: UpdateParkingLotRequest; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};

  if (!form.name.trim()) errors.name = 'Vui lòng nhập tên bãi đỗ.';
  else if (form.name.trim().length > 150) errors.name = 'Tên bãi đỗ tối đa 150 ký tự.';
  if (!form.address.trim()) errors.address = 'Vui lòng nhập địa chỉ.';
  else if (form.address.trim().length > 255) errors.address = 'Địa chỉ tối đa 255 ký tự.';
  if (form.description.trim().length > 1000) errors.description = 'Mô tả tối đa 1000 ký tự.';

  const latitude = parseDecimal(form.latitude);
  const longitude = parseDecimal(form.longitude);
  if (latitude === null || Number.isNaN(latitude) || latitude < -90 || latitude > 90) {
    errors.latitude = 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
  }
  if (longitude === null || Number.isNaN(longitude) || longitude < -180 || longitude > 180) {
    errors.longitude = 'Kinh độ phải nằm trong khoảng -180 đến 180.';
  }

  const entranceLatitude = parseDecimal(form.entranceLatitude);
  const entranceLongitude = parseDecimal(form.entranceLongitude);
  if ((entranceLatitude === null) !== (entranceLongitude === null)) {
    errors.entranceLatitude = 'Nhập đủ cả vĩ độ và kinh độ cổng vào, hoặc bỏ trống cả hai.';
  } else if (entranceLatitude !== null && entranceLongitude !== null) {
    if (Number.isNaN(entranceLatitude) || entranceLatitude < -90 || entranceLatitude > 90) {
      errors.entranceLatitude = 'Vĩ độ cổng vào phải từ -90 đến 90.';
    }
    if (Number.isNaN(entranceLongitude) || entranceLongitude < -180 || entranceLongitude > 180) {
      errors.entranceLongitude = 'Kinh độ cổng vào phải từ -180 đến 180.';
    }
  }

  if (!form.is24Hours) {
    if (!TIME_PATTERN.test(form.openTime)) errors.openTime = 'Giờ mở cửa phải có dạng HH:mm, ví dụ 06:00.';
    if (!TIME_PATTERN.test(form.closeTime)) errors.closeTime = 'Giờ đóng cửa phải có dạng HH:mm, ví dụ 22:00.';
    if (!errors.openTime && !errors.closeTime && form.openTime === form.closeTime) {
      errors.closeTime = 'Giờ mở và giờ đóng cửa không được trùng nhau.';
    }
  }

  if (form.contactPhone.trim() && !isVnPhone(form.contactPhone)) {
    errors.contactPhone = 'Số điện thoại không hợp lệ (di động hoặc máy bàn Việt Nam).';
  }

  const height = parseDecimal(form.heightLimitMeters);
  if (height !== null && (Number.isNaN(height) || height < 1.5 || height > 5)) {
    errors.heightLimitMeters = 'Giới hạn chiều cao phải từ 1,5 đến 5,0 m.';
  }

  const radius = parseDecimal(form.searchRadiusMeters);
  if (radius !== null && (Number.isNaN(radius) || !Number.isInteger(radius) || radius < 100 || radius > 10000)) {
    errors.searchRadiusMeters = 'Bán kính tìm kiếm phải là số nguyên từ 100 đến 10.000 m.';
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    body: {
      name: form.name.trim(),
      address: form.address.trim(),
      description: blankToNull(form.description),
      latitude: latitude as number,
      longitude: longitude as number,
      entranceLatitude,
      entranceLongitude,
      is24Hours: form.is24Hours,
      openTime: form.is24Hours ? null : form.openTime,
      closeTime: form.is24Hours ? null : form.closeTime,
      contactPhone: blankToNull(form.contactPhone),
      heightLimitMeters: height,
      isCovered: form.isCovered,
      amenities: form.amenities,
      searchRadiusMeters: radius ?? 1000,
      supportedVehicleTypes: ['Car'],
    },
  };
};

const inputClass =
  'w-full px-3 py-2 rounded-xl border bg-[var(--bg-surface)] text-xs font-medium focus:outline-none focus:border-[var(--primary)] disabled:opacity-70 transition-colors ' +
  // index.css ép màu chữ của mọi input (!important) cho thẻ nền sáng; ở đây theo màu chữ của giao diện
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)]';

const Field: React.FC<{
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ id, label, required, error, hint, className = '', children }) => (
  <div className={className}>
    <label htmlFor={id} className="text-xs font-semibold text-[var(--text-muted)] block mb-1.5">
      {label} {required && <span className="text-[var(--danger-text)]">*</span>}
    </label>
    {children}
    {error ? (
      <span className="text-[11px] font-medium text-[var(--danger-text)] mt-1 block" role="alert">
        {error}
      </span>
    ) : (
      hint && <span className="text-[11px] text-[var(--text-muted)] mt-1 block">{hint}</span>
    )}
  </div>
);

interface LotInfoPanelProps {
  lotId: string;
  /** Gọi sau khi lưu thành công (để trang cha cập nhật tên / địa chỉ hiển thị). */
  onSaved?: (lot: ParkingLot) => void;
}

/** Thẻ chỉnh sửa thông tin bãi đỗ xe được chia theo nhóm trường rõ ràng, đồng bộ giao diện trang quản lý. */
export const LotInfoPanel: React.FC<LotInfoPanelProps> = ({ lotId, onSaved }) => {
  // Chủ bãi (Manager) sửa thông tin bãi của mình; vai trò khác chỉ xem
  const canEdit = useUserStore((s) => s.role) === 'manager';
  const [lot, setLot] = useState<ParkingLot | null | undefined>(undefined);
  const [form, setForm] = useState<LotForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (canEdit ? ParkingLotService.getManagedLot(lotId) : ParkingLotService.getLotById(lotId)).then((result) => {
      if (!alive) return;
      setLot(result);
      setForm(result ? toForm(result) : null);
    });
    return () => {
      alive = false;
    };
  }, [lotId, canEdit]);

  const set = <K extends keyof LotForm>(key: K, value: LotForm[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const toggleAmenity = (value: LotAmenity) =>
    setForm((f) =>
      f
        ? {
            ...f,
            amenities: f.amenities.includes(value)
              ? f.amenities.filter((a) => a !== value)
              : [...f.amenities, value],
          }
        : f
    );

  const reset = () => {
    if (!lot) return;
    setForm(toForm(lot));
    setErrors({});
    setServerError(null);
    setNotice(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !canEdit) return;
    const { body, errors: clientErrors } = buildRequest(form);
    setErrors(clientErrors);
    setServerError(null);
    setNotice(null);
    if (!body) return;

    setSaving(true);
    try {
      const updated = await ParkingLotService.updateLot(lotId, body);
      if (updated) {
        setLot(updated);
        setForm(toForm(updated));
        onSaved?.(updated);
      }
      setNotice('Đã lưu thông tin bãi đỗ.');
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
        if (error.errors) {
          setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])));
        }
      } else {
        setServerError('Không lưu được thông tin bãi đỗ. Vui lòng thử lại.');
      }
    } finally {
      setSaving(false);
    }
  };

  const disabled = !canEdit || saving;
  const errorClass = (key: string) => (errors[key] ? 'border-[var(--status-occ)]' : 'border-[var(--border-main)]');

  return (
    <Card className="p-5 sm:p-6 text-xs">
      <div data-testid="lot-info-panel">
      <form onSubmit={handleSave} noValidate aria-label="Thông tin bãi đỗ">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0">
              <Building2 size={18} aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-bold text-sm sm:text-base text-[var(--text-main)]">Thông tin bãi đỗ</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {canEdit
                  ? 'Cập nhật thông tin hiển thị, giờ hoạt động, tiện ích và tọa độ định vị của bãi.'
                  : 'Chế độ xem: chỉ chủ bãi được sửa thông tin bãi.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notice && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-xs font-semibold text-[var(--status-avail-text)]">
                <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </span>
            )}
            {canEdit && form && (
              <>
                <SecondaryButton
                  onClick={reset}
                  disabled={saving}
                  className="text-xs py-2 px-3"
                  title="Khôi phục thông tin đang lưu trên hệ thống"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Đặt lại</span>
                </SecondaryButton>
                <PrimaryButton type="submit" disabled={saving} className="text-xs py-2 px-4">
                  <Save size={13} aria-hidden="true" />
                  <span>{saving ? 'Đang lưu...' : 'Lưu thông tin'}</span>
                </PrimaryButton>
              </>
            )}
          </div>
        </div>

        {lot === undefined && <p className="text-xs text-[var(--text-muted)]">Đang tải thông tin bãi đỗ...</p>}
        {lot === null && <p className="text-xs text-[var(--danger-text)]">Không tải được thông tin bãi đỗ.</p>}
        {serverError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)] font-semibold text-xs"
          >
            {serverError}
          </div>
        )}

        {form && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Core Info & Amenities */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              {/* Group 1: Thông tin cơ bản */}
              <section className="p-4 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Thông tin cơ bản
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field id="lot-name" label="Tên bãi đỗ" required error={errors.name} className="sm:col-span-2">
                    <input
                      id="lot-name"
                      value={form.name}
                      disabled={disabled}
                      onChange={(e) => set('name', e.target.value)}
                      className={`${inputClass} ${errorClass('name')}`}
                    />
                  </Field>
                  <Field id="lot-address" label="Địa chỉ" required error={errors.address} className="sm:col-span-2">
                    <input
                      id="lot-address"
                      value={form.address}
                      disabled={disabled}
                      onChange={(e) => set('address', e.target.value)}
                      className={`${inputClass} ${errorClass('address')}`}
                    />
                  </Field>
                  <Field id="lot-description" label="Mô tả" error={errors.description} className="sm:col-span-2">
                    <textarea
                      id="lot-description"
                      rows={2}
                      value={form.description}
                      disabled={disabled}
                      onChange={(e) => set('description', e.target.value)}
                      className={`${inputClass} ${errorClass('description')}`}
                    />
                  </Field>
                  <Field
                    id="lot-phone"
                    label="Điện thoại liên hệ"
                    error={errors.contactPhone}
                    hint="Ví dụ: 0901 234 567"
                    className="sm:col-span-2"
                  >
                    <input
                      id="lot-phone"
                      inputMode="tel"
                      value={form.contactPhone}
                      disabled={disabled}
                      onChange={(e) => set('contactPhone', e.target.value)}
                      className={`${inputClass} ${errorClass('contactPhone')}`}
                    />
                  </Field>
                </div>
              </section>

              {/* Group 2: Tiện ích & Cơ sở vật chất */}
              <section className="p-4 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Tiện ích &amp; Cơ sở vật chất
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">Loại xe hỗ trợ: chỉ ô tô</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors cursor-pointer select-none ${
                      form.isCovered
                        ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--text-main)] font-semibold'
                        : 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={form.isCovered}
                      disabled={disabled}
                      onChange={(e) => set('isCovered', e.target.checked)}
                      className="w-4 h-4 accent-[var(--primary)] shrink-0"
                    />
                    <Home size={14} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                    <span className="text-xs">Có mái che</span>
                  </label>

                  {AMENITIES.map((a) => {
                    const checked = form.amenities.includes(a.value);
                    const Icon = a.Icon;
                    return (
                      <label
                        key={a.value}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors cursor-pointer select-none ${
                          checked
                            ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--text-main)] font-semibold'
                            : 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleAmenity(a.value)}
                          className="w-4 h-4 accent-[var(--primary)] shrink-0"
                        />
                        <Icon size={14} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                        <span className="text-xs">{a.label}</span>
                      </label>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right Column: Hours, Specs & GPS */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Group 3: Giờ hoạt động & Thông số */}
              <section className="p-4 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] space-y-3.5">
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-[var(--primary)]" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Giờ hoạt động &amp; Thông số
                  </h3>
                </div>

                <div
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                    form.is24Hours
                      ? 'bg-[var(--primary-soft)] border-[var(--border-accent)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-main)]'
                  }`}
                >
                  <label className="inline-flex items-center gap-2 font-semibold text-xs text-[var(--text-main)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.is24Hours}
                      disabled={disabled}
                      onChange={(e) => set('is24Hours', e.target.checked)}
                      className="w-4 h-4 accent-[var(--primary)]"
                    />
                    Mở cửa 24/7
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {form.is24Hours ? 'Hoạt động liên tục' : 'Theo khung giờ'}
                  </span>
                </div>

                {!form.is24Hours && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="lot-open" label="Giờ mở cửa (giờ VN)" required error={errors.openTime}>
                      <input
                        id="lot-open"
                        placeholder="06:00"
                        value={form.openTime}
                        disabled={disabled}
                        onChange={(e) => set('openTime', e.target.value)}
                        className={`${inputClass} tabular-nums ${errorClass('openTime')}`}
                      />
                    </Field>
                    <Field id="lot-close" label="Giờ đóng cửa (giờ VN)" required error={errors.closeTime}>
                      <input
                        id="lot-close"
                        placeholder="22:00"
                        value={form.closeTime}
                        disabled={disabled}
                        onChange={(e) => set('closeTime', e.target.value)}
                        className={`${inputClass} tabular-nums ${errorClass('closeTime')}`}
                      />
                    </Field>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Field
                    id="lot-height"
                    label="Giới hạn chiều cao (m)"
                    error={errors.heightLimitMeters}
                    hint="Tùy chọn, 1,5 – 5,0 m."
                  >
                    <input
                      id="lot-height"
                      inputMode="decimal"
                      value={form.heightLimitMeters}
                      disabled={disabled}
                      onChange={(e) => set('heightLimitMeters', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('heightLimitMeters')}`}
                    />
                  </Field>
                  <Field
                    id="lot-radius"
                    label="Bán kính tìm kiếm (m)"
                    error={errors.searchRadiusMeters}
                    hint="100 – 10.000 m, mặc định 1.000."
                  >
                    <input
                      id="lot-radius"
                      inputMode="numeric"
                      value={form.searchRadiusMeters}
                      disabled={disabled}
                      onChange={(e) => set('searchRadiusMeters', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('searchRadiusMeters')}`}
                    />
                  </Field>
                </div>
              </section>

              {/* Group 4: Tọa độ định vị (GPS) */}
              <section className="p-4 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] space-y-3.5">
                <div className="flex items-center gap-1.5">
                  <MapPin size={14} className="text-[var(--primary)]" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Tọa độ định vị (GPS)
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field id="lot-latitude" label="Vĩ độ (latitude)" required error={errors.latitude}>
                    <input
                      id="lot-latitude"
                      inputMode="decimal"
                      value={form.latitude}
                      disabled={disabled}
                      onChange={(e) => set('latitude', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('latitude')}`}
                    />
                  </Field>
                  <Field id="lot-longitude" label="Kinh độ (longitude)" required error={errors.longitude}>
                    <input
                      id="lot-longitude"
                      inputMode="decimal"
                      value={form.longitude}
                      disabled={disabled}
                      onChange={(e) => set('longitude', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('longitude')}`}
                    />
                  </Field>
                  <Field
                    id="lot-entrance-lat"
                    label="Vĩ độ cổng vào"
                    error={errors.entranceLatitude}
                    hint="Tùy chọn, dùng để dẫn đường."
                  >
                    <input
                      id="lot-entrance-lat"
                      inputMode="decimal"
                      value={form.entranceLatitude}
                      disabled={disabled}
                      onChange={(e) => set('entranceLatitude', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('entranceLatitude')}`}
                    />
                  </Field>
                  <Field id="lot-entrance-lng" label="Kinh độ cổng vào" error={errors.entranceLongitude}>
                    <input
                      id="lot-entrance-lng"
                      inputMode="decimal"
                      value={form.entranceLongitude}
                      disabled={disabled}
                      onChange={(e) => set('entranceLongitude', e.target.value)}
                      className={`${inputClass} tabular-nums ${errorClass('entranceLongitude')}`}
                    />
                  </Field>
                </div>
              </section>
            </div>
          </div>
        )}
      </form>
      </div>
    </Card>
  );
};

export default LotInfoPanel;
