import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useUserStore } from '@/stores/useUserStore';
import { makeLot } from '@/components/admin/__tests__/fixtures';

vi.mock('@/services/api/parking-lot.service', () => ({
  parkingLotAdminService: {
    getLots: vi.fn(),
    createLot: vi.fn(),
    updateLot: vi.fn(),
    changeStatus: vi.fn(),
    deactivateLot: vi.fn(),
    activateLot: vi.fn(),
  },
}));

import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import LotManagementPage from '../LotManagementPage';

const service = vi.mocked(parkingLotAdminService);

const page = (items = [makeLot(), makeLot({ id: 'lot-2', code: 'bai-da-nang', name: 'Bãi Đà Nẵng', status: 'Closed', isActive: false })]) => ({
  items,
  page: 1,
  pageSize: 10,
  totalCount: items.length,
  totalPages: 1,
});

const renderAs = (role: 'admin' | 'manager') => {
  useUserStore.setState({ role, isLoggedIn: true, userName: role === 'admin' ? 'Admin' : 'Quản lý' });
  return render(
    <MemoryRouter>
      <LotManagementPage />
    </MemoryRouter>
  );
};

describe('LotManagementPage', () => {
  beforeEach(() => {
    service.getLots.mockResolvedValue(page());
  });

  it('lists lots with status, availability and occupancy', async () => {
    renderAs('admin');

    expect(await screen.findByText('Bãi xe Nguyễn Huệ')).toBeInTheDocument();
    const row = screen.getByTestId('lot-row-bai-xe-nguyen-hue');
    expect(row).toHaveTextContent('Mở cửa');
    expect(row).toHaveTextContent('401');
    expect(row).toHaveTextContent('83');
    expect(row).toHaveTextContent('76,1%');
    expect(screen.getByTestId('lot-row-bai-da-nang')).toHaveTextContent('Đóng cửa');
    expect(screen.getByTestId('lot-row-bai-da-nang')).toHaveTextContent('Đã ngừng hoạt động');
    expect(service.getLots).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10, includeInactive: false }));
  });

  it('searches, filters by status and includes inactive lots (admin)', async () => {
    renderAs('admin');
    await screen.findByText('Bãi xe Nguyễn Huệ');

    fireEvent.change(screen.getByLabelText('Tìm theo tên hoặc địa chỉ'), { target: { value: 'nguyen hue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await waitFor(() => expect(service.getLots).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'nguyen hue', page: 1 })));

    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'Maintenance' } });
    await waitFor(() => expect(service.getLots).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Maintenance' })));

    fireEvent.click(screen.getByLabelText('Hiện cả bãi đã ngừng'));
    await waitFor(() => expect(service.getLots).toHaveBeenLastCalledWith(expect.objectContaining({ includeInactive: true })));
  });

  it('admin sees the write actions', async () => {
    renderAs('admin');
    await screen.findByText('Bãi xe Nguyễn Huệ');

    expect(screen.getByRole('button', { name: /Thêm bãi/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sửa Bãi xe Nguyễn Huệ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đổi trạng thái Bãi xe Nguyễn Huệ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ngừng hoạt động Bãi xe Nguyễn Huệ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hoạt động lại Bãi Đà Nẵng' })).toBeInTheDocument();
  });

  it('manager can view but sees no write buttons', async () => {
    renderAs('manager');
    await screen.findByText('Bãi xe Nguyễn Huệ');

    expect(screen.queryByRole('button', { name: /Thêm bãi/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sửa / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Đổi trạng thái/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ngừng hoạt động|Hoạt động lại/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Hiện cả bãi đã ngừng')).not.toBeInTheDocument();
    expect(screen.getByText(/chỉ Admin được thay đổi dữ liệu/)).toBeInTheDocument();
  });

  it('deactivates after confirmation and reloads', async () => {
    service.deactivateLot.mockResolvedValue(makeLot({ isActive: false }));
    renderAs('admin');
    await screen.findByText('Bãi xe Nguyễn Huệ');

    fireEvent.click(screen.getByRole('button', { name: 'Ngừng hoạt động Bãi xe Nguyễn Huệ' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ngừng hoạt động' }));

    await waitFor(() => expect(service.deactivateLot).toHaveBeenCalledWith('lot-seed'));
    expect(await screen.findByText('Đã ngừng hoạt động bãi "Bãi xe Nguyễn Huệ".')).toBeInTheDocument();
    await waitFor(() => expect(service.getLots).toHaveBeenCalledTimes(2));
  });

  it('shows the backend message when loading fails', async () => {
    const { ApiError } = await import('@/services/api/apiClient');
    service.getLots.mockRejectedValue(new ApiError('Không thể kết nối đến máy chủ Backend.'));
    renderAs('admin');

    expect(await screen.findByText('Không thể kết nối đến máy chủ Backend.')).toBeInTheDocument();
  });
});
