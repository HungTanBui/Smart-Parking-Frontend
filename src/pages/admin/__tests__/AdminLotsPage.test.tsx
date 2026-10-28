import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminLotsPage from '../AdminLotsPage';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { userService } from '@/services/api/user.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';

const lot = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  code: id.toUpperCase(),
  name,
  address: '1 Lê Lợi, Quận 1',
  status: 'Open',
  isActive: true,
  managerId: null,
  slots: { total: 40 },
  ...extra,
});

const page = (items: unknown[], totalCount = items.length, totalPages = 1, p = 1) => ({
  items,
  page: p,
  pageSize: 6,
  totalCount,
  totalPages,
});

const MANAGERS = [
  { userId: 'm-1', email: 'an@gmail.com', fullName: 'Nguyễn An', isActive: true },
  { userId: 'm-2', email: 'binh@gmail.com', fullName: 'Trần Bình', isActive: false },
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminLotsPage />
    </MemoryRouter>
  );

describe('AdminLotsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Admin', role: 'admin' });
    vi.spyOn(userService, 'getManagers').mockResolvedValue(MANAGERS);
  });

  it('lists every lot with its owner and the summary numbers', async () => {
    vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(
      page([lot('a', 'Bãi A', { managerId: 'm-1' }), lot('b', 'Bãi B', { isActive: false })]) as any
    );

    renderPage();

    const select = await screen.findByLabelText('Chủ bãi của Bãi A');
    expect(select).toHaveValue('m-1');
    expect(screen.getByLabelText('Chủ bãi của Bãi B')).toHaveValue('');
    expect(screen.getAllByRole('option', { name: 'Trần Bình (đã khóa)' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Chưa có chủ bãi').previousSibling).toHaveTextContent('1');
    expect(within(screen.getByText('Bãi B').closest('tr')!).getByRole('button', { name: 'Mở lại' })).toBeInTheDocument();
  });

  it('assigns a lot owner and reloads the list', async () => {
    const getLots = vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(page([lot('a', 'Bãi A')]) as any);
    const assign = vi.spyOn(parkingLotAdminService, 'assignManager').mockResolvedValue(lot('a', 'Bãi A', { managerId: 'm-1' }) as any);

    renderPage();
    fireEvent.change(await screen.findByLabelText('Chủ bãi của Bãi A'), { target: { value: 'm-1' } });

    await waitFor(() => expect(assign).toHaveBeenCalledWith('a', 'm-1'));
    expect(await screen.findByText('Đã giao "Bãi A" cho Nguyễn An.')).toBeInTheDocument();
    expect(getLots).toHaveBeenCalledTimes(2);
  });

  it('shows the backend message when the assignment is refused', async () => {
    vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(page([lot('a', 'Bãi A', { managerId: 'm-1' })]) as any);
    const assign = vi.spyOn(parkingLotAdminService, 'assignManager').mockRejectedValue(new ApiError('Không tìm thấy bãi đỗ.', 404));

    renderPage();
    fireEvent.change(await screen.findByLabelText('Chủ bãi của Bãi A'), { target: { value: '' } });

    await waitFor(() => expect(assign).toHaveBeenCalledWith('a', null));
    expect(await screen.findByText('Không tìm thấy bãi đỗ.')).toBeInTheDocument();
  });

  it('deactivates a lot after confirmation', async () => {
    vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(page([lot('a', 'Bãi A')]) as any);
    const deactivate = vi.spyOn(parkingLotAdminService, 'deactivateLot').mockResolvedValue(lot('a', 'Bãi A', { isActive: false }) as any);

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Ngừng hoạt động' }));
    const dialog = screen.getByRole('dialog', { name: 'Ngừng hoạt động bãi đỗ' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ngừng hoạt động' }));

    await waitFor(() => expect(deactivate).toHaveBeenCalledWith('a'));
    expect(await screen.findByText('Đã ngừng hoạt động "Bãi A".')).toBeInTheDocument();
  });

  it('still lists the lots when the manager list cannot be loaded', async () => {
    vi.mocked(userService.getManagers).mockRejectedValue(new ApiError('Bạn không có quyền.', 403));
    vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(page([lot('a', 'Bãi A')]) as any);

    renderPage();

    expect(await screen.findByText('Bãi A')).toBeInTheDocument();
    expect(await screen.findByText(/Bạn không có quyền\. Chưa giao được chủ bãi\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Chủ bãi của Bãi A')).toBeDisabled();
  });

  it('renders pagination footer with 6 lots per page and page navigation controls', async () => {
    vi.spyOn(parkingLotAdminService, 'getAdminLots').mockResolvedValue(
      page([lot('a', 'Bãi A'), lot('b', 'Bãi B')], 12, 2, 1) as any
    );

    renderPage();

    expect(await screen.findByText('Bãi A')).toBeInTheDocument();
    expect(screen.getByText(/Hiển thị/i)).toBeInTheDocument();
    expect(screen.getByText(/6 bãi đỗ \/ trang/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Phân trang bãi đỗ/i })).toBeInTheDocument();
  });
});
