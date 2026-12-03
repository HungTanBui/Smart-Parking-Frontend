import React, { useRef, useState } from 'react';
import { DangerButton, Field, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX } from '@/components/manager/staffFormat';
import { ParkingLotService } from '@/services/api/parking-lot.service';

/** The staff row an action applies to. */
export interface StaffTarget {
  lotId: string;
  lotName: string;
  staffUserId: string;
  name: string;
  note: string | null;
}

interface ActionProps {
  target: StaffTarget;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Changes the shift note of a staff member on duty (an empty note clears it). */
export const StaffNoteDialog: React.FC<ActionProps> = ({ target, onDone, onClose }) => {
  const [note, setNote] = useState(target.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await ParkingLotService.updateLotStaffNote(target.lotId, target.staffUserId, note.trim() || null);
      onDone(`Đã cập nhật ghi chú của ${target.name}.`);
    } catch (err) {
      setError(errorText(err, 'Không lưu được ghi chú. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Sửa ghi chú ca"
      onClose={onClose}
      busy={busy}
      initialFocusRef={noteRef}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <PrimaryButton type="submit" form="staff-note-form" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu ghi chú'}
          </PrimaryButton>
        </>
      }
    >
      <form id="staff-note-form" onSubmit={save} className="flex flex-col gap-3" noValidate>
        {error && <Notice type="error" text={error} />}
        <p className="text-sm">
          <span className="font-semibold">{target.name}</span>
          <span className="text-[var(--text-muted)]"> · {target.lotName}</span>
        </p>
        <Field label="Ghi chú ca" htmlFor="staff-note" hint={`Để trống để xoá ghi chú · ${note.length}/${NOTE_MAX}`}>
          <textarea
            id="staff-note"
            ref={noteRef}
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
          />
        </Field>
      </form>
    </ManagerDialog>
  );
};

/** Asks before taking a staff member off duty at the lot. */
export const UnassignStaffDialog: React.FC<ActionProps> = ({ target, onDone, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await ParkingLotService.unassignLotStaff(target.lotId, target.staffUserId);
      onDone(`Đã gỡ ${target.name} khỏi ${target.lotName}.`);
    } catch (err) {
      setError(errorText(err, 'Không gỡ được nhân viên. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Gỡ khỏi bãi"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <DangerButton onClick={confirm} disabled={busy}>
            {busy ? 'Đang gỡ...' : 'Gỡ khỏi bãi'}
          </DangerButton>
        </>
      }
    >
      {error && <Notice type="error" text={error} />}
      <p className="text-sm leading-relaxed">
        Gỡ <span className="font-semibold">{target.name}</span> khỏi <span className="font-semibold">{target.lotName}</span>?
      </p>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
        Nhân viên sẽ không check-in / check-out được ở bãi này nữa và có thể được phân công lại sau. Lịch sử trực vẫn được giữ.
      </p>
    </ManagerDialog>
  );
};
