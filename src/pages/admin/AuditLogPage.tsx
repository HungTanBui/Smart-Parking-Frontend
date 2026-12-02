import { useCallback, useEffect, useState } from 'react';
import AdminHeader from '@/components/admin/AdminHeader';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { getAuditLog, listAuditLogs, summarizeAuditLogs, type AuditFilter, type AuditLogDto, type AuditModule, type AuditOutcome, type AuditSummary } from '@/services/api/audit.service';

const modules: [AuditModule, string][] = [['identity', 'Tài khoản'], ['parking', 'Bãi đỗ'], ['session', 'Phiên đỗ'], ['payment', 'Thanh toán'], ['booking', 'Đặt chỗ'], ['workforce', 'Nhân sự']];
const actions: Record<string, string> = {
  'user.create': 'Tạo tài khoản', 'user.role.change': 'Đổi vai trò', 'user.status.change': 'Khoá/mở tài khoản', 'user.deactivate': 'Xoá tài khoản',
  'lot.create': 'Tạo bãi', 'lot.update': 'Sửa thông tin bãi', 'lot.status.change': 'Đổi trạng thái bãi', 'lot.manager.assign': 'Gán chủ bãi',
  'pricing.update': 'Sửa bảng giá', 'policy.publish': 'Công bố chính sách', 'policy.delete': 'Xoá chính sách', 'structure.delete': 'Xoá tầng/khu/ô',
  'staff.assign': 'Phân công nhân viên', 'staff.transfer': 'Chuyển nhân viên', 'staff.revoke': 'Gỡ nhân viên', 'access.denied': 'Truy cập bị chặn',
  'session.fee.override': 'Sửa phí khi xe ra', 'payment.cash.record': 'Thu tiền mặt',
  'refund.cash.paid_out': 'Chi hoàn tiền mặt', 'reservation.cancel_on_behalf': 'Huỷ đặt chỗ hộ khách', 'attendance.edit': 'Sửa giờ công',
  'payroll.adjust': 'Điều chỉnh lương', 'payroll.reopen': 'Mở lại kỳ lương', 'payroll.mark_paid': 'Đánh dấu đã trả lương', 'payroll.approve': 'Duyệt kỳ lương', 'payroll.finalize': 'Chốt kỳ lương',
  'payment.wallet.auto_pay': 'Tự trừ ví khi xe ra',
  'session.status.change': 'Đổi trạng thái phiên đỗ', 'reservation.status.change': 'Đổi trạng thái đặt chỗ', 'subscription.status.change': 'Đổi trạng thái vé tháng', 'subscription_order.status.change': 'Đổi trạng thái đơn vé tháng',
  'payment.status.change': 'Đổi trạng thái thanh toán', 'wallet.status.change': 'Đổi trạng thái giao dịch ví',
  'gate.entry.open': 'Mở cổng vào tự động', 'gate.entry.hold': 'Giữ xe ở cổng vào', 'gate.entry.manual': 'Nhân viên cho xe vào', 'gate.exit.open': 'Mở cổng ra',
};
// Groups map to server filters; payment and gate events live in one service each, so picking them also picks that tab.
type Group = '' | 'status' | 'payment' | 'gate';
const groups: [Group, string][] = [['', 'Tất cả'], ['status', 'Đổi trạng thái'], ['payment', 'Thanh toán'], ['gate', 'Mở cổng']];
const groupModule: Partial<Record<Group, AuditModule>> = { payment: 'payment', gate: 'session' };
const groupFilter = (group: Group): Pick<AuditFilter, 'actionPrefix' | 'actionSuffix'> => group === 'status' ? { actionSuffix: '.status.change' } : group === 'gate' ? { actionPrefix: 'gate.' } : {};
// Leading = + - @ (or a tab / CR that spreadsheets strip first) would run as a formula when the file is opened.
const csvCell = (value: unknown) => { const text = value === null || value === undefined ? '' : String(value); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; };
const outcomes: Record<AuditOutcome, string> = { Success: 'Thành công', Denied: 'Bị chặn', Failed: 'Lỗi' };
const inputClass = 'rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2 focus-visible:outline-2 focus-visible:outline-[var(--primary)]';
const short = (value: string | null) => value ? value.slice(0, 8) : '—';
const formatTime = (value: string) => { const d = new Date(value); const pad = (n: number) => String(n).padStart(2, '0'); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const dateValue = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function AuditLogPage() {
  const { role, accessToken, isLoggedIn } = useUserStore();
  const manager = (isLoggedIn ? extractRoleFromJwt(accessToken) ?? role : role) === 'manager';
  const [module, setModule] = useState<AuditModule>(manager ? 'parking' : 'identity');
  const [lots, setLots] = useState<{ id: string; name: string }[]>([]);
  const [lotId, setLotId] = useState('');
  const [from, setFrom] = useState(() => dateValue(-7));
  const [to, setTo] = useState(() => dateValue(0));
  const [action, setAction] = useState('');
  const [outcome, setOutcome] = useState('');
  const [group, setGroup] = useState<Group>('');
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [items, setItems] = useState<AuditLogDto[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lotError, setLotError] = useState('');
  const [lotRetry, setLotRetry] = useState(0);
  const [selected, setSelected] = useState<AuditLogDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  useEffect(() => {
    if (!manager) return;
    let active = true;
    ParkingLotService.getMyLots().then((result) => { if (active) { setLots(result.items); setLotId(result.items[0]?.id ?? ''); } }).catch(() => { if (active) setLotError('Không thể tải danh sách bãi'); });
    return () => { active = false; };
  }, [manager, lotRetry]);
  const load = useCallback(async (beforeId?: number, isCurrent: () => boolean = () => true) => {
    if (manager && !lotId) return;
    setLoading(true); setError('');
    try {
      const filter: AuditFilter = { fromUtc: from ? new Date(`${from}T00:00:00`).toISOString() : undefined, toUtc: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined, lotId: lotId || undefined, action: action || undefined, outcome: (outcome || undefined) as AuditOutcome | undefined, ...groupFilter(group) };
      if (beforeId === undefined) { setSummary(null); void summarizeAuditLogs(module, filter).then((result) => { if (isCurrent()) setSummary(result); }).catch(() => { if (isCurrent()) setSummary(null); }); }
      const page = await listAuditLogs(module, { ...filter, beforeId });
      if (isCurrent()) { setItems((old) => beforeId === undefined ? page.items : [...old, ...page.items]); setNext(page.nextBeforeId); }
    } catch { if (isCurrent()) setError('Không thể tải nhật ký'); } finally { if (isCurrent()) setLoading(false); }
  }, [module, from, to, lotId, action, outcome, group, manager]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) return load(undefined, () => active); }); return () => { active = false; }; }, [load]);
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);
  const openDetail = async (item: AuditLogDto) => {
    setSelected(item); setDetailLoading(true); setDetailError('');
    try { setSelected(await getAuditLog(module, item.id)); } catch { setDetailError('Không thể tải chi tiết'); } finally { setDetailLoading(false); }
  };
  const pickGroup = (value: Group) => { setGroup(value); const target = groupModule[value]; if (target) setModule(target); };
  const pickModule = (id: AuditModule) => { setModule(id); setGroup((g) => groupModule[g] && groupModule[g] !== id ? '' : g); };
  const exportCsv = () => {
    const header = ['Thời gian', 'Vai trò', 'Người thực hiện', 'Hành động', 'Mã hành động', 'Đối tượng', 'Mã đối tượng', 'Bãi đỗ', 'Kết quả', 'Lý do', 'IP'];
    const rows = items.map((item) => [formatTime(item.occurredAtUtc), item.actorRole, item.actorUserId ?? 'Hệ thống', actions[item.action] || item.action, item.action, item.entityType, item.entityId, item.lotId, outcomes[item.outcome], item.reason, item.ipAddress]);
    // The BOM lets spreadsheet apps read the Vietnamese text as UTF-8.
    const blob = new Blob(['\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `nhat-ky-${module}-${from}-${to}.csv`; link.click();
    // Revoking in the same tick can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const countBy = (value: AuditOutcome) => summary?.items.filter((x) => x.outcome === value).reduce((sum, x) => sum + x.count, 0) ?? 0;
  const topActions = summary ? Object.entries(summary.items.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.action]: (acc[x.action] ?? 0) + x.count }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5) : [];
  let changes: { before?: unknown; after?: unknown; truncated?: boolean } | null = null;
  try { changes = selected?.changes ? JSON.parse(selected.changes) : null; } catch { changes = null; }
  return <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)]"><AdminHeader activeTab="audit-logs" /><main className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8 space-y-6">
    <h1 className="text-2xl font-bold">Nhật ký thao tác</h1>
    <nav aria-label="Phân hệ" className="flex gap-2 overflow-x-auto">{modules.filter(([id]) => !manager || id !== 'identity').map(([id, label]) => <button key={id} type="button" aria-current={module === id ? 'page' : undefined} onClick={() => pickModule(id)} className={`${inputClass} whitespace-nowrap ${module === id ? 'text-[var(--primary)] border-[var(--primary)]' : ''}`}>{label}</button>)}</nav>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <label>Nhóm sự kiện<select value={group} onChange={(e) => pickGroup(e.target.value as Group)} className={`${inputClass} block w-full`}>{groups.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <label>Từ ngày<input aria-label="Từ ngày" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} block w-full`} /></label>
      <label>Đến ngày<input aria-label="Đến ngày" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputClass} block w-full`} /></label>
      <label>Hành động<select value={action} onChange={(e) => setAction(e.target.value)} className={`${inputClass} block w-full`}><option value="">Tất cả</option>{Object.entries(actions).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <label>Kết quả<select value={outcome} onChange={(e) => setOutcome(e.target.value)} className={`${inputClass} block w-full`}><option value="">Tất cả</option>{Object.entries(outcomes).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <label>Bãi đỗ{manager ? <select value={lotId} onChange={(e) => setLotId(e.target.value)} className={`${inputClass} block w-full`}>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</select> : <input value={lotId} onChange={(e) => setLotId(e.target.value)} placeholder="ID bãi đỗ" className={`${inputClass} block w-full`} />}</label>
    </div>
    {summary && <section aria-label="Tổng hợp" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {([['Tổng số sự kiện', summary.total], ['Thành công', countBy('Success')], ['Bị chặn', countBy('Denied')], ['Lỗi', countBy('Failed')]] as const).map(([label, value]) => <div key={label} className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4"><p className="text-sm text-[var(--text-muted)]">{label}</p><p className="text-2xl font-bold tabular-nums">{value.toLocaleString('vi-VN')}</p></div>)}
      <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4"><p className="text-sm text-[var(--text-muted)]">Nhiều nhất</p>{topActions.length === 0 ? <p>—</p> : <ul className="text-sm">{topActions.map(([code, count]) => <li key={code} className="flex justify-between gap-2"><span>{actions[code] || code}</span><span className="tabular-nums">{count}</span></li>)}</ul>}</div>
    </section>}
    {lotError && <p role="alert">{lotError} <button onClick={() => { setLotError(''); setLotRetry((n) => n + 1); }} className="text-[var(--primary)]">Thử lại</button></p>}
    {manager && !lotId && !lotError && <p>Không có bãi đỗ được quản lý.</p>}
    {error && <p role="alert">{error} <button onClick={() => void load()} className="text-[var(--primary)]">Thử lại</button></p>}
    {loading && <p role="status">Đang tải...</p>}
    {!loading && !error && (!manager || lotId) && items.length === 0 && <p>Chưa có thao tác nào trong khoảng thời gian này</p>}
    {items.length > 0 && <div className="overflow-x-auto rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)]"><table className="w-full text-sm text-left"><thead><tr>{['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Kết quả', 'Lý do', 'IP'].map((heading) => <th key={heading} className="p-3 whitespace-nowrap">{heading}</th>)}</tr></thead><tbody>{items.map((item) => <tr key={item.id} tabIndex={0} role="button" onClick={() => void openDetail(item)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void openDetail(item); } }} className="border-t border-[var(--border-main)] cursor-pointer hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"><td className="p-3 whitespace-nowrap tabular-nums">{formatTime(item.occurredAtUtc)}</td><td className="p-3">{item.actorUserId ? `${item.actorRole || '—'} ${short(item.actorUserId)}` : 'Hệ thống'}</td><td className="p-3">{actions[item.action] || item.action}</td><td className="p-3">{item.entityType} {short(item.entityId)}</td><td className="p-3"><span className="rounded-full border border-[var(--border-main)] px-2 py-1">{outcomes[item.outcome]}</span></td><td className="p-3">{item.reason || '—'}</td><td className="p-3">{item.ipAddress || '—'}</td></tr>)}</tbody></table></div>}
    <div className="flex flex-wrap gap-2">{next !== null && <button disabled={loading} onClick={() => void load(next)} className={inputClass}>Tải thêm</button>}{items.length > 0 && <button type="button" onClick={exportCsv} className={inputClass}>Xuất CSV ({items.length} dòng đã tải)</button>}</div>
    {selected && <div className="fixed inset-0 z-50 bg-black/60 flex justify-end" onClick={() => setSelected(null)}><section role="dialog" aria-modal="true" aria-label="Chi tiết thao tác" onClick={(e) => e.stopPropagation()} className="w-full max-w-xl overflow-y-auto bg-[var(--bg-surface)] p-6 space-y-4"><div className="flex justify-between"><h2 className="text-xl font-bold">Chi tiết thao tác</h2><button onClick={() => setSelected(null)} className={inputClass}>Đóng</button></div>{detailLoading ? <p>Đang tải...</p> : detailError ? <p role="alert">{detailError} <button onClick={() => void openDetail(selected)}>Thử lại</button></p> : <>{changes?.truncated ? <p>Dữ liệu quá lớn, đã lược bỏ</p> : <>{(['before', 'after'] as const).map((key) => <div key={key}><h3 className="font-bold">{key === 'before' ? 'Trước' : 'Sau'}</h3><pre className="overflow-x-auto whitespace-pre-wrap font-sans">{JSON.stringify(changes?.[key] ?? null, null, 2)}</pre></div>)}</>}<p>User agent: {selected.userAgent || '—'}</p><p>Correlation ID: {selected.correlationId || '—'}</p></>}</section></div>}
  </main></div>;
}
