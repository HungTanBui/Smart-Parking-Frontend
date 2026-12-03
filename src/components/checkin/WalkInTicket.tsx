import React, { useEffect, useState } from 'react';
import { ChevronDown, Printer, Search, Ticket } from 'lucide-react';
import { Modal, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { checkinService, type ParkingSessionSummary, type SessionTicket } from '@/services/api/checkin.service';

/** Nhãn loại vé của khách vãng lai (khớp với backend). */
export const WALK_IN = 'Vãng lai';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/** Thoát ký tự HTML để in vé an toàn (biển số, tên bãi do người khác nhập). */
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** Các dòng giá ghi trên vé, theo bảng giá đã chốt lúc xe vào. */
export const ticketPriceLines = (t: SessionTicket): string[] => [
  `${t.firstBlockMinutes} phút đầu: ${money(t.firstBlockPriceVnd)}`,
  `Mỗi giờ tiếp theo: ${money(t.hourlyPriceVnd)}`,
  `Qua đêm: ${money(t.overnightFeeVnd)}`,
];

/**
 * Trang HTML của vé để in trên giấy 80mm. Không có máy in vé thì in ra giấy thường hoặc lưu PDF.
 * @param t Vé.
 * @returns Mã HTML đầy đủ của trang in.
 */
export const ticketPrintHtml = (t: SessionTicket): string => {
  const e = escapeHtml;
  const prices = ticketPriceLines(t)
    .map((l) => `<li>${e(l)}</li>`)
    .join('');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Vé gửi xe ${e(t.ticketNumber)}</title>
<style>
@page { size: 80mm auto; margin: 4mm; }
body { font-family: Arial, sans-serif; width: 72mm; margin: 0 auto; color: #000; }
h1 { font-size: 15px; text-align: center; margin: 0 0 2px; }
.lot { text-align: center; font-size: 12px; margin-bottom: 6px; }
.num { text-align: center; border: 2px dashed #000; padding: 6px 0; margin: 6px 0; }
.num small { display: block; font-size: 11px; }
.num strong { display: block; font-size: 30px; letter-spacing: 4px; }
.num span { display: block; font-size: 11px; }
table { width: 100%; font-size: 12px; border-collapse: collapse; }
td { padding: 2px 0; } td:last-child { text-align: right; font-weight: bold; }
ul { font-size: 11px; padding-left: 16px; margin: 6px 0; }
p { font-size: 11px; text-align: center; margin: 6px 0 0; }
</style></head><body>
<h1>VÉ GỬI XE</h1>
<div class="lot">${e(t.parkingLotName ?? 'SPACEIN')}</div>
<div class="num"><small>Số vé</small><strong>${e(t.shortNumber)}</strong><span>${e(t.ticketNumber)}</span></div>
<table>
<tr><td>Biển số</td><td>${e(t.licensePlate)}</td></tr>
<tr><td>Giờ vào</td><td>${e(t.entryTime)} ${e(t.entryDate)}</td></tr>
<tr><td>Ô đỗ</td><td>${e(t.slotCode)}</td></tr>
<tr><td>Loại vé</td><td>${e(t.ticketType)}</td></tr>
</table>
<ul>${prices}</ul>
<p>Giữ vé này và đưa cho nhân viên lúc lấy xe. Thanh toán khi ra.</p>
</body></html>`;
};

/** Mở hộp thoại in của trình duyệt với trang vé. Trả về false khi trình duyệt chặn cửa sổ mới. */
export const printTicket = (t: SessionTicket): boolean => {
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) return false;
  win.document.open();
  win.document.write(ticketPrintHtml(t));
  win.document.close();
  win.focus();
  win.print();
  return true;
};

/** Vé gửi xe hiển thị trên màn hình, giống tờ vé in. */
export const WalkInTicketCard: React.FC<{ ticket: SessionTicket }> = ({ ticket }) => (
  <article
    aria-label={`Vé gửi xe ${ticket.ticketNumber}`}
    className="mx-auto w-full max-w-[300px] rounded-lg border border-dashed border-[var(--border-main)] bg-white p-4 text-slate-900 shadow-sm"
  >
    <h4 className="text-center text-sm font-black tracking-widest">VÉ GỬI XE</h4>
    <p className="text-center text-xs">{ticket.parkingLotName ?? 'SPACEIN'}</p>
    <div className="my-3 rounded-md border-2 border-dashed border-slate-400 py-2 text-center">
      <span className="block text-[11px] text-slate-600">Số vé</span>
      <strong className="block text-3xl font-black tracking-[0.3em] tabular-nums">{ticket.shortNumber}</strong>
      <span className="block text-[11px] text-slate-600">{ticket.ticketNumber}</span>
    </div>
    <dl className="grid grid-cols-2 gap-y-1 text-xs">
      <dt>Biển số</dt>
      <dd className="text-right font-bold">{ticket.licensePlate}</dd>
      <dt>Giờ vào</dt>
      <dd className="text-right font-bold tabular-nums">
        {ticket.entryTime} {ticket.entryDate}
      </dd>
      <dt>Ô đỗ</dt>
      <dd className="text-right font-bold">{ticket.slotCode}</dd>
      <dt>Loại vé</dt>
      <dd className="text-right font-bold">{ticket.ticketType}</dd>
    </dl>
    <ul className="mt-2 list-disc pl-4 text-[11px] text-slate-700">
      {ticketPriceLines(ticket).map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
    <p className="mt-2 text-center text-[11px] text-slate-600">Giữ vé và đưa cho nhân viên lúc lấy xe. Thanh toán khi ra.</p>
  </article>
);

export interface WalkInTicketDialogProps {
  sessionId: string;
  /** Chỉ hiện khi đúng là xe vãng lai; xe đặt trước hoặc vé tháng thì đóng luôn, không làm phiền staff. */
  onlyWalkIn?: boolean;
  onClose: () => void;
}

/** Hộp thoại xuất vé: tải vé của phiên, hiện trên màn hình và cho in. */
export const WalkInTicketDialog: React.FC<WalkInTicketDialogProps> = ({ sessionId, onlyWalkIn = false, onClose }) => {
  const [ticket, setTicket] = useState<SessionTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printBlocked, setPrintBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    setTicket(null);
    setError(null);
    checkinService
      .getSessionTicket(sessionId)
      .then((t) => {
        if (!active) return;
        if (onlyWalkIn && t.ticketType !== WALK_IN) onClose();
        else setTicket(t);
      })
      .catch((err) => {
        if (active) setError(errorText(err, 'Không lấy được vé gửi xe.'));
      });
    return () => {
      active = false;
    };
    // onClose is a fresh function on every render of the page; the ticket only depends on the session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, onlyWalkIn]);

  if (onlyWalkIn && !ticket && !error) return null;

  return (
    <Modal
      title="Vé gửi xe"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Đóng</SecondaryButton>
          <PrimaryButton disabled={!ticket} onClick={() => ticket && setPrintBlocked(!printTicket(ticket))}>
            <Printer className="size-4" aria-hidden="true" /> In vé
          </PrimaryButton>
        </>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-[var(--status-occ)]">
          {error}
        </p>
      )}
      {!error && !ticket && <p className="text-sm text-[var(--text-muted)]">Đang tải vé...</p>}
      {ticket && <WalkInTicketCard ticket={ticket} />}
      {printBlocked && (
        <p role="alert" className="mt-2 text-xs text-[var(--status-occ)]">
          Trình duyệt đã chặn cửa sổ in. Cho phép cửa sổ bật lên rồi bấm In vé lại.
        </p>
      )}
    </Modal>
  );
};

export interface IssuedTicket {
  sessionId: string;
  plate: string;
}

export interface WalkInTicketPanelProps {
  lotId?: string;
  /** Vé vừa xuất ở làn vào trong ca này, mới nhất trước. */
  issued: IssuedTicket[];
  onOpenTicket: (sessionId: string) => void;
  /** Đưa biển số của xe tìm được sang làn ra để làm thủ tục ra. */
  onUseForCheckOut: (plate: string, ticketNumber?: string) => void;
}

/**
 * Khung "Vé xe vãng lai" ở cột bên của màn soát vé: xem/in lại vé vừa xuất, và tìm xe bằng số vé khi AI đọc sai
 * biển số ở làn ra.
 */
export const WalkInTicketPanel: React.FC<WalkInTicketPanelProps> = ({ lotId, issued, onOpenTicket, onUseForCheckOut }) => {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<ParkingSessionSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Another lot's car must never be offered for check-out after the staff switches lot.
  useEffect(() => {
    setFound(null);
    setMessage(null);
  }, [lotId]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = number.trim();
    if (!value || !lotId) return;
    setBusy(true);
    setFound(null);
    setMessage(null);
    try {
      const session = await checkinService.lookupActiveSessionByTicket(value, lotId);
      if (session) setFound(session);
      else setMessage('Không có xe nào đang gửi với số vé này. Kiểm tra lại số vé, hoặc gõ đủ cả mã SES-...');
    } catch (err) {
      setMessage(errorText(err, 'Không tìm được xe theo số vé.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Vé xe vãng lai" className="shrink-0 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="walk-in-ticket-body"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Ticket className="size-3.5" aria-hidden="true" />
          Vé xe vãng lai{issued.length > 0 ? ` (${issued.length})` : ''}
        </span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id="walk-in-ticket-body" className="px-3 pb-3 flex flex-col gap-2">
          <form onSubmit={search} className="flex items-center gap-1.5" role="search" aria-label="Tìm xe theo số vé">
            <input
              aria-label="Số vé"
              placeholder="Số vé (6 ký tự cuối hoặc cả mã SES-...)"
              value={number}
              maxLength={32}
              onChange={(e) => setNumber(e.target.value)}
              className="flex-1 min-w-0 h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs uppercase ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]"
            />
            <button
              type="submit"
              disabled={busy || !number.trim() || !lotId}
              className="shrink-0 h-8 px-2.5 inline-flex items-center gap-1 rounded-md bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <Search className="size-3.5" aria-hidden="true" /> Tìm
            </button>
          </form>
          {!lotId && <p className="text-xs text-[var(--text-muted)]">Chưa chọn bãi.</p>}
          {message && (
            <p role="alert" className="text-xs text-[var(--status-occ)]">
              {message}
            </p>
          )}
          {found && (
            <div className="rounded-md border border-[var(--border-main)] p-2 text-xs flex flex-col gap-1.5">
              <div>
                <span className="font-bold">{found.entryLicensePlate}</span> · {found.assignedSlotCode ? `Ô ${found.assignedSlotCode}` : 'Bị phạt · Chưa gán ô'} · vào {found.checkInTime} {found.checkInDate}
              </div>
              <div className="text-[var(--text-muted)]">
                {found.sessionCode} · {found.ticketType ?? WALK_IN}. Đối chiếu biển số thật của xe trước khi cho ra.
              </div>
              <button
                type="button"
                onClick={() => onUseForCheckOut(found.entryLicensePlate, found.sessionCode)}
                className="self-start px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 font-bold cursor-pointer"
              >
                Đưa sang làn ra
              </button>
            </div>
          )}
          {issued.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">Vé vừa xuất</span>
              {issued.map((t) => (
                <button
                  key={t.sessionId}
                  type="button"
                  onClick={() => onOpenTicket(t.sessionId)}
                  aria-label={`Xem và in lại vé của xe ${t.plate}`}
                  className="flex items-center justify-between rounded-md border border-[var(--border-main)] px-2 py-1 text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  <span className="font-bold">{t.plate}</span>
                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                    <Printer className="size-3" aria-hidden="true" /> Xem / in lại
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
