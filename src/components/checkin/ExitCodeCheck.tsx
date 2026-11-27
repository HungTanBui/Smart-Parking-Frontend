import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, KeyRound, Loader2, X } from 'lucide-react';
import { Modal, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { WALK_IN } from './WalkInTicket';

/** Nhãn loại vé tháng (khớp với backend). */
export const MONTHLY_PASS = 'Vé tháng';

/** Lý do mất vé tối đa (khớp với backend). */
export const LOST_TICKET_REASON_MAX = 200;

/** Giới hạn ảnh giấy tờ mất vé (khớp với backend). */
export const LOST_TICKET_MAX_FILES = 3;
export const LOST_TICKET_MAX_FILE_BYTES = 5 * 1024 * 1024;
const LOST_TICKET_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const LOST_TICKET_ACCEPT = LOST_TICKET_ALLOWED_TYPES.join(',');

const isAllowedDocumentFile = (file: File): boolean => {
  if (file.type) {
    return (LOST_TICKET_ALLOWED_TYPES as readonly string[]).includes(file.type.toLowerCase());
  }
  return /\.(jpe?g|png|webp)$/i.test(file.name);
};

/**
 * Xe vãng lai và xe vé tháng phải đưa mã lúc ra (US-5.5); xe đặt trước thì không.
 * @param ticketType Loại vé của phiên, chưa biết thì undefined.
 * @returns true khi đã biết chắc xe phải đưa mã.
 */
export const needsExitCode = (ticketType?: string): boolean => ticketType === WALK_IN || ticketType === MONTHLY_PASS;

/**
 * Gợi ý trong ô mã ở làn ra, nói rõ lấy 6 ký tự cuối của mã nào.
 * @param ticketType Loại vé của phiên, chưa biết thì undefined.
 * @returns Chữ gợi ý.
 */
export const exitCodePlaceholder = (ticketType?: string): string =>
  ticketType === MONTHLY_PASS
    ? '6 số cuối của mã vé tháng (SUB-...)'
    : ticketType === WALK_IN
      ? '6 ký tự cuối của vé gửi xe (SES-...)'
      : '6 ký tự cuối của vé gửi xe / mã vé tháng';

export interface ExitCodeFieldProps {
  ticketType?: string;
  value: string;
  onChange: (value: string) => void;
  onLostTicket: () => void;
  onLookupTicket?: () => void;
  lookingUp?: boolean;
  lookupError?: string | null;
  lostTicketDisabled?: boolean;
  disabled?: boolean;
}

/** Ô nhập số vé (xe vãng lai) hoặc mã vé tháng ở làn ra, tự tra cứu khi chưa có xe và kèm nút Khách mất vé. */
export const ExitCodeField: React.FC<ExitCodeFieldProps> = ({
  ticketType,
  value,
  onChange,
  onLostTicket,
  onLookupTicket,
  lookingUp = false,
  lookupError,
  lostTicketDisabled,
  disabled,
}) => {
  if (ticketType && !needsExitCode(ticketType)) return null;
  const monthly = ticketType === MONTHLY_PASS;
  const label = monthly ? 'Mã vé tháng' : ticketType === WALK_IN ? 'Số vé' : 'Số vé / Mã vé tháng';
  const canLookup = Boolean(onLookupTicket && value.trim() && !lookingUp && !disabled);
  return (
    <div className="shrink-0 flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-1.5">
        <label className="flex-1 min-w-[160px] flex flex-col gap-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="size-3" aria-hidden="true" /> {label}
            {needsExitCode(ticketType) && <span className="text-[var(--status-occ)]">*</span>}
          </span>
          <div className="relative">
            <input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canLookup) {
                  e.preventDefault();
                  onLookupTicket?.();
                }
              }}
              maxLength={32}
              disabled={disabled}
              placeholder={exitCodePlaceholder(ticketType)}
              autoComplete="off"
              className="w-full h-8 pl-2 pr-7 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs uppercase ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]"
            />
            {lookingUp && (
              <Loader2
                className="size-3.5 animate-spin absolute right-2 top-1/2 -translate-y-1/2 text-[var(--primary)] pointer-events-none"
                aria-label="Đang tìm xe theo số vé"
              />
            )}
          </div>
        </label>
        {!monthly && (
          <button
            type="button"
            onClick={onLostTicket}
            disabled={lostTicketDisabled ?? disabled}
            className="h-8 px-2.5 rounded-md border border-[var(--status-res)]/40 bg-[var(--status-res)]/10 text-[var(--status-res-text)] text-xs font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            Khách mất vé
          </button>
        )}
      </div>
      {lookupError && (
        <p role="alert" className="text-xs text-[var(--status-occ)]">
          {lookupError}
        </p>
      )}
    </div>
  );
};

export interface LostTicketDialogProps {
  plate: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: (reason: string, files: File[]) => void;
  onClose: () => void;
}

interface SelectedDocument {
  id: string;
  file: File;
  previewUrl: string;
}

/** Cho xe ra không có vé: bắt buộc ghi lý do và chụp/tải 1–3 ảnh CCCD/cà vẹt để xác minh chủ xe. */
export const LostTicketDialog: React.FC<LostTicketDialogProps> = ({ plate, busy, error, onConfirm, onClose }) => {
  const [reason, setReason] = useState('');
  const [docs, setDocs] = useState<SelectedDocument[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputId = useId();
  const nextIdRef = useRef(0);
  const docsRef = useRef<SelectedDocument[]>([]);

  const revokeAllUrls = () => {
    for (const doc of docsRef.current) {
      URL.revokeObjectURL(doc.previewUrl);
    }
    docsRef.current = [];
  };

  useEffect(() => {
    return () => {
      revokeAllUrls();
    };
  }, []);

  const handleClose = () => {
    revokeAllUrls();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    let nextError: string | null = null;
    const added: SelectedDocument[] = [];

    for (const file of selected) {
      if (docsRef.current.length + added.length >= LOST_TICKET_MAX_FILES) {
        nextError = `Chỉ được tải lên tối đa ${LOST_TICKET_MAX_FILES} ảnh.`;
        break;
      }
      if (!isAllowedDocumentFile(file)) {
        nextError = 'Chỉ chấp nhận ảnh định dạng JPEG, PNG hoặc WebP.';
        continue;
      }
      if (file.size > LOST_TICKET_MAX_FILE_BYTES) {
        nextError = 'Mỗi ảnh không được vượt quá 5 MB.';
        continue;
      }
      added.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${nextIdRef.current++}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (added.length > 0) {
      const updated = [...docsRef.current, ...added];
      docsRef.current = updated;
      setDocs(updated);
    }
    setFileError(nextError);
  };

  const handleRemoveDoc = (id: string) => {
    const target = docsRef.current.find((doc) => doc.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const updated = docsRef.current.filter((doc) => doc.id !== id);
    docsRef.current = updated;
    setDocs(updated);
    setFileError(null);
  };

  const trimmed = reason.trim();
  const displayError = fileError || error;

  return (
    <Modal
      title="Khách mất vé"
      onClose={handleClose}
      footer={
        <>
          <SecondaryButton disabled={busy} onClick={handleClose}>
            Hủy
          </SecondaryButton>
          <PrimaryButton
            disabled={!trimmed || docs.length === 0 || busy}
            onClick={() => onConfirm(trimmed, docs.map((doc) => doc.file))}
          >
            Cho xe ra
          </PrimaryButton>
        </>
      }
    >
      <p className="text-sm mb-2">
        Xe <strong>{plate}</strong> ra không có vé. Kiểm tra CCCD và giấy đăng ký xe của khách, rồi ghi lại lý do.
      </p>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Lý do
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={LOST_TICKET_REASON_MAX}
          rows={3}
          disabled={busy}
          placeholder="Ví dụ: mất vé, đã xem CCCD và cà vẹt đúng chủ xe"
          className="p-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-sm font-normal ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]"
        />
      </label>
      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
        {reason.length}/{LOST_TICKET_REASON_MAX}. Hệ thống lưu lý do cùng tên nhân viên cho xe ra.
      </p>

      <div className="mt-3 flex flex-col gap-1.5">
        <label htmlFor={fileInputId} className="text-xs font-semibold text-[var(--text-main)]">
          Ảnh CCCD / cà vẹt (1–{LOST_TICKET_MAX_FILES} ảnh, tối đa 5 MB/ảnh){' '}
          <span className="text-[var(--status-occ)]">*</span>
        </label>
        <div className="flex items-center gap-2 rounded-md border border-dashed border-[var(--border-main)] bg-[var(--bg-surface-2)] px-3 py-2 hover:border-[var(--primary)] transition-colors">
          <Camera className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            id={fileInputId}
            type="file"
            accept={LOST_TICKET_ACCEPT}
            multiple
            capture="environment"
            disabled={busy}
            onChange={handleFileChange}
            className="w-full text-xs text-[var(--text-main)] file:mr-2.5 file:rounded-md file:border-0 file:bg-[var(--primary)] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[var(--on-primary)] file:cursor-pointer disabled:opacity-50"
          />
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          Ảnh CCCD / cà vẹt chỉ dùng để xác minh chủ xe, được mã hoá và tự xoá sau 30 ngày.
        </p>
      </div>

      {docs.length > 0 && (
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {docs.map((doc) => (
            <div
              key={doc.id}
              className="relative aspect-square rounded-md overflow-hidden border border-[var(--border-main)] bg-[var(--bg-surface-2)]"
            >
              <img
                src={doc.previewUrl}
                alt={`Ảnh giấy tờ ${doc.file.name}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemoveDoc(doc.id)}
                disabled={busy}
                aria-label={`Xóa ảnh ${doc.file.name}`}
                className="absolute top-1 right-1 size-6 rounded-full bg-[var(--bg-surface)]/90 border border-[var(--border-main)] text-[var(--text-main)] hover:text-[var(--danger-text)] flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {displayError && (
        <p role="alert" className="mt-2 text-xs font-medium text-[var(--danger-text)]">
          {displayError}
        </p>
      )}
    </Modal>
  );
};
