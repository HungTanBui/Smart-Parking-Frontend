import React, { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { Modal, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { WALK_IN } from './WalkInTicket';

/** Nhãn loại vé tháng (khớp với backend). */
export const MONTHLY_PASS = 'Vé tháng';

/** Lý do mất vé tối đa (khớp với backend). */
export const LOST_TICKET_REASON_MAX = 200;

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
        <button
          type="button"
          onClick={onLostTicket}
          disabled={lostTicketDisabled ?? disabled}
          className="h-8 px-2.5 rounded-md border border-[var(--status-res)]/40 bg-[var(--status-res)]/10 text-[var(--status-res-text)] text-xs font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          Khách mất vé
        </button>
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
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

/** Cho xe ra không có vé: bắt buộc ghi lý do (đã kiểm tra giấy tờ gì), lý do được lưu vào phiên. */
export const LostTicketDialog: React.FC<LostTicketDialogProps> = ({ plate, busy, onConfirm, onClose }) => {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  return (
    <Modal
      title="Khách mất vé"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton disabled={!trimmed || busy} onClick={() => onConfirm(trimmed)}>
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
          placeholder="Ví dụ: mất vé, đã xem CCCD và cà vẹt đúng chủ xe"
          className="p-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-sm font-normal ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]"
        />
      </label>
      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
        {reason.length}/{LOST_TICKET_REASON_MAX}. Hệ thống lưu lý do cùng tên nhân viên cho xe ra.
      </p>
    </Modal>
  );
};
