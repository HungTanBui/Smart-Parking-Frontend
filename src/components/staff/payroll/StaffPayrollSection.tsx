import React, { useState } from 'react';
import { ArrowLeftRight, CalendarOff, Clock4, Receipt } from 'lucide-react';
import { Field, Modal, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import { Empty, PayslipDetail, StatusBadge, vnDate, vnTime, ReadableInput, ReadableSelect, ReadableTextArea, pendingFirst } from '@/components/payroll/PayrollUi';
import { LEAVE_TYPE_LABELS, type LeaveType, type SwapShift } from '@/domain/entities/payroll.entity';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { PayrollService, currentUserId, formatMoney } from '@/services/api/payroll.service';

type Tab = 'payslips' | 'overtime' | 'leave' | 'swaps';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'payslips', label: 'Phiếu lương', icon: <Receipt size={14} aria-hidden="true" /> },
  { id: 'overtime', label: 'Làm thêm giờ', icon: <Clock4 size={14} aria-hidden="true" /> },
  { id: 'leave', label: 'Nghỉ phép', icon: <CalendarOff size={14} aria-hidden="true" /> },
  { id: 'swaps', label: 'Đổi ca', icon: <ArrowLeftRight size={14} aria-hidden="true" /> },
];

const fetchPayslips = () => PayrollService.getMyPayslips();
const fetchOvertime = () => PayrollService.getMyOvertime();
const fetchLeave = (year: number) => PayrollService.getMyLeave(year);
const fetchSwaps = () => PayrollService.getMySwaps();
const fetchCandidates = () => PayrollService.getSwapCandidates();

const shiftLabel = (s: { shiftName: string; workDate: string; startsAt: string; endsAt: string }) =>
  `${s.shiftName} ${vnDate(s.workDate)} (${vnTime(s.startsAt)}–${vnTime(s.endsAt)})`;
const shiftText = (s: SwapShift | null) => (s ? shiftLabel(s) : 'Ca đã bị xoá');

/** Ghép giờ "HH:mm" (giờ VN) vào ngày "yyyy-MM-dd" thành ISO UTC. */
const vnIso = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString();

interface StaffPayrollSectionProps {
  /** Ca của nhân viên (tuần này và lịch sử gần đây) để chọn khi xin làm thêm / đổi ca. */
  shifts: ShiftAssignment[];
}

/** Đơn từ & lương của nhân viên: phiếu lương đã chốt, đơn làm thêm giờ, nghỉ phép (số dư phép năm), đổi ca. */
export const StaffPayrollSection: React.FC<StaffPayrollSectionProps> = ({ shifts }) => {
  const [tab, setTab] = useState<Tab>('payslips');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'overtime' | 'leave' | 'swap' | null>(null);
  const [openSlip, setOpenSlip] = useState<string | null>(null);
  const year = new Date().getFullYear();
  const me = currentUserId();
  const done = (message: string) => {
    setNotice(message);
    setVersion((v) => v + 1);
  };

  const payslips = useApiQuery(tab === 'payslips' ? [] : null, fetchPayslips, version, 'Không tải được phiếu lương.');
  const overtime = useApiQuery(tab === 'overtime' ? [] : null, fetchOvertime, version, 'Không tải được đơn làm thêm giờ.');
  const leave = useApiQuery(tab === 'leave' ? [year] : null, fetchLeave, version, 'Không tải được ngày phép.');
  const swaps = useApiQuery(tab === 'swaps' ? [] : null, fetchSwaps, version, 'Không tải được yêu cầu đổi ca.');

  const act = async (action: () => Promise<unknown>, message: string) => {
    setNotice(null);
    setError(null);
    try {
      await action();
      done(message);
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4" aria-label="Đơn từ và lương">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Đơn từ và lương">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setNotice(null);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
              tab === t.id ? 'border-[var(--primary)] bg-[var(--primary)]/10' : 'border-[var(--border-main)]'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}

      {tab === 'payslips' &&
        (payslips.error ? (
          <Notice type="error" text={payslips.error} />
        ) : (payslips.data ?? []).length === 0 ? (
          <Empty text="Chưa có phiếu lương nào được chốt." />
        ) : (
          <ul className="flex flex-col gap-2">
            {payslips.data!.map((p) => (
              <li key={p.row.id} className="rounded-xl border border-[var(--border-main)]">
                <button
                  type="button"
                  className="w-full flex items-center justify-between px-3 py-2 text-sm"
                  aria-expanded={openSlip === p.row.id}
                  onClick={() => setOpenSlip(openSlip === p.row.id ? null : p.row.id)}
                >
                  <span className="font-semibold">
                    Tháng {p.month}/{p.year} <StatusBadge status={p.status} kind="period" />
                  </span>
                  <span className="tabular-nums font-bold">{formatMoney(p.row.net)}</span>
                </button>
                {openSlip === p.row.id && (
                  <div className="px-3 pb-3">
                    <PayslipDetail payslip={p} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}

      {tab === 'overtime' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">Làm thêm phải có đơn được duyệt mới tính 150% / 200% / 300%. Tối đa 4 giờ/lần, 40 giờ/tháng.</p>
            <PrimaryButton onClick={() => setDialog('overtime')} disabled={shifts.length === 0}>
              Xin làm thêm
            </PrimaryButton>
          </div>
          {overtime.error && <Notice type="error" text={overtime.error} />}
          {(overtime.data ?? []).length === 0 ? (
            <Empty text="Chưa có đơn làm thêm giờ." />
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-main)] text-xs">
              {pendingFirst(overtime.data!, (o) => o.status === 'Pending', (o) => o.workDate).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {vnDate(o.workDate)} · {vnTime(o.startsAt)}–{vnTime(o.endsAt)}
                    <span className="block text-[var(--text-muted)]">{o.reviewNote ?? o.reason}</span>
                  </span>
                  <StatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'leave' && (
        <div className="flex flex-col gap-2">
          {leave.data && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs" aria-label="Phép năm">
              <div className="rounded-xl bg-[var(--bg-surface-2)] p-2">
                <span className="block text-[var(--text-muted)]">Phép năm {leave.data.year}</span>
                <strong className="text-base">{leave.data.entitlement}</strong>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface-2)] p-2">
                <span className="block text-[var(--text-muted)]">Đã dùng / chờ duyệt</span>
                <strong className="text-base">
                  {leave.data.used} / {leave.data.pending}
                </strong>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface-2)] p-2">
                <span className="block text-[var(--text-muted)]">Còn lại</span>
                <strong className="text-base">{leave.data.remaining}</strong>
              </div>
            </div>
          )}
          <div className="flex justify-end">
            <PrimaryButton onClick={() => setDialog('leave')}>Xin nghỉ</PrimaryButton>
          </div>
          {leave.error && <Notice type="error" text={leave.error} />}
          {(leave.data?.requests ?? []).length === 0 ? (
            <Empty text="Chưa có đơn nghỉ." />
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-main)] text-xs">
              {pendingFirst(leave.data!.requests, (l) => l.status === 'Pending', (l) => l.fromDate).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {LEAVE_TYPE_LABELS[l.type]} · {vnDate(l.fromDate)} – {vnDate(l.toDate)} ({l.days} ngày)
                    <span className="block text-[var(--text-muted)]">{l.reviewNote ?? l.reason}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status={l.status} />
                    {l.status === 'Pending' && (
                      <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => act(() => PayrollService.cancelLeave(l.id), 'Đã rút đơn nghỉ.')}>
                        Rút
                      </SecondaryButton>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'swaps' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">Đồng nghiệp nhận trước, rồi quản lý bãi duyệt thì ca mới đổi.</p>
            <PrimaryButton onClick={() => setDialog('swap')}>Đổi ca</PrimaryButton>
          </div>
          {swaps.error && <Notice type="error" text={swaps.error} />}
          {(swaps.data ?? []).length === 0 ? (
            <Empty text="Chưa có yêu cầu đổi ca." />
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-main)] text-xs">
              {pendingFirst(swaps.data!, (s) => s.status === 'Pending' || s.status === 'Accepted', (s) => s.requesterShift?.workDate ?? s.createdAt).map((s) => {
                const incoming = s.colleagueId === me && s.status === 'Pending';
                const outgoing = s.requesterId === me && (s.status === 'Pending' || s.status === 'Accepted');
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {s.requesterName} nhường {shiftText(s.requesterShift)} cho {s.colleagueName}
                      {s.colleagueShift && <> · nhận {shiftText(s.colleagueShift)}</>}
                      {s.message && <span className="block text-[var(--text-muted)]">“{s.message}”</span>}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <StatusBadge status={s.status} />
                      {incoming && (
                        <>
                          <PrimaryButton className="!px-2 !py-1 !text-xs" onClick={() => act(() => PayrollService.respondSwap(s.id, 'accept'), 'Đã nhận đổi ca, chờ quản lý duyệt.')}>
                            Nhận
                          </PrimaryButton>
                          <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => act(() => PayrollService.respondSwap(s.id, 'decline'), 'Đã từ chối đổi ca.')}>
                            Từ chối
                          </SecondaryButton>
                        </>
                      )}
                      {outgoing && (
                        <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => act(() => PayrollService.respondSwap(s.id, 'cancel'), 'Đã rút yêu cầu đổi ca.')}>
                          Rút
                        </SecondaryButton>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {dialog === 'overtime' && <OvertimeDialog shifts={shifts} onClose={() => setDialog(null)} onDone={() => done('Đã gửi đơn làm thêm giờ.')} />}
      {dialog === 'leave' && <LeaveDialog onClose={() => setDialog(null)} onDone={() => done('Đã gửi đơn nghỉ.')} />}
      {dialog === 'swap' && (
        <SwapDialog shifts={shifts.filter((s) => Date.parse(s.startsAt) > Date.now())} onClose={() => setDialog(null)} onDone={() => done('Đã gửi yêu cầu đổi ca.')} />
      )}
    </section>
  );
};

/** Khung hộp thoại gửi đơn: lưu, báo lỗi. */
const RequestDialog: React.FC<{
  title: string;
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
  canSubmit: boolean;
  children: React.ReactNode;
}> = ({ title, onSubmit, onClose, onDone, canSubmit, children }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onDone();
      onClose();
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton onClick={submit} disabled={busy || !canSubmit}>
            Gửi
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        {error && <Notice type="error" text={error} />}
        {children}
      </div>
    </Modal>
  );
};

/** Xin làm thêm ngay trước hoặc sau một ca. */
export const OvertimeDialog: React.FC<{ shifts: ShiftAssignment[]; onClose: () => void; onDone: () => void }> = ({ shifts, onClose, onDone }) => {
  const [assignmentId, setAssignmentId] = useState(shifts[0]?.id ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const shift = shifts.find((s) => s.id === assignmentId);
  return (
    <RequestDialog
      title="Xin làm thêm giờ"
      onClose={onClose}
      onDone={onDone}
      canSubmit={Boolean(shift && from && to && reason.trim().length >= 5)}
      onSubmit={() => PayrollService.submitOvertime(assignmentId, vnIso(shift!.workDate, from), vnIso(shift!.workDate, to), reason.trim())}
    >
      <Field label="Ca" htmlFor="ot-shift" required>
        <ReadableSelect id="ot-shift" value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)}>
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {shiftLabel(s)}
            </option>
          ))}
        </ReadableSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Từ" htmlFor="ot-from" required hint="Ngay trước giờ vào hoặc sau giờ ra ca.">
          <ReadableInput id="ot-from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Đến" htmlFor="ot-to" required>
          <ReadableInput id="ot-to" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Field label="Lý do" htmlFor="ot-reason" required>
        <ReadableTextArea id="ot-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </RequestDialog>
  );
};

/** Xin nghỉ: phép năm, việc riêng có lương, ốm, không lương. */
export const LeaveDialog: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const [type, setType] = useState<LeaveType>('Annual');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  return (
    <RequestDialog
      title="Xin nghỉ"
      onClose={onClose}
      onDone={onDone}
      canSubmit={Boolean(from && to && reason.trim().length >= 5)}
      onSubmit={() => PayrollService.submitLeave(type, from, to, reason.trim())}
    >
      <Field label="Loại nghỉ" htmlFor="lv-type" required>
        <ReadableSelect id="lv-type" value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
          {(Object.keys(LEAVE_TYPE_LABELS) as LeaveType[]).map((t) => (
            <option key={t} value={t}>
              {LEAVE_TYPE_LABELS[t]}
            </option>
          ))}
        </ReadableSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Từ ngày" htmlFor="lv-from" required>
          <ReadableInput id="lv-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Đến ngày" htmlFor="lv-to" required>
          <ReadableInput id="lv-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Field label="Lý do" htmlFor="lv-reason" required>
        <ReadableTextArea id="lv-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </RequestDialog>
  );
};

/** Đổi ca với đồng nghiệp cùng bãi: nhường ca, hoặc nhận lại một ca của họ. */
export const SwapDialog: React.FC<{ shifts: ShiftAssignment[]; onClose: () => void; onDone: () => void }> = ({ shifts, onClose, onDone }) => {
  const candidates = useApiQuery([], fetchCandidates, 0, 'Không tải được danh sách đồng nghiệp.');
  const [assignmentId, setAssignmentId] = useState(shifts[0]?.id ?? '');
  const [colleagueId, setColleagueId] = useState('');
  const [theirShift, setTheirShift] = useState('');
  const [message, setMessage] = useState('');
  const colleague = (candidates.data ?? []).find((c) => c.staffUserId === colleagueId);
  return (
    <RequestDialog
      title="Đổi ca"
      onClose={onClose}
      onDone={onDone}
      canSubmit={Boolean(assignmentId && colleagueId)}
      onSubmit={() => PayrollService.createSwap(assignmentId, colleagueId, theirShift || null, message.trim())}
    >
      {candidates.error && <Notice type="error" text={candidates.error} />}
      <Field label="Ca của bạn" htmlFor="sw-mine" required>
        <ReadableSelect id="sw-mine" value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)}>
          {shifts.length === 0 && <option value="">Không có ca sắp tới</option>}
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {shiftLabel(s)}
            </option>
          ))}
        </ReadableSelect>
      </Field>
      <Field label="Đồng nghiệp" htmlFor="sw-colleague" required>
        <ReadableSelect
          id="sw-colleague"
          value={colleagueId}
          onChange={(e) => {
            setColleagueId(e.target.value);
            setTheirShift('');
          }}
        >
          <option value="">Chọn đồng nghiệp</option>
          {(candidates.data ?? []).map((c) => (
            <option key={c.staffUserId} value={c.staffUserId}>
              {c.fullName ?? 'Không rõ tên'}
            </option>
          ))}
        </ReadableSelect>
      </Field>
      <Field label="Nhận lại ca của đồng nghiệp" htmlFor="sw-theirs" hint="Bỏ trống để chỉ nhường ca.">
        <ReadableSelect id="sw-theirs" value={theirShift} onChange={(e) => setTheirShift(e.target.value)} disabled={!colleague}>
          <option value="">Chỉ nhường ca</option>
          {(colleague?.shifts ?? []).map((s) => (
            <option key={s.assignmentId} value={s.assignmentId}>
              {shiftLabel(s)}
            </option>
          ))}
        </ReadableSelect>
      </Field>
      <Field label="Lời nhắn" htmlFor="sw-message">
        <ReadableInput id="sw-message" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
    </RequestDialog>
  );
};

export default StaffPayrollSection;
