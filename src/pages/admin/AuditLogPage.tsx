import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, SecondaryButton, SelectInput, Spinner } from '@/components/admin/AdminUi';
import { ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { getAuditLog, listAuditLogs, summarizeAuditLogs, type AuditFilter, type AuditLogDto, type AuditModule, type AuditOutcome, type AuditSummary } from '@/services/api/audit.service';
import { describeChange } from './auditChangeText';

// Before/after snapshot as plain "label: value" lines instead of raw JSON.
function ChangeText({ value }: { value: unknown }) {
  const lines = describeChange(value);
  if (lines.length === 0) {
    return (
      <p className="p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-muted)]">
        Không có dữ liệu
      </p>
    );
  }
  return (
    <dl className="p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5">
      {lines.map((line, index) => (
        <div key={`${line.label}-${index}`} className="contents">
          <dt className="text-[var(--text-muted)]">{line.label}</dt>
          <dd className="font-medium tabular-nums break-all">{line.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const modules: [AuditModule, string][] = [
  ['identity', 'Tài khoản'],
  ['parking', 'Bãi đỗ'],
  ['session', 'Phiên đỗ'],
  ['payment', 'Thanh toán'],
  ['booking', 'Đặt chỗ'],
  ['workforce', 'Nhân sự'],
];

const actions: Record<string, string> = {
  'user.create': 'Tạo tài khoản',
  'user.role.change': 'Đổi vai trò',
  'user.status.change': 'Khoá/mở tài khoản',
  'user.deactivate': 'Xoá tài khoản',
  'lot.create': 'Tạo bãi',
  'lot.update': 'Sửa thông tin bãi',
  'lot.status.change': 'Đổi trạng thái bãi',
  'lot.manager.assign': 'Gán chủ bãi',
  'pricing.update': 'Sửa bảng giá',
  'policy.publish': 'Công bố chính sách',
  'policy.delete': 'Xoá chính sách',
  'structure.delete': 'Xoá tầng/khu/ô',
  'staff.assign': 'Phân công nhân viên',
  'staff.transfer': 'Chuyển nhân viên',
  'staff.revoke': 'Gỡ nhân viên',
  'access.denied': 'Truy cập bị chặn',
  'session.fee.override': 'Sửa phí khi xe ra',
  'payment.cash.record': 'Thu tiền mặt',
  'refund.cash.paid_out': 'Chi hoàn tiền mặt',
  'reservation.cancel_on_behalf': 'Huỷ đặt chỗ hộ khách',
  'attendance.edit': 'Sửa giờ công',
  'payroll.adjust': 'Điều chỉnh lương',
  'payroll.reopen': 'Mở lại kỳ lương',
  'payroll.mark_paid': 'Đánh dấu đã trả lương',
  'payroll.approve': 'Duyệt kỳ lương',
  'payroll.finalize': 'Chốt kỳ lương',
  'payment.wallet.auto_pay': 'Tự trừ ví khi xe ra',
  'session.status.change': 'Đổi trạng thái phiên đỗ',
  'reservation.status.change': 'Đổi trạng thái đặt chỗ',
  'subscription.status.change': 'Đổi trạng thái vé tháng',
  'subscription_order.status.change': 'Đổi trạng thái đơn vé tháng',
  'payment.status.change': 'Đổi trạng thái thanh toán',
  'wallet.status.change': 'Đổi trạng thái giao dịch ví',
  'gate.entry.open': 'Mở cổng vào tự động',
  'gate.entry.hold': 'Giữ xe ở cổng vào',
  'gate.entry.manual': 'Nhân viên cho xe vào',
  'gate.exit.open': 'Mở cổng ra',
};

// Groups map to server filters; payment and gate events live in one service each, so picking them also picks that tab.
type Group = '' | 'status' | 'payment' | 'gate';
const groups: [Group, string][] = [['', 'Tất cả'], ['status', 'Đổi trạng thái'], ['payment', 'Thanh toán'], ['gate', 'Mở cổng']];
const groupModule: Partial<Record<Group, AuditModule>> = { payment: 'payment', gate: 'session' };
const groupFilter = (group: Group): Pick<AuditFilter, 'actionPrefix' | 'actionSuffix'> =>
  group === 'status' ? { actionSuffix: '.status.change' } : group === 'gate' ? { actionPrefix: 'gate.' } : {};

// Leading = + - @ (or a tab / CR that spreadsheets strip first) would run as a formula when the file is opened.
const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

const outcomes: Record<AuditOutcome, string> = {
  Success: 'Thành công',
  Denied: 'Bị chặn',
  Failed: 'Lỗi',
};

const outcomeBadgeStyle = (outcome: AuditOutcome) => {
  switch (outcome) {
    case 'Success':
      return {
        className: 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]',
        icon: <CheckCircle2 size={12} aria-hidden="true" />,
      };
    case 'Denied':
      return {
        className: 'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)]',
        icon: <ShieldAlert size={12} aria-hidden="true" />,
      };
    case 'Failed':
      return {
        className: 'bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]',
        icon: <AlertCircle size={12} aria-hidden="true" />,
      };
  }
};

const dateInputClass =
  'block w-full px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-sm font-medium tabular-nums ' +
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] focus:outline-none focus:border-[var(--primary)]';

const filterInputClass =
  'block w-full px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-sm font-medium ' +
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]';

const short = (value: string | null) => (value ? value.slice(0, 8) : '—');

const actorLabel = (item: Pick<AuditLogDto, 'actorUserId' | 'actorRole'>) =>
  // Internal calls (e.g. cash taken at checkout) may name the person without a role.
  item.actorUserId ? `${item.actorRole || 'Người dùng'} ${short(item.actorUserId)}` : 'Hệ thống';

const formatTime = (value: string) => {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const dateValue = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
    const previous = document.title;
    document.title = 'Nhật ký thao tác – SPACEIN';
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (!manager) return;
    let active = true;
    ParkingLotService.getMyLots()
      .then((result) => {
        if (active) {
          setLots(result.items);
          setLotId(result.items[0]?.id ?? '');
        }
      })
      .catch(() => {
        if (active) setLotError('Không thể tải danh sách bãi');
      });
    return () => {
      active = false;
    };
  }, [manager, lotRetry]);

  const load = useCallback(
    async (beforeId?: number, isCurrent: () => boolean = () => true) => {
      if (manager && !lotId) return;
      setLoading(true);
      setError('');
      try {
        const filter: AuditFilter = {
          fromUtc: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
          toUtc: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
          lotId: lotId || undefined,
          action: action || undefined,
          outcome: (outcome || undefined) as AuditOutcome | undefined,
          ...groupFilter(group),
        };
        if (beforeId === undefined) {
          setSummary(null);
          void summarizeAuditLogs(module, filter)
            .then((result) => {
              if (isCurrent()) setSummary(result);
            })
            .catch(() => {
              if (isCurrent()) setSummary(null);
            });
        }
        const page = await listAuditLogs(module, { ...filter, beforeId });
        if (isCurrent()) {
          setItems((old) => (beforeId === undefined ? page.items : [...old, ...page.items]));
          setNext(page.nextBeforeId);
        }
      } catch {
        if (isCurrent()) setError('Không thể tải nhật ký');
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [module, from, to, lotId, action, outcome, group, manager]
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return load(undefined, () => active);
    });
    return () => {
      active = false;
    };
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const openDetail = async (item: AuditLogDto) => {
    setSelected(item);
    setDetailLoading(true);
    setDetailError('');
    try {
      setSelected(await getAuditLog(module, item.id));
    } catch {
      setDetailError('Không thể tải chi tiết');
    } finally {
      setDetailLoading(false);
    }
  };

  const pickGroup = (value: Group) => {
    setGroup(value);
    const target = groupModule[value];
    if (target) setModule(target);
  };

  const pickModule = (id: AuditModule) => {
    setModule(id);
    setGroup((g) => (groupModule[g] && groupModule[g] !== id ? '' : g));
  };

  const exportCsv = () => {
    const header = ['Thời gian', 'Vai trò', 'Người thực hiện', 'Hành động', 'Mã hành động', 'Đối tượng', 'Mã đối tượng', 'Bãi đỗ', 'Kết quả', 'Lý do', 'IP'];
    const rows = items.map((item) => [
      formatTime(item.occurredAtUtc),
      item.actorRole,
      item.actorUserId ?? 'Hệ thống',
      actions[item.action] || item.action,
      item.action,
      item.entityType,
      item.entityId,
      item.lotId,
      outcomes[item.outcome],
      item.reason,
      item.ipAddress,
    ]);
    // The BOM lets spreadsheet apps read the Vietnamese text as UTF-8.
    const blob = new Blob(['\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nhat-ky-${module}-${from}-${to}.csv`;
    link.click();
    // Revoking in the same tick can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const countBy = (value: AuditOutcome) => summary?.items.filter((x) => x.outcome === value).reduce((sum, x) => sum + x.count, 0) ?? 0;
  const topActions = summary
    ? Object.entries(summary.items.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.action]: (acc[x.action] ?? 0) + x.count }), {}))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    : [];

  let changes: { before?: unknown; after?: unknown; truncated?: boolean } | null = null;
  try {
    changes = selected?.changes ? JSON.parse(selected.changes) : null;
  } catch {
    changes = null;
  }

  const showLotFilter = !manager || lots.length > 1;
  const activeLot = lots.find((l) => l.id === lotId) ?? lots[0];

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="audit-logs" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<ScrollText size={20} />}
          title="Nhật ký thao tác"
          subtitle={
            manager
              ? 'Theo dõi thay đổi cấu hình, bảng giá, chính sách, nhân sự, trạng thái phiên đỗ, thanh toán và mở cổng tại bãi.'
              : 'Theo dõi toàn bộ lịch sử thao tác quản trị và vận hành trên hệ thống.'
          }
          actions={
            <>
              {manager && lots.length === 1 && activeLot && <ManagerLotBadge name={activeLot.name} />}
              <SecondaryButton onClick={() => void load()} disabled={loading}>
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                Làm mới
              </SecondaryButton>
            </>
          }
        />

        <nav
          aria-label="Phân hệ"
          className="flex items-center gap-1 overflow-x-auto p-1.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs"
        >
          {modules
            .filter(([id]) => !manager || id !== 'identity')
            .map(([id, label]) => {
              const active = module === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => pickModule(id)}
                  className={`px-3.5 py-2 rounded-xl text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-semibold'
                  }`}
                >
                  {label}
                </button>
              );
            })}
        </nav>

        <Card className="p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)]">
            <SlidersHorizontal size={14} className="text-[var(--primary)]" aria-hidden="true" />
            <span>Bộ lọc</span>
          </div>
          <div className={`grid gap-3 sm:grid-cols-2 ${showLotFilter ? 'lg:grid-cols-6' : 'lg:grid-cols-5'}`}>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span>Nhóm sự kiện</span>
              <SelectInput value={group} onChange={(e) => pickGroup(e.target.value as Group)}>
                {groups.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span>Từ ngày</span>
              <input aria-label="Từ ngày" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateInputClass} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span>Đến ngày</span>
              <input aria-label="Đến ngày" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={dateInputClass} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span>Hành động</span>
              <SelectInput value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="">Tất cả</option>
                {Object.entries(actions).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span>Kết quả</span>
              <SelectInput value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="">Tất cả</option>
                {Object.entries(outcomes).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </label>
            {showLotFilter && (
              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-muted)]">
                <span>Bãi đỗ</span>
                {manager ? (
                  <SelectInput value={lotId} onChange={(e) => setLotId(e.target.value)}>
                    {lots.map((lot) => (
                      <option key={lot.id} value={lot.id}>
                        {lot.name}
                      </option>
                    ))}
                  </SelectInput>
                ) : (
                  <input value={lotId} onChange={(e) => setLotId(e.target.value)} placeholder="ID bãi đỗ" className={filterInputClass} />
                )}
              </label>
            )}
          </div>
        </Card>

        {summary && (
          <section aria-label="Tổng hợp" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {([['Tổng số sự kiện', summary.total], ['Thành công', countBy('Success')], ['Bị chặn', countBy('Denied')], ['Lỗi', countBy('Failed')]] as const).map(([label, value]) => (
              <Card key={label} className="p-4">
                <p className="text-xs font-semibold text-[var(--text-muted)]">{label}</p>
                <p className="text-2xl font-bold tabular-nums text-[var(--text-main)]">{value.toLocaleString('vi-VN')}</p>
              </Card>
            ))}
            <Card className="p-4">
              <p className="text-xs font-semibold text-[var(--text-muted)]">Nhiều nhất</p>
              {topActions.length === 0 ? (
                <p>—</p>
              ) : (
                <ul className="text-xs mt-1 space-y-0.5">
                  {topActions.map(([code, count]) => (
                    <li key={code} className="flex justify-between gap-2">
                      <span>{actions[code] || code}</span>
                      <span className="tabular-nums font-bold">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        )}

        {lotError && (
          <div className="flex flex-wrap items-center gap-2">
            <Notice type="error" text={lotError} />
            <SecondaryButton
              onClick={() => {
                setLotError('');
                setLotRetry((n) => n + 1);
              }}
            >
              Thử lại
            </SecondaryButton>
          </div>
        )}

        {manager && !lotId && !lotError && (
          <Card className="p-12 border-dashed text-center text-sm text-[var(--text-muted)]">
            Không có bãi đỗ được quản lý.
          </Card>
        )}

        {error && (
          <div className="flex flex-wrap items-center gap-2">
            <Notice type="error" text={error} />
            <SecondaryButton onClick={() => void load()}>Thử lại</SecondaryButton>
          </div>
        )}

        {loading && items.length === 0 && (
          <Card className="p-6" aria-live="polite">
            <div role="status">
              <Spinner text="Đang tải..." />
            </div>
          </Card>
        )}

        {!loading && !error && (!manager || lotId) && items.length === 0 && (
          <Card className="p-12 sm:p-16 border-dashed text-center flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
            <ScrollText size={32} className="opacity-40" aria-hidden="true" />
            <p className="text-sm font-semibold">Chưa có thao tác nào trong khoảng thời gian này</p>
          </Card>
        )}

        {items.length > 0 && (
          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-main)] flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)] tabular-nums">
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                  {items.length} bản ghi
                </span>
              </span>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-[var(--text-muted)]">Bấm vào dòng để xem chi tiết</span>
                <SecondaryButton onClick={exportCsv}>
                  <Download size={14} aria-hidden="true" />
                  Xuất CSV ({items.length} dòng đã tải)
                </SecondaryButton>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] text-[11px] font-bold uppercase tracking-wider">
                    {['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Kết quả', 'Lý do'].map((heading) => (
                      <th key={heading} scope="col" className="py-3.5 px-4 whitespace-nowrap">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {items.map((item) => {
                    const badge = outcomeBadgeStyle(item.outcome);
                    return (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        role="button"
                        onClick={() => void openDetail(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void openDetail(item);
                          }
                        }}
                        className="cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums font-medium">{formatTime(item.occurredAtUtc)}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          {actorLabel(item)}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[var(--text-main)]">{actions[item.action] || item.action}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                          {item.entityType} {short(item.entityId)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}>
                            {badge.icon}
                            {outcomes[item.outcome]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-muted)]">{item.reason || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {next !== null && (
              <div className="px-5 py-3.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 flex justify-center">
                <SecondaryButton disabled={loading} onClick={() => void load(next)}>
                  Tải thêm
                </SecondaryButton>
              </div>
            )}
          </Card>
        )}

        {selected && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end" onClick={() => setSelected(null)}>
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Chi tiết thao tác"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl h-full overflow-y-auto bg-[var(--bg-surface)] border-l border-[var(--border-main)] shadow-2xl flex flex-col font-['Be_Vietnam_Pro',sans-serif]"
            >
              <div className="sticky top-0 z-10 px-6 py-4 border-b border-[var(--border-main)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0" aria-hidden="true">
                    <ScrollText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)] truncate">Chi tiết thao tác</h2>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">{formatTime(selected.occurredAtUtc)}</p>
                  </div>
                </div>
                <SecondaryButton onClick={() => setSelected(null)}>
                  <X size={14} aria-hidden="true" />
                  Đóng
                </SecondaryButton>
              </div>

              <div className="p-6 flex-1 space-y-4">
                {detailLoading ? (
                  <Spinner text="Đang tải..." />
                ) : detailError ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Notice type="error" text={detailError} />
                    <SecondaryButton onClick={() => void openDetail(selected)}>Thử lại</SecondaryButton>
                  </div>
                ) : (
                  <>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 text-xs">
                      <div>
                        <dt className="text-[var(--text-muted)]">Hành động</dt>
                        <dd className="font-bold text-[var(--text-main)] mt-0.5">{actions[selected.action] || selected.action}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Kết quả</dt>
                        <dd className="mt-0.5 font-bold">{outcomes[selected.outcome]}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Người thực hiện</dt>
                        <dd className="font-medium tabular-nums mt-0.5">{actorLabel(selected)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Đối tượng</dt>
                        <dd className="font-medium tabular-nums mt-0.5">{selected.entityType} {short(selected.entityId)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Địa chỉ IP</dt>
                        <dd className="font-medium tabular-nums mt-0.5">{selected.ipAddress || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Lý do</dt>
                        <dd className="font-medium mt-0.5">{selected.reason || '—'}</dd>
                      </div>
                    </dl>

                    {changes?.truncated ? (
                      <div className="p-3.5 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-xs font-medium text-[var(--status-res-text)]">
                        Dữ liệu quá lớn, đã lược bỏ
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {(['before', 'after'] as const).map((key) => (
                          <div key={key} className="space-y-1.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                              {key === 'before' ? 'Trước' : 'Sau'}
                            </h3>
                            <ChangeText value={changes?.[key]} />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-3 border-t border-[var(--border-main)] space-y-1 text-xs text-[var(--text-muted)] break-all tabular-nums">
                      <p>User agent: {selected.userAgent || '—'}</p>
                      <p>Correlation ID: {selected.correlationId || '—'}</p>
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
