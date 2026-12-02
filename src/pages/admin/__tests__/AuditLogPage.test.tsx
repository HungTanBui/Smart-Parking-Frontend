import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AuditLogPage from '../AuditLogPage';
import { useUserStore } from '@/stores/useUserStore';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import * as audit from '@/services/api/audit.service';
vi.mock('@/components/admin/AdminHeader', () => ({ default: () => null }));
vi.mock('@/services/api/audit.service', () => ({ listAuditLogs: vi.fn(), getAuditLog: vi.fn(), summarizeAuditLogs: vi.fn() }));
vi.mock('@/services/api/parking-lot.service', () => ({ ParkingLotService: { getMyLots: vi.fn() } }));
const list = vi.mocked(audit.listAuditLogs);
const summarize = vi.mocked(audit.summarizeAuditLogs);
const item = { id: 1, occurredAtUtc: '2026-01-01T00:00:00Z', actorUserId: 'actor12345', actorRole: 'admin', lotId: 'lot', module: 'parking' as const, action: 'lot.update', entityType: 'Lot', entityId: 'entity123', outcome: 'Success' as const, errorCode: null, reason: 'reason', ipAddress: '127.0.0.1', userAgent: 'agent', correlationId: 'correlation', changes: null };
beforeEach(() => { vi.resetAllMocks(); useUserStore.setState({ role: 'admin', isLoggedIn: false, accessToken: null }); list.mockResolvedValue({ items: [], nextBeforeId: null }); summarize.mockResolvedValue({ fromUtc: '', toUtc: '', total: 0, items: [] }); });
// CSV tests replace these URL statics; restore them so later files see the real ones.
const { createObjectURL, revokeObjectURL } = URL;
afterEach(() => { Object.assign(URL, { createObjectURL, revokeObjectURL }); });
describe('AuditLogPage', () => {
  it('shows identity and the empty state for admin', async () => { render(<AuditLogPage />); expect(screen.getByRole('button', { name: 'Tài khoản' })).toBeDefined(); expect(await screen.findByText('Chưa có thao tác nào trong khoảng thời gian này')).toBeDefined(); });
  it('requires a managed lot for manager requests', async () => { useUserStore.setState({ role: 'manager' }); vi.mocked(ParkingLotService.getMyLots).mockResolvedValue({ items: [{ id: 'lot', name: 'Bãi A' }] } as Awaited<ReturnType<typeof ParkingLotService.getMyLots>>); render(<AuditLogPage />); expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull(); await waitFor(() => expect(list).toHaveBeenCalled()); expect(list.mock.calls.every(([, filter]) => filter?.lotId === 'lot')).toBe(true); });
  it('loads details and appends the next page', async () => { list.mockResolvedValueOnce({ items: [item], nextBeforeId: 1 }).mockResolvedValueOnce({ items: [{ ...item, id: 2 }], nextBeforeId: null }); vi.mocked(audit.getAuditLog).mockResolvedValue({ ...item, changes: JSON.stringify({ before: { x: 1 }, after: { x: 2 } }) }); render(<AuditLogPage />); await screen.findByText('Lot entity12'); expect(screen.queryByText('127.0.0.1')).toBeNull(); fireEvent.click(screen.getByText('Lot entity12')); const detail = await screen.findByRole('dialog', { name: 'Chi tiết thao tác' }); expect(await within(detail).findByText('127.0.0.1')).toBeDefined(); expect(within(detail).getAllByText('x')).toHaveLength(2); expect(within(detail).getByText('1')).toBeDefined(); expect(within(detail).getByText('2')).toBeDefined(); expect(detail.textContent).not.toContain('{'); fireEvent.click(screen.getByText('Đóng')); fireEvent.click(screen.getByText('Tải thêm')); await waitFor(() => expect(screen.getAllByText('Lot entity12')).toHaveLength(2)); expect(list.mock.calls[1][1]?.beforeId).toBe(1); });
  it('retries after an error', async () => { list.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ items: [], nextBeforeId: null }); render(<AuditLogPage />); fireEvent.click(await screen.findByText('Thử lại')); expect(await screen.findByText('Chưa có thao tác nào trong khoảng thời gian này')).toBeDefined(); });
  it('picks the session tab and the gate filter for the gate group', async () => {
    render(<AuditLogPage />);
    await waitFor(() => expect(list).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: 'gate' } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('session', expect.objectContaining({ actionPrefix: 'gate.' })));
    expect(summarize).toHaveBeenLastCalledWith('session', expect.objectContaining({ actionPrefix: 'gate.' }));
    expect(screen.getByRole('button', { name: 'Phiên đỗ' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Bãi đỗ' }));
    expect((screen.getByLabelText('Nhóm sự kiện') as HTMLSelectElement).value).toBe('');
  });
  it('filters status changes in any tab', async () => {
    render(<AuditLogPage />);
    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: 'status' } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('identity', expect.objectContaining({ actionSuffix: '.status.change' })));
  });
  it('shows totals by outcome and the busiest actions', async () => {
    summarize.mockResolvedValue({ fromUtc: '', toUtc: '', total: 7, items: [{ action: 'gate.entry.open', outcome: 'Success', count: 4 }, { action: 'gate.entry.hold', outcome: 'Denied', count: 2 }, { action: 'gate.entry.open', outcome: 'Failed', count: 1 }] });
    render(<AuditLogPage />);
    const totals = await screen.findByRole('region', { name: 'Tổng hợp' });
    expect(totals.textContent).toContain('Tổng số sự kiện7');
    expect(totals.textContent).toContain('Thành công4');
    expect(totals.textContent).toContain('Bị chặn2');
    expect(totals.textContent).toContain('Lỗi1');
    expect(totals.textContent).toContain('Mở cổng vào tự động5');
  });
  it('drops totals that arrive after the filter changed', async () => {
    let resolveOld: ((value: Awaited<ReturnType<typeof audit.summarizeAuditLogs>>) => void) | undefined;
    summarize
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValue({ fromUtc: '', toUtc: '', total: 3, items: [{ action: 'gate.entry.open', outcome: 'Success', count: 3 }] });
    render(<AuditLogPage />);
    await waitFor(() => expect(summarize).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: 'gate' } });
    const totals = await screen.findByRole('region', { name: 'Tổng hợp' });
    await waitFor(() => expect(totals.textContent).toContain('Tổng số sự kiện3'));
    resolveOld?.({ fromUtc: '', toUtc: '', total: 99, items: [] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByRole('region', { name: 'Tổng hợp' }).textContent).toContain('Tổng số sự kiện3');
    expect(screen.getByRole('region', { name: 'Tổng hợp' }).textContent).not.toContain('99');
  });
  it('labels rows without a user as the system and keeps the page when totals fail', async () => {
    summarize.mockRejectedValue(new Error());
    list.mockResolvedValue({ items: [{ ...item, actorUserId: null, actorRole: null, action: 'payment.status.change' }], nextBeforeId: null });
    render(<AuditLogPage />);
    expect(await screen.findByText('Hệ thống')).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Đổi trạng thái thanh toán' })).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Tổng hợp' })).toBeNull();
  });
  it('exports the loaded rows as CSV with formulas neutralised', async () => {
    list.mockResolvedValue({ items: [{ ...item, reason: '=HYPERLINK("x")', entityId: '\t=1+1' }], nextBeforeId: null });
    const created: Blob[] = [];
    const createUrl = vi.fn((blob: Blob) => { created.push(blob); return 'blob:x'; });
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<AuditLogPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Xuất CSV/ }));
    expect(click).toHaveBeenCalled();
    const text = await created[0].text();
    expect(text).toContain('"Sửa thông tin bãi"');
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(text).toContain(`"'\t=1+1"`);
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:x'));
    click.mockRestore();
  });
  it('reads manager role from JWT, retries lot loading, and switches lots', async () => {
    const managerJwt = `header.${btoa(JSON.stringify({ role: 'manager' }))}.sig`;
    useUserStore.setState({ role: 'admin', isLoggedIn: true, accessToken: managerJwt });
    vi.mocked(ParkingLotService.getMyLots)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ items: [{ id: 'lot-1', name: 'Bãi 1' }, { id: 'lot-2', name: 'Bãi 2' }] } as Awaited<ReturnType<typeof ParkingLotService.getMyLots>>);

    render(<AuditLogPage />);
    expect(await screen.findByText('Không thể tải danh sách bãi')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(list).toHaveBeenLastCalledWith('parking', expect.objectContaining({ lotId: 'lot-1' })));
    fireEvent.change(screen.getByLabelText('Bãi đỗ'), { target: { value: 'lot-2' } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('parking', expect.objectContaining({ lotId: 'lot-2' })));
  });
  it('shows an empty-lot message when a manager has no managed lots', async () => {
    useUserStore.setState({ role: 'manager', isLoggedIn: true, accessToken: 'not-a-jwt' });
    vi.mocked(ParkingLotService.getMyLots).mockResolvedValue({ items: [] as { id: string; name: string }[] } as Awaited<ReturnType<typeof ParkingLotService.getMyLots>>);

    render(<AuditLogPage />);
    expect(await screen.findByText('Không có bãi đỗ được quản lý.')).toBeDefined();
    expect(list).not.toHaveBeenCalled();
  });
  it('applies and clears date, action, outcome, and lot filters', async () => {
    render(<AuditLogPage />);
    await waitFor(() => expect(list).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-01-31' } });
    fireEvent.change(screen.getByLabelText('Hành động'), { target: { value: 'lot.update' } });
    fireEvent.change(screen.getByLabelText('Kết quả'), { target: { value: 'Denied' } });
    fireEvent.change(screen.getByLabelText('Bãi đỗ'), { target: { value: 'lot-9' } });

    await waitFor(() => expect(list).toHaveBeenLastCalledWith('identity', expect.objectContaining({
      fromUtc: new Date('2026-01-01T00:00:00').toISOString(),
      toUtc: new Date('2026-01-31T23:59:59.999').toISOString(),
      action: 'lot.update',
      outcome: 'Denied',
      lotId: 'lot-9',
    })));

    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '' } });

    await waitFor(() => {
      const lastFilter = list.mock.calls.at(-1)?.[1];
      expect(lastFilter?.fromUtc).toBeUndefined();
      expect(lastFilter?.toUtc).toBeUndefined();
    });
  });
  it('switches to payment for the payment group and keeps compatible groups across tab clicks', async () => {
    render(<AuditLogPage />);
    await waitFor(() => expect(list).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: 'payment' } });
    await waitFor(() => expect(list.mock.calls.at(-1)?.[0]).toBe('payment'));
    expect(screen.getByRole('button', { name: 'Thanh toán' }).getAttribute('aria-current')).toBe('page');

    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: 'gate' } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('session', expect.objectContaining({ actionPrefix: 'gate.' })));

    // Re-selecting the module that owns the active group keeps the group filter intact.
    fireEvent.click(screen.getByRole('button', { name: 'Phiên đỗ' }));
    expect((screen.getByLabelText('Nhóm sự kiện') as HTMLSelectElement).value).toBe('gate');

    fireEvent.change(screen.getByLabelText('Nhóm sự kiện'), { target: { value: '' } });
    await waitFor(() => {
      const lastFilter = list.mock.calls.at(-1)?.[1];
      expect(lastFilter?.actionPrefix).toBeUndefined();
      expect(lastFilter?.actionSuffix).toBeUndefined();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Bãi đỗ' }));
    expect((screen.getByLabelText('Nhóm sự kiện') as HTMLSelectElement).value).toBe('');
  });
  it('shows a dash for empty summary actions and falls back on missing row fields', async () => {
    summarize
      .mockResolvedValueOnce({ fromUtc: '', toUtc: '', total: 0, items: [] })
      .mockResolvedValueOnce({ fromUtc: '', toUtc: '', total: 2, items: [{ action: 'custom.event', outcome: 'Success', count: 2 }] });
    list.mockResolvedValue({
      items: [{ ...item, actorUserId: 'actor12345', actorRole: null, action: 'custom.event', entityId: null, reason: null, ipAddress: null }],
      nextBeforeId: null,
    });

    render(<AuditLogPage />);
    const totals = await screen.findByRole('region', { name: 'Tổng hợp' });
    expect(totals.textContent).toContain('Nhiều nhất—');

    expect(await screen.findByRole('cell', { name: 'Người dùng actor123' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'custom.event' })).toBeDefined();
    expect(screen.getByRole('cell', { name: 'Lot —' })).toBeDefined();
    expect(screen.getAllByRole('cell', { name: '—' })).toHaveLength(1);

    // Switch module to exercise raw action code fallback in the summary list.
    fireEvent.click(screen.getByRole('button', { name: 'Bãi đỗ' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Tổng hợp' }).textContent).toContain('custom.event2'));
  });
  it('opens detail via keyboard, recovers from detail errors, and closes via Escape or backdrop', async () => {
    list.mockResolvedValue({ items: [item], nextBeforeId: null });
    let rejectDetail: ((reason?: unknown) => void) | undefined;
    vi.mocked(audit.getAuditLog)
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectDetail = reject; }))
      .mockResolvedValueOnce({ ...item, changes: JSON.stringify({ truncated: true }), userAgent: null, correlationId: null })
      .mockResolvedValueOnce({ ...item, changes: '{invalid-json' });

    render(<AuditLogPage />);
    const row = await screen.findByRole('button', { name: /Lot entity12/ });

    // Non-activation keys on the row do not open the detail drawer.
    fireEvent.keyDown(row, { key: 'Tab' });
    expect(screen.queryByRole('dialog', { name: 'Chi tiết thao tác' })).toBeNull();

    fireEvent.keyDown(row, { key: 'Enter' });
    const dialog = screen.getByRole('dialog', { name: 'Chi tiết thao tác' });
    expect(dialog.textContent).toContain('Đang tải...');

    rejectDetail?.(new Error('detail failed'));
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Dữ liệu quá lớn, đã lược bỏ')).toBeDefined();
    expect(screen.getByText('User agent: —')).toBeDefined();
    expect(screen.getByText('Correlation ID: —')).toBeDefined();

    // Clicking inside the dialog or pressing another key keeps it open; Escape closes it.
    fireEvent.click(dialog);
    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByRole('dialog', { name: 'Chi tiết thao tác' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Chi tiết thao tác' })).toBeNull();

    // Space activates the row too, and invalid JSON falls back to null snapshots.
    fireEvent.keyDown(row, { key: ' ' });
    await waitFor(() => expect(screen.getAllByText('Không có dữ liệu')).toHaveLength(2));
    fireEvent.click(screen.getByRole('dialog', { name: 'Chi tiết thao tác' }).parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Chi tiết thao tác' })).toBeNull();
  });
  it('exports null CSV fields safely and ignores late responses after unmount', async () => {
    list.mockResolvedValueOnce({
      items: [{ ...item, actorUserId: null, actorRole: null, action: 'custom.action', entityId: null, lotId: null, reason: null, ipAddress: null }],
      nextBeforeId: null,
    });
    const created: Blob[] = [];
    Object.assign(URL, { createObjectURL: vi.fn((blob: Blob) => { created.push(blob); return 'blob:null'; }), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const csvView = render(<AuditLogPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Xuất CSV/ }));
    const text = await created[0].text();
    expect(text).toContain('"","Hệ thống","custom.action","custom.action","Lot","","","Thành công","",""');
    click.mockRestore();
    csvView.unmount();

    // Unmounting before async calls settle prevents late state updates.
    render(<AuditLogPage />).unmount();

    let resolveLots: ((value: Awaited<ReturnType<typeof ParkingLotService.getMyLots>>) => void) | undefined;
    let rejectLots: ((reason?: unknown) => void) | undefined;
    vi.mocked(ParkingLotService.getMyLots)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveLots = resolve; }))
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectLots = reject; }));

    useUserStore.setState({ role: 'manager' });
    const managerResolved = render(<AuditLogPage />);
    managerResolved.unmount();
    resolveLots?.({ items: [{ id: 'lot-1', name: 'Bãi 1' }] } as Awaited<ReturnType<typeof ParkingLotService.getMyLots>>);

    const managerRejected = render(<AuditLogPage />);
    managerRejected.unmount();
    rejectLots?.(new Error('ignored'));

    let rejectList: ((reason?: unknown) => void) | undefined;
    let rejectSummary: ((reason?: unknown) => void) | undefined;
    useUserStore.setState({ role: 'admin' });
    list.mockImplementationOnce(() => new Promise((_, reject) => { rejectList = reject; }));
    summarize.mockImplementationOnce(() => new Promise((_, reject) => { rejectSummary = reject; }));

    const adminRejected = render(<AuditLogPage />);
    await waitFor(() => expect(rejectList).toBeDefined());
    await waitFor(() => expect(rejectSummary).toBeDefined());
    adminRejected.unmount();
    rejectList?.(new Error('ignored'));
    rejectSummary?.(new Error('ignored'));

    let resolveList: ((value: audit.AuditPage) => void) | undefined;
    let resolveSummary: ((value: audit.AuditSummary) => void) | undefined;
    list.mockImplementationOnce(() => new Promise((resolve) => { resolveList = resolve; }));
    summarize.mockImplementationOnce(() => new Promise((resolve) => { resolveSummary = resolve; }));

    const adminResolved = render(<AuditLogPage />);
    await waitFor(() => expect(resolveList).toBeDefined());
    await waitFor(() => expect(resolveSummary).toBeDefined());
    adminResolved.unmount();
    resolveList?.({ items: [], nextBeforeId: null });
    resolveSummary?.({ fromUtc: '', toUtc: '', total: 0, items: [] });
    await Promise.resolve();
    await Promise.resolve();
  });
});
