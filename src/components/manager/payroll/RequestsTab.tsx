import React, { useState } from 'react';
import { ArrowLeftRight, CalendarOff, Clock4, RefreshCw } from 'lucide-react';
import { Notice, SecondaryButton } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import { Empty, ReviewDialog, StatusBadge, TableCard, cell, headRow, pendingFirst, vnDate, vnTime } from '@/components/payroll/PayrollUi';
import LeaveReviewDialog from '@/components/manager/payroll/LeaveReviewDialog';
import {
  LEAVE_TYPE_LABELS,
  type LeaveReplacement,
  type LeaveRequest,
  type OvertimeRequest,
  type ShiftSwap,
  type SwapShift,
} from '@/domain/entities/payroll.entity';
import { PayrollService } from '@/services/api/payroll.service';

const fetchOvertime = (lotId: string) => PayrollService.getLotOvertime(lotId);
const fetchLeave = (lotId: string) => PayrollService.getLotLeave(lotId);
const fetchSwaps = (lotId: string) => PayrollService.getLotSwaps(lotId);

const hours = (minutes: number) => `${(minutes / 60).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ`;
/** Ngày của yêu cầu đổi ca để xếp: ngày của ca được nhường, hoặc ngày gửi khi ca đã bị xoá. */
const swapDate = (s: ShiftSwap) => s.requesterShift?.workDate ?? s.createdAt;
const shiftText = (s: SwapShift | null) => (s ? `${s.shiftName} ${vnDate(s.workDate)} (${vnTime(s.startsAt)}–${vnTime(s.endsAt)})` : 'Ca đã bị xoá');

type Reviewing =
  | { kind: 'overtime'; item: OvertimeRequest }
  | { kind: 'leave'; item: LeaveRequest }
  | { kind: 'swap'; item: ShiftSwap };

/** Loại đơn trong tab Đơn từ. */
export type RequestKind = 'overtime' | 'leave' | 'swaps';

interface RequestsTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
  /** Chỉ hiện một loại đơn (trong tab "Cần duyệt"); không truyền thì hiện cả ba. */
  only?: RequestKind;
}

/**
 * Đơn từ của chủ bãi: đơn làm thêm giờ (trần 40 giờ/tháng, 200 giờ/năm), đơn nghỉ (duyệt thì gỡ ca chưa bắt đầu
 * trong những ngày nghỉ) và yêu cầu đổi ca đồng nghiệp đã nhận. Có thể chỉ hiện (và chỉ tải) một loại.
 */
export const RequestsTab: React.FC<RequestsTabProps> = ({ lotId, version, onChanged, only }) => {
  const show = (kind: RequestKind) => !only || only === kind;
  const [local, setLocal] = useState(0);
  const [reviewing, setReviewing] = useState<Reviewing | null>(null);
  const v = version + local;
  const reload = () => setLocal((x) => x + 1);
  const overtime = useApiQuery(show('overtime') ? [lotId] : null, fetchOvertime, v, 'Không tải được đơn làm thêm giờ.');
  const leave = useApiQuery(show('leave') ? [lotId] : null, fetchLeave, v, 'Không tải được đơn nghỉ.');
  const swaps = useApiQuery(show('swaps') ? [lotId] : null, fetchSwaps, v, 'Không tải được yêu cầu đổi ca.');

  const review = async (target: Reviewing, approve: boolean, note: string, replacements?: LeaveReplacement[]) => {
    if (target.kind === 'overtime') await PayrollService.reviewOvertime(lotId, target.item.id, approve, note);
    else if (target.kind === 'leave') {
      if (approve && replacements && replacements.length > 0) {
        await PayrollService.reviewLeave(lotId, target.item.id, approve, note, replacements);
      } else {
        await PayrollService.reviewLeave(lotId, target.item.id, approve, note);
      }
    } else await PayrollService.reviewSwap(lotId, target.item.id, approve, note);
    onChanged(approve ? 'Đã duyệt đơn.' : 'Đã từ chối đơn.');
    reload();
  };

  const actionButton = (open: boolean, label: string, onClick: () => void) =>
    open ? (
      <SecondaryButton onClick={onClick} className="!px-2.5 !py-1 !text-xs" aria-label={label}>
        Xử lý
      </SecondaryButton>
    ) : (
      <span className="text-[var(--text-muted)]">—</span>
    );

  return (
    <section className="flex flex-col gap-5" aria-label="Đơn từ">
      <div className="flex justify-end">
        <SecondaryButton onClick={reload}>
          <RefreshCw size={15} aria-hidden="true" />
          Làm mới
        </SecondaryButton>
      </div>

      {show('overtime') && (
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Clock4 size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Làm thêm giờ
        </h2>
        {overtime.error && <Notice type="error" text={overtime.error} />}
        {(overtime.data ?? []).length === 0 ? (
          <Empty text="Chưa có đơn làm thêm giờ." />
        ) : (
          <TableCard label="Đơn làm thêm giờ">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={cell}>Nhân viên</th>
                <th scope="col" className={cell}>Ngày</th>
                <th scope="col" className={cell}>Giờ</th>
                <th scope="col" className={cell}>Lý do</th>
                <th scope="col" className={cell}>Trạng thái</th>
                <th scope="col" className={cell}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {pendingFirst(overtime.data!, (o) => o.status === 'Pending', (o) => o.workDate).map((o) => (
                <tr key={o.id}>
                  <th scope="row" className={`${cell} font-semibold`}>{o.staffName ?? 'Không rõ tên'}</th>
                  <td className={cell}>{vnDate(o.workDate)}</td>
                  <td className={`${cell} tabular-nums`}>
                    {vnTime(o.startsAt)}–{vnTime(o.endsAt)} ({hours(o.minutes)})
                  </td>
                  <td className={`${cell} max-w-[260px]`}>{o.reason}</td>
                  <td className={cell}>
                    <StatusBadge status={o.status} />
                    {o.reviewNote && <span className="block text-[11px] text-[var(--text-muted)]">{o.reviewNote}</span>}
                  </td>
                  <td className={cell}>{actionButton(o.status === 'Pending', `Xử lý đơn làm thêm của ${o.staffName}`, () => setReviewing({ kind: 'overtime', item: o }))}</td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        )}
      </div>
      )}

      {show('leave') && (
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <CalendarOff size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Nghỉ phép
        </h2>
        {leave.error && <Notice type="error" text={leave.error} />}
        {(leave.data ?? []).length === 0 ? (
          <Empty text="Chưa có đơn nghỉ." />
        ) : (
          <TableCard label="Đơn nghỉ">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={cell}>Nhân viên</th>
                <th scope="col" className={cell}>Loại</th>
                <th scope="col" className={cell}>Từ – đến</th>
                <th scope="col" className={cell}>Ngày làm việc</th>
                <th scope="col" className={cell}>Lý do</th>
                <th scope="col" className={cell}>Trạng thái</th>
                <th scope="col" className={cell}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {pendingFirst(leave.data!, (l) => l.status === 'Pending', (l) => l.fromDate).map((l) => (
                <tr key={l.id}>
                  <th scope="row" className={`${cell} font-semibold`}>{l.staffName ?? 'Không rõ tên'}</th>
                  <td className={cell}>
                    {LEAVE_TYPE_LABELS[l.type]}
                    <span className="block text-[11px] text-[var(--text-muted)]">{l.isPaid ? 'Có lương' : 'Không lương'}</span>
                  </td>
                  <td className={`${cell} tabular-nums`}>
                    {vnDate(l.fromDate)} – {vnDate(l.toDate)}
                  </td>
                  <td className={cell}>{l.days}</td>
                  <td className={`${cell} max-w-[240px]`}>{l.reason}</td>
                  <td className={cell}>
                    <StatusBadge status={l.status} />
                    {l.reviewNote && <span className="block text-[11px] text-[var(--text-muted)]">{l.reviewNote}</span>}
                  </td>
                  <td className={cell}>{actionButton(l.status === 'Pending', `Xử lý đơn nghỉ của ${l.staffName}`, () => setReviewing({ kind: 'leave', item: l }))}</td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        )}
      </div>
      )}

      {show('swaps') && (
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <ArrowLeftRight size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
          Đổi ca
        </h2>
        {swaps.error && <Notice type="error" text={swaps.error} />}
        {(swaps.data ?? []).length === 0 ? (
          <Empty text="Chưa có yêu cầu đổi ca." />
        ) : (
          <TableCard label="Yêu cầu đổi ca">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={cell}>Người đổi</th>
                <th scope="col" className={cell}>Ca nhường</th>
                <th scope="col" className={cell}>Đồng nghiệp</th>
                <th scope="col" className={cell}>Ca nhận lại</th>
                <th scope="col" className={cell}>Trạng thái</th>
                <th scope="col" className={cell}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {pendingFirst(swaps.data!, (s) => s.status === 'Accepted', swapDate).map((s) => (
                <tr key={s.id}>
                  <th scope="row" className={`${cell} font-semibold`}>{s.requesterName ?? 'Không rõ tên'}</th>
                  <td className={cell}>{shiftText(s.requesterShift)}</td>
                  <td className={cell}>{s.colleagueName ?? 'Không rõ tên'}</td>
                  <td className={cell}>{s.colleagueShift ? shiftText(s.colleagueShift) : 'Nhường ca'}</td>
                  <td className={cell}>
                    <StatusBadge status={s.status} />
                  </td>
                  <td className={cell}>{actionButton(s.status === 'Accepted', `Xử lý đổi ca của ${s.requesterName}`, () => setReviewing({ kind: 'swap', item: s }))}</td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        )}
      </div>
      )}

      {reviewing && reviewing.kind === 'leave' && (
        <LeaveReviewDialog
          lotId={lotId}
          item={reviewing.item}
          onReview={(approve, note, replacements) => review(reviewing, approve, note, replacements)}
          onClose={() => setReviewing(null)}
        />
      )}

      {reviewing && reviewing.kind !== 'leave' && (
        <ReviewDialog
          title={reviewing.kind === 'overtime' ? 'Đơn làm thêm giờ' : 'Đổi ca'}
          summary={
            reviewing.kind === 'overtime' ? (
              <p>
                {reviewing.item.staffName} xin làm thêm {hours(reviewing.item.minutes)} ngày {vnDate(reviewing.item.workDate)}: {reviewing.item.reason}. Duyệt
                được trong giới hạn 40 giờ/tháng và 200 giờ/năm.
              </p>
            ) : (
              <p>
                {reviewing.item.requesterName} nhường {shiftText(reviewing.item.requesterShift)} cho {reviewing.item.colleagueName}
                {reviewing.item.colleagueShift ? ` và nhận ${shiftText(reviewing.item.colleagueShift)}` : ''}.
              </p>
            )
          }
          onReview={(approve, note) => review(reviewing, approve, note)}
          onClose={() => setReviewing(null)}
        />
      )}
    </section>
  );
};

export default RequestsTab;
