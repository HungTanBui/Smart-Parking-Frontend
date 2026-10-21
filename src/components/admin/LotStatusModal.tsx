import React, { useState } from 'react';
import {
  LOT_STATUS_LABELS,
  type LotStatus,
  type ManagedParkingLot,
} from '@/domain/entities/parking-lot-management.entity';
import { Field, Modal, Notice, PrimaryButton, SecondaryButton, SelectInput, TextArea } from './AdminUi';
import { toApiErrorInfo } from './adminHelpers';

interface LotStatusModalProps {
  lot: ManagedParkingLot;
  onClose: () => void;
  onSubmit: (status: LotStatus, reason: string) => Promise<void>;
}

/** Đổi trạng thái Mở / Đóng / Bảo trì kèm lý do (tùy chọn, ≤ 500 ký tự). */
export const LotStatusModal: React.FC<LotStatusModalProps> = ({ lot, onClose, onSubmit }) => {
  const options = (Object.keys(LOT_STATUS_LABELS) as LotStatus[]).filter((s) => s !== lot.status);
  const [status, setStatus] = useState<LotStatus>(options[0]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (reason.trim().length > 500) {
      setError('Lý do tối đa 500 ký tự.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(status, reason);
    } catch (e) {
      setError(toApiErrorInfo(e, 'Không đổi được trạng thái.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Đổi trạng thái: ${lot.name}`}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={saving}>Hủy</SecondaryButton>
          <PrimaryButton onClick={handleSubmit} disabled={saving}>{saving ? 'Đang lưu...' : 'Xác nhận'}</PrimaryButton>
        </>
      }
    >
      {error && <Notice type="error" text={error} />}
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[var(--text-muted)]">
          Trạng thái hiện tại: <strong className="text-[var(--text-main)]">{LOT_STATUS_LABELS[lot.status]}</strong>
        </p>
        <Field label="Trạng thái mới" htmlFor="lot-new-status" required>
          <SelectInput id="lot-new-status" value={status} onChange={(e) => setStatus(e.target.value as LotStatus)}>
            {options.map((s) => (
              <option key={s} value={s}>{LOT_STATUS_LABELS[s]}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Lý do" htmlFor="lot-status-reason" hint="Tùy chọn, tối đa 500 ký tự.">
          <TextArea id="lot-status-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {status !== 'Open' && (
          <p className="text-xs text-amber-500">Bãi Đóng cửa / Bảo trì sẽ không nhận check-in và đặt chỗ mới.</p>
        )}
      </div>
    </Modal>
  );
};

export default LotStatusModal;
