import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AuditLogPage from '../AuditLogPage';
import { useUserStore } from '@/stores/useUserStore';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import * as audit from '@/services/api/audit.service';
vi.mock('@/components/admin/AdminHeader', () => ({ default: () => null }));
vi.mock('@/services/api/audit.service', () => ({ listAuditLogs: vi.fn(), getAuditLog: vi.fn() }));
vi.mock('@/services/api/parking-lot.service', () => ({ ParkingLotService: { getMyLots: vi.fn() } }));
const list = vi.mocked(audit.listAuditLogs);
const item = { id: 1, occurredAtUtc: '2026-01-01T00:00:00Z', actorUserId: 'actor12345', actorRole: 'admin', lotId: 'lot', module: 'parking' as const, action: 'lot.update', entityType: 'Lot', entityId: 'entity123', outcome: 'Success' as const, errorCode: null, reason: 'reason', ipAddress: '127.0.0.1', userAgent: 'agent', correlationId: 'correlation', changes: null };
beforeEach(() => { vi.resetAllMocks(); useUserStore.setState({ role: 'admin', isLoggedIn: false, accessToken: null }); list.mockResolvedValue({ items: [], nextBeforeId: null }); });
describe('AuditLogPage', () => {
  it('shows identity and the empty state for admin', async () => { render(<AuditLogPage />); expect(screen.getByRole('button', { name: 'Tài khoản' })).toBeDefined(); expect(await screen.findByText('Chưa có thao tác nào trong khoảng thời gian này')).toBeDefined(); });
  it('requires a managed lot for manager requests', async () => { useUserStore.setState({ role: 'manager' }); vi.mocked(ParkingLotService.getMyLots).mockResolvedValue({ items: [{ id: 'lot', name: 'Bãi A' }] } as Awaited<ReturnType<typeof ParkingLotService.getMyLots>>); render(<AuditLogPage />); expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull(); await waitFor(() => expect(list).toHaveBeenCalled()); expect(list.mock.calls.every(([, filter]) => filter?.lotId === 'lot')).toBe(true); });
  it('loads details and appends the next page', async () => { list.mockResolvedValueOnce({ items: [item], nextBeforeId: 1 }).mockResolvedValueOnce({ items: [{ ...item, id: 2 }], nextBeforeId: null }); vi.mocked(audit.getAuditLog).mockResolvedValue({ ...item, changes: JSON.stringify({ before: { x: 1 }, after: { x: 2 } }) }); render(<AuditLogPage />); await screen.findByText('127.0.0.1'); fireEvent.click(screen.getByText('127.0.0.1')); expect(await screen.findByText(/"x": 1/)).toBeDefined(); expect(screen.getByText(/"x": 2/)).toBeDefined(); fireEvent.click(screen.getByText('Đóng')); fireEvent.click(screen.getByText('Tải thêm')); await waitFor(() => expect(screen.getAllByText('127.0.0.1')).toHaveLength(2)); expect(list.mock.calls[1][1]?.beforeId).toBe(1); });
  it('retries after an error', async () => { list.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ items: [], nextBeforeId: null }); render(<AuditLogPage />); fireEvent.click(await screen.findByText('Thử lại')); expect(await screen.findByText('Chưa có thao tác nào trong khoảng thời gian này')).toBeDefined(); });
});
