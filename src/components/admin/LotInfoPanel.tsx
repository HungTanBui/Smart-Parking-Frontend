import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, RotateCcw, Save } from 'lucide-react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import type { LotAmenity, ParkingLot, UpdateParkingLotRequest } from '@/domain/entities/parking-lot.entity';
import { useUserStore } from '@/stores/useUserStore';

// Thông tin bãi đỗ theo hợp đồng PUT /api/v1/manager/parking-lots/{id} (OR-LOT-01). PUT là cập nhật toàn bộ:
// luôn gửi đủ mọi trường, nếu không backend sẽ xóa các trường bị thiếu. Mã bãi không đổi được.

const AMENITIES: { value: LotAmenity; label: string }[] = [
  { value: 'EvCharging', label: 'Sạc xe điện' },
  { value: 'AccessibleSlots', label: 'Chỗ cho người khuyết tật' },
  { value: 'Security24h', label: 'Bảo vệ 24/7' },
  { value: 'Camera', label: 'Camera giám sát' },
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
  if (latitude === null || Number.isNaN(latitude) || latitude < -90 || latitude > 90) errors.latitude = 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
  if (longitude === null || Number.isNaN(longitude) || longitude < -180 || longitude > 180) errors.longitude = 'Kinh độ phải nằm trong khoảng -180 đến 180.';

  const entranceLatitude = parseDecimal(form.entranceLatitude);
  const entranceLongitude = parseDecimal(form.entranceLongitude);
  if ((entranceLatitude === null) !== (entranceLongitude === null)) {
    errors.entranceLatitude = 'Nhập đủ cả vĩ độ và kinh độ cổng vào, hoặc bỏ trống cả hai.';
  } else if (entranceLatitude !== null && entranceLongitude !== null) {
    if (Number.isNaN(entranceLatitude) || entranceLatitude < -90 || entranceLatitude > 90) errors.entranceLatitude = 'Vĩ độ cổng vào phải từ -90 đến 90.';
    if (Number.isNaN(entranceLongitude) || entranceLongitude < -180 || entranceLongitude > 180) errors.entranceLongitude = 'Kinh độ cổng vào phải từ -180 đến 180.';
  }

  if (!form.is24Hours) {
    if (!TIME_PATTERN.test(form.openTime)) errors.openTime = 'Giờ mở cửa phải có dạng HH:mm, ví dụ 06:00.';
    if (!TIME_PATTERN.test(form.closeTime)) errors.closeTime = 'Giờ đóng cửa phải có dạng HH:mm, ví dụ 22:00.';
    if (!errors.openTime && !errors.closeTime && form.openTime === form.closeTime) errors.closeTime = 'Giờ mở và giờ đóng cửa không được trùng nhau.';
  }

  if (form.contactPhone.trim() && !isVnPhone(form.contactPhone)) errors.contactPhone = 'Số điện thoại không hợp lệ (di động hoặc máy bàn Việt Nam).';

  const height = parseDecimal(form.heightLimitMeters);
  if (height !== null && (Number.isNaN(height) || height < 1.5 || height > 5)) errors.heightLimitMeters = 'Giới hạn chiều cao phải từ 1,5 đến 5,0 m.';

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
  'w-full px-3 py-1.5 rounded-xl border bg-[var(--bg-surface-2)] text-xs font-medium focus:outline-none focus:border-[var(--primary)] disabled:opacity-70 ' +
  // index.css ép màu chữ của mọi input (!important) cho thẻ nền sáng; ở đây theo màu chữ của giao diện
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]';

const Field: React.FC<{ id: string; label: string; required?: boolean; error?: string; hint?: string; className?: string; children: React.ReactNode }> = ({
  id, label, required, error, hint, className = '', children,
}) => (
  <div className={className}>
    <label htmlFor={id} className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    {children}
    {error ? (
      <span className="text-[11px] text-red-500" role="alert">{error}</span>
    ) : (
      hint && <span className="text-[10px] text-[var(--text-muted)]">{hint}</span>
    )}
  </div>
);

interface LotInfoPanelProps {
  lotId: string;
  /** Gọi sau khi lưu thành công (để trang cha cập nhật tên / địa chỉ hiển thị). */
  onSaved?: (lot: ParkingLot) => void;
}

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

  const set = <K extends keyof LotForm>(key: K, value: LotForm[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  const toggleAmenity = (value: LotAmenity) =>
    setForm((f) =>
      f ? { ...f, amenities: f.amenities.includes(value) ? f.amenities.filter((a) => a !== value) : [...f.amenities, value] } : f,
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
        if (error.errors) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])));
      } else {
        setServerError('Không lưu được thông tin bãi đỗ. Vui lòng thử lại.');
      }
    } finally {
      setSaving(false);
    }
  };

  const disabled = !canEdit || saving;
  const errorClass = (key: string) => (errors[key] ? 'border-red-500' : 'border-[var(--border-main)]');

  return (
    <div className="mt-4 p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/60 shadow-xs text-xs" data-testid="lot-info-panel">
      <form onSubmit={handleSave} noValidate aria-label="Thông tin bãi đỗ">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3.5 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20">
              <Building2 size={18} />
            </div>
            <div>
              <h4 className="font-bold text-xs sm:text-sm text-[var(--text-main)] flex items-center gap-2">
                Thông tin bãi đỗ
                {lot && (
                  <span
                    className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)]"
                    title="Mã bãi không đổi được sau khi tạo"
                  >
                    {lot.code}
                  </span>
                )}
              </h4>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {canEdit ? 'Lưu là cập nhật toàn bộ thông tin bãi. Mã bãi không đổi được.' : 'Chế độ xem: chỉ chủ bãi được sửa thông tin bãi.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {notice && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>{notice}</span>
              </span>
            )}
            {canEdit && form && (
              <>
                <button
                  type="button"
                  onClick={reset}
                  disabled={saving}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer disabled:opacity-50"
                  title="Khôi phục thông tin đang lưu trên hệ thống"
                >
                  <RotateCcw size={13} /> Đặt lại
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold shadow-xs hover:brightness-110 cursor-pointer disabled:opacity-50"
                >
                  <Save size={13} /> {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                </button>
              </>
            )}
          </div>
        </div>

        {lot === undefined && <p className="text-[var(--text-muted)]">Đang tải thông tin bãi đỗ...</p>}
        {lot === null && <p className="text-red-500">Không tải được thông tin bãi đỗ.</p>}
        {serverError && (
          <div role="alert" className="mb-3 p-2.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-500 font-semibold">
            {serverError}
          </div>
        )}

        {form && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field id="lot-name" label="Tên bãi đỗ" required error={errors.name} className="md:col-span-2">
              <input id="lot-name" value={form.name} disabled={disabled} onChange={(e) => set('name', e.target.value)} className={`${inputClass} ${errorClass('name')}`} />
            </Field>
            <Field id="lot-address" label="Địa chỉ" required error={errors.address} className="md:col-span-2">
              <input id="lot-address" value={form.address} disabled={disabled} onChange={(e) => set('address', e.target.value)} className={`${inputClass} ${errorClass('address')}`} />
            </Field>
            <Field id="lot-description" label="Mô tả" error={errors.description} className="md:col-span-2">
              <textarea id="lot-description" rows={2} value={form.description} disabled={disabled} onChange={(e) => set('description', e.target.value)} className={`${inputClass} ${errorClass('description')}`} />
            </Field>
            <Field id="lot-latitude" label="Vĩ độ (latitude)" required error={errors.latitude}>
              <input id="lot-latitude" inputMode="decimal" value={form.latitude} disabled={disabled} onChange={(e) => set('latitude', e.target.value)} className={`${inputClass} font-mono ${errorClass('latitude')}`} />
            </Field>
            <Field id="lot-longitude" label="Kinh độ (longitude)" required error={errors.longitude}>
              <input id="lot-longitude" inputMode="decimal" value={form.longitude} disabled={disabled} onChange={(e) => set('longitude', e.target.value)} className={`${inputClass} font-mono ${errorClass('longitude')}`} />
            </Field>
            <Field id="lot-entrance-lat" label="Vĩ độ cổng vào" error={errors.entranceLatitude} hint="Tùy chọn, dùng để dẫn đường.">
              <input id="lot-entrance-lat" inputMode="decimal" value={form.entranceLatitude} disabled={disabled} onChange={(e) => set('entranceLatitude', e.target.value)} className={`${inputClass} font-mono ${errorClass('entranceLatitude')}`} />
            </Field>
            <Field id="lot-entrance-lng" label="Kinh độ cổng vào" error={errors.entranceLongitude}>
              <input id="lot-entrance-lng" inputMode="decimal" value={form.entranceLongitude} disabled={disabled} onChange={(e) => set('entranceLongitude', e.target.value)} className={`${inputClass} font-mono ${errorClass('entranceLongitude')}`} />
            </Field>

            <div className="md:col-span-2 flex flex-wrap items-end gap-3">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-main)] cursor-pointer select-none mb-1.5">
                <input type="checkbox" checked={form.is24Hours} disabled={disabled} onChange={(e) => set('is24Hours', e.target.checked)} className="w-4 h-4 accent-[var(--primary)]" />
                Mở cửa 24/7
              </label>
              {!form.is24Hours && (
                <>
                  <Field id="lot-open" label="Giờ mở cửa (giờ VN)" required error={errors.openTime}>
                    <input id="lot-open" placeholder="06:00" value={form.openTime} disabled={disabled} onChange={(e) => set('openTime', e.target.value)} className={`${inputClass} font-mono w-28 ${errorClass('openTime')}`} />
                  </Field>
                  <Field id="lot-close" label="Giờ đóng cửa (giờ VN)" required error={errors.closeTime}>
                    <input id="lot-close" placeholder="22:00" value={form.closeTime} disabled={disabled} onChange={(e) => set('closeTime', e.target.value)} className={`${inputClass} font-mono w-28 ${errorClass('closeTime')}`} />
                  </Field>
                </>
              )}
            </div>

            <Field id="lot-phone" label="Điện thoại liên hệ" error={errors.contactPhone} hint="Ví dụ: 0901 234 567">
              <input id="lot-phone" inputMode="tel" value={form.contactPhone} disabled={disabled} onChange={(e) => set('contactPhone', e.target.value)} className={`${inputClass} ${errorClass('contactPhone')}`} />
            </Field>
            <Field id="lot-height" label="Giới hạn chiều cao (m)" error={errors.heightLimitMeters} hint="Tùy chọn, 1,5 – 5,0 m.">
              <input id="lot-height" inputMode="decimal" value={form.heightLimitMeters} disabled={disabled} onChange={(e) => set('heightLimitMeters', e.target.value)} className={`${inputClass} font-mono ${errorClass('heightLimitMeters')}`} />
            </Field>
            <Field id="lot-radius" label="Bán kính tìm kiếm (m)" error={errors.searchRadiusMeters} hint="100 – 10.000 m, mặc định 1.000.">
              <input id="lot-radius" inputMode="numeric" value={form.searchRadiusMeters} disabled={disabled} onChange={(e) => set('searchRadiusMeters', e.target.value)} className={`${inputClass} font-mono ${errorClass('searchRadiusMeters')}`} />
            </Field>

            <div className="md:col-span-2">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">Tiện ích</div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                <label className="inline-flex items-center gap-2 text-[var(--text-main)] cursor-pointer select-none">
                  <input type="checkbox" checked={form.isCovered} disabled={disabled} onChange={(e) => set('isCovered', e.target.checked)} className="w-4 h-4 accent-[var(--primary)]" />
                  Có mái che
                </label>
                {AMENITIES.map((a) => (
                  <label key={a.value} className="inline-flex items-center gap-2 text-[var(--text-main)] cursor-pointer select-none">
                    <input type="checkbox" checked={form.amenities.includes(a.value)} disabled={disabled} onChange={() => toggleAmenity(a.value)} className="w-4 h-4 accent-[var(--primary)]" />
                    {a.label}
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-muted)] mt-1.5">Loại xe hỗ trợ: chỉ ô tô (theo quy định hiện tại).</p>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};

export default LotInfoPanel;
