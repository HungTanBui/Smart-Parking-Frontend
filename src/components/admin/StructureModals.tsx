import React, { useState } from 'react';
import {
  SLOT_TYPE_LABELS,
  floorLabel,
  type BulkSlotsValues,
  type FloorFormValues,
  type LotFloor,
  type LotSlot,
  type LotZone,
  type SlotFormValues,
  type SlotTypeName,
  type ZoneFormValues,
} from '@/domain/entities/parking-lot-management.entity';
import { Checkbox, Field, Modal, Notice, PrimaryButton, SecondaryButton, SelectInput, TextInput } from './AdminUi';
import { parseNumberInput, toApiErrorInfo } from './adminHelpers';

const CODE_PART = /^[A-Z0-9]{1,5}$/;
const SLOT_TYPES = Object.keys(SLOT_TYPE_LABELS) as SlotTypeName[];

/** Khung chung: lưu → bắt lỗi API (thông báo + lỗi theo trường). */
function useSubmit() {
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const run = async (clientErrors: Record<string, string>, action: () => Promise<void>, fallback: string) => {
    setFieldErrors(clientErrors);
    setServerError(null);
    if (Object.keys(clientErrors).length > 0) return;
    setSaving(true);
    try {
      await action();
    } catch (error) {
      const info = toApiErrorInfo(error, fallback);
      setFieldErrors(info.fieldErrors);
      setServerError(info.message);
    } finally {
      setSaving(false);
    }
  };

  return { saving, serverError, fieldErrors, run };
}

const Footer: React.FC<{ onClose: () => void; saving: boolean; formId: string; label: string }> = ({ onClose, saving, formId, label }) => (
  <>
    <SecondaryButton onClick={onClose} disabled={saving}>Hủy</SecondaryButton>
    <PrimaryButton type="submit" form={formId} disabled={saving}>{saving ? 'Đang lưu...' : label}</PrimaryButton>
  </>
);

// ── Tầng ────────────────────────────────────────────────────────────────

export const FloorFormModal: React.FC<{
  floor: LotFloor | null;
  onClose: () => void;
  onSubmit: (values: FloorFormValues) => Promise<void>;
}> = ({ floor, onClose, onSubmit }) => {
  const isCreate = floor === null;
  const [floorNumber, setFloorNumber] = useState(floor ? String(floor.floorNumber) : '');
  const [name, setName] = useState(floor?.name ?? '');
  const [shortName, setShortName] = useState(floor?.shortName ?? '');
  const [slotPrefix, setSlotPrefix] = useState(floor?.slotPrefix ?? '');
  const [elevation, setElevation] = useState(floor ? String(floor.elevation) : '');
  const [isRooftop, setIsRooftop] = useState(floor?.isRooftop ?? false);
  const { saving, serverError, fieldErrors, run } = useSubmit();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const number = parseNumberInput(floorNumber);
    if (number === null || !Number.isInteger(number) || number < -10 || number > 200) {
      errors.floorNumber = 'Số tầng phải là số nguyên từ -10 đến 200 (0 là tầng trệt, số âm là tầng hầm).';
    }
    if (!name.trim()) errors.name = 'Vui lòng nhập tên tầng.';
    else if (name.trim().length > 100) errors.name = 'Tên tầng tối đa 100 ký tự.';
    if (shortName.trim().length > 20) errors.shortName = 'Tên ngắn tối đa 20 ký tự.';
    if (isCreate && slotPrefix.trim() && !CODE_PART.test(slotPrefix.trim().toUpperCase())) {
      errors.slotPrefix = 'Tiền tố chỉ gồm chữ in hoa không dấu và số, 1–5 ký tự (ví dụ: G, 1, B1).';
    }
    const elev = parseNumberInput(elevation);
    if (elev !== null && (Number.isNaN(elev) || elev < -100 || elev > 1000)) errors.elevation = 'Cao độ phải từ -100 đến 1000 mét.';

    run(errors, () => onSubmit({ floorNumber: number, name, shortName, slotPrefix: isCreate ? slotPrefix : null, elevation: elev, isRooftop }), 'Không lưu được tầng.');
  };

  return (
    <Modal title={isCreate ? 'Thêm tầng' : `Sửa ${floor.name}`} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} formId="floor-form" label={isCreate ? 'Thêm tầng' : 'Lưu'} />}>
      <form id="floor-form" onSubmit={submit} noValidate className="grid grid-cols-2 gap-4">
        {serverError && <div className="col-span-2"><Notice type="error" text={serverError} /></div>}
        <Field label="Số tầng" htmlFor="floor-number" required error={fieldErrors.floorNumber} hint="0 = tầng trệt, âm = hầm">
          <TextInput id="floor-number" inputMode="numeric" value={floorNumber} invalid={!!fieldErrors.floorNumber} onChange={(e) => setFloorNumber(e.target.value)} />
        </Field>
        <Field label="Tên ngắn" htmlFor="floor-short" error={fieldErrors.shortName} hint="Để trống: G, F1, B1...">
          <TextInput id="floor-short" value={shortName} onChange={(e) => setShortName(e.target.value)} />
        </Field>
        <Field label="Tên tầng" htmlFor="floor-name" required error={fieldErrors.name} className="col-span-2">
          <TextInput id="floor-name" value={name} invalid={!!fieldErrors.name} placeholder="vd: Tầng hầm 1" onChange={(e) => setName(e.target.value)} />
        </Field>
        {isCreate ? (
          <Field label="Tiền tố mã ô" htmlFor="floor-prefix" error={fieldErrors.slotPrefix} hint="Để trống: G, 1, B1... Không đổi được sau khi tạo.">
            <TextInput id="floor-prefix" value={slotPrefix} invalid={!!fieldErrors.slotPrefix} onChange={(e) => setSlotPrefix(e.target.value.toUpperCase())} />
          </Field>
        ) : (
          <Field label="Tiền tố mã ô" htmlFor="floor-prefix" hint="Không đổi được (nằm trong mã ô).">
            <TextInput id="floor-prefix" value={slotPrefix} disabled />
          </Field>
        )}
        <Field label="Cao độ (m)" htmlFor="floor-elevation" error={fieldErrors.elevation} hint="Để trống: số tầng × chiều cao tầng">
          <TextInput id="floor-elevation" inputMode="decimal" value={elevation} onChange={(e) => setElevation(e.target.value)} />
        </Field>
        <div className="col-span-2">
          <Checkbox id="floor-rooftop" label="Sân thượng (ngoài trời)" checked={isRooftop} onChange={setIsRooftop} />
        </div>
      </form>
    </Modal>
  );
};

// ── Khu ─────────────────────────────────────────────────────────────────

export const ZoneFormModal: React.FC<{
  zone: LotZone | null;
  floor: LotFloor;
  onClose: () => void;
  onSubmit: (values: ZoneFormValues) => Promise<void>;
}> = ({ zone, floor, onClose, onSubmit }) => {
  const isCreate = zone === null;
  const [zoneCode, setZoneCode] = useState(zone?.zoneCode ?? '');
  const [zoneName, setZoneName] = useState(zone?.zoneName ?? '');
  const [description, setDescription] = useState(zone?.description ?? '');
  const [isPenaltyZone, setIsPenaltyZone] = useState(Boolean(zone?.isPenaltyZone));
  const { saving, serverError, fieldErrors, run } = useSubmit();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (isCreate && !CODE_PART.test(zoneCode.trim().toUpperCase())) {
      errors.zoneCode = 'Mã khu chỉ gồm chữ in hoa không dấu và số, 1–5 ký tự (ví dụ: A, B2).';
    }
    if (!zoneName.trim()) errors.zoneName = 'Vui lòng nhập tên khu.';
    else if (zoneName.trim().length > 100) errors.zoneName = 'Tên khu tối đa 100 ký tự.';
    if (description.trim().length > 255) errors.description = 'Mô tả tối đa 255 ký tự.';

    run(errors, () => onSubmit({ zoneCode, zoneName, description, isPenaltyZone }), 'Không lưu được khu.');
  };

  return (
    <Modal
      title={isCreate ? `Thêm khu vào ${floorLabel(floor.floorNumber).toLowerCase()}` : `Sửa khu ${zone.zoneCode}`}
      onClose={onClose}
      footer={<Footer onClose={onClose} saving={saving} formId="zone-form" label={isCreate ? 'Thêm khu' : 'Lưu'} />}
    >
      <form id="zone-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {serverError && <Notice type="error" text={serverError} />}
        <Field
          label="Mã khu"
          htmlFor="zone-code"
          required={isCreate}
          error={fieldErrors.zoneCode}
          hint={isCreate ? 'Duy nhất trong cả bãi; nằm trong mã ô (vd G-A01), không đổi được sau khi tạo.' : 'Không đổi được.'}
        >
          <TextInput id="zone-code" value={zoneCode} disabled={!isCreate} invalid={!!fieldErrors.zoneCode} onChange={(e) => setZoneCode(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Tên khu" htmlFor="zone-name" required error={fieldErrors.zoneName}>
          <TextInput id="zone-name" value={zoneName} invalid={!!fieldErrors.zoneName} onChange={(e) => setZoneName(e.target.value)} />
        </Field>
        <Field label="Mô tả" htmlFor="zone-description" error={fieldErrors.description}>
          <TextInput id="zone-description" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={isPenaltyZone}
            onChange={(e) => setIsPenaltyZone(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[var(--border-main)] accent-[var(--primary)]"
          />
          <span className="text-sm leading-snug">
            <span className="font-semibold text-[var(--text-main)]">Khu vực phạt (Penalty Zone)</span>
            <span className="block text-xs text-[var(--text-muted)]">
              Chỉ dùng chứa xe đậu sai vị trí sau khi nhân viên di dời; không cấp phát cho khách thường hoặc đặt trước.
            </span>
          </span>
        </label>
      </form>
    </Modal>
  );
};

// ── Ô đỗ ────────────────────────────────────────────────────────────────

export const BulkSlotsModal: React.FC<{
  floor: LotFloor;
  zone: LotZone;
  onClose: () => void;
  onSubmit: (values: BulkSlotsValues) => Promise<void>;
}> = ({ floor, zone, onClose, onSubmit }) => {
  const [count, setCount] = useState('10');
  const [startNumber, setStartNumber] = useState('');
  const [slotType, setSlotType] = useState<SlotTypeName>('Standard');
  const { saving, serverError, fieldErrors, run } = useSubmit();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const n = parseNumberInput(count);
    const start = parseNumberInput(startNumber);
    if (n === null || !Number.isInteger(n) || n < 1 || n > 200) errors.count = 'Số ô mỗi lần phải từ 1 đến 200.';
    if (start !== null && (!Number.isInteger(start) || start < 1 || start > 999)) errors.startNumber = 'Số bắt đầu phải từ 1 đến 999.';
    if (!errors.count && !errors.startNumber && start !== null && n !== null && start + n - 1 > 999) {
      errors.startNumber = 'Số thứ tự ô vượt quá 999. Hãy giảm số lượng hoặc số bắt đầu.';
    }

    run(errors, () => onSubmit({ count: n ?? 0, startNumber: start, slotType }), 'Không tạo được ô đỗ.');
  };

  const example = `${floor.slotPrefix}-${zone.zoneCode}${String(parseNumberInput(startNumber) || 1).padStart(2, '0')}`;

  return (
    <Modal title={`Tạo ô hàng loạt – khu ${zone.zoneCode}`} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} formId="bulk-form" label="Tạo ô" />}>
      <form id="bulk-form" onSubmit={submit} noValidate className="grid grid-cols-2 gap-4">
        {serverError && <div className="col-span-2"><Notice type="error" text={serverError} /></div>}
        <Field label="Số lượng ô" htmlFor="bulk-count" required error={fieldErrors.count} hint="1 – 200 ô mỗi lần">
          <TextInput id="bulk-count" inputMode="numeric" value={count} invalid={!!fieldErrors.count} onChange={(e) => setCount(e.target.value)} />
        </Field>
        <Field label="Số bắt đầu" htmlFor="bulk-start" error={fieldErrors.startNumber} hint="Để trống: tiếp sau số lớn nhất đã dùng">
          <TextInput id="bulk-start" inputMode="numeric" value={startNumber} invalid={!!fieldErrors.startNumber} onChange={(e) => setStartNumber(e.target.value)} />
        </Field>
        <Field label="Loại ô" htmlFor="bulk-type" error={fieldErrors.slotType} className="col-span-2">
          <SelectInput id="bulk-type" value={slotType} onChange={(e) => setSlotType(e.target.value as SlotTypeName)}>
            {SLOT_TYPES.map((t) => <option key={t} value={t}>{SLOT_TYPE_LABELS[t]}</option>)}
          </SelectInput>
        </Field>
        <p className="col-span-2 text-xs text-[var(--text-muted)]">
          Mã ô tự sinh theo dạng <span className="font-semibold">{'{tiền tố tầng}-{mã khu}{số}'}</span>, ví dụ <span className="font-semibold">{example}</span>.
          Ô mới ở trạng thái Còn trống; vị trí 3D sẽ đặt ở công cụ thiết kế sơ đồ.
        </p>
      </form>
    </Modal>
  );
};

export const SlotFormModal: React.FC<{
  slot: LotSlot;
  onClose: () => void;
  onSubmit: (values: SlotFormValues) => Promise<void>;
}> = ({ slot, onClose, onSubmit }) => {
  const [slotType, setSlotType] = useState<SlotTypeName>(slot.slotType === 'EV' ? 'EV' : 'Standard');
  const [isNearElevator, setIsNearElevator] = useState(slot.isNearElevator);
  const { saving, serverError, fieldErrors, run } = useSubmit();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run({}, () => onSubmit({ slotType, isNearElevator }), 'Không lưu được ô đỗ.');
  };

  return (
    <Modal title={`Sửa ô ${slot.slotCode}`} onClose={onClose} footer={<Footer onClose={onClose} saving={saving} formId="slot-form" label="Lưu" />}>
      <form id="slot-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {serverError && <Notice type="error" text={serverError} />}
        <Field label="Loại ô" htmlFor="slot-type" error={fieldErrors.slotType}>
          <SelectInput id="slot-type" value={slotType} onChange={(e) => setSlotType(e.target.value as SlotTypeName)}>
            {SLOT_TYPES.map((t) => <option key={t} value={t}>{SLOT_TYPE_LABELS[t]}</option>)}
          </SelectInput>
        </Field>
        <Checkbox id="slot-elevator" label="Gần thang máy" checked={isNearElevator} onChange={setIsNearElevator} />
        <p className="text-xs text-[var(--text-muted)]">Tọa độ 3D giữ nguyên. Trạng thái ô do hệ thống/cảm biến cập nhật.</p>
      </form>
    </Modal>
  );
};
