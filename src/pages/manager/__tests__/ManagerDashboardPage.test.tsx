import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerDashboardPage from '../ManagerDashboardPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import { sampleDashboard } from '@/components/manager/__tests__/fixtures';

const lots = (items: { id: string; name: string; isActive?: boolean }[]) => ({
  items: items.map((l) => ({ isActive: true, ...l })),
  page: 1,
  pageSize: 50,
  totalCount: items.length,
  totalPages: 1,
});

const renderPage = (url = '/manager') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ManagerDashboardPage />
    </MemoryRouter>
  );

describe('ManagerDashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
  });

  it('asks the owner to contact the admin when no lot is assigned', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard');

    renderPage();

    expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeInTheDocument();
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it('shows the KPIs, charts and floor table of the first lot for the last 7 days', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard').mockResolvedValue(sampleDashboard());

    renderPage();

    expect(await screen.findByText('1g 35p')).toBeInTheDocument();
    const [lotId, from, to] = getDashboard.mock.calls[0];
    expect(lotId).toBe('lot-1');
    expect((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000).toBe(6);

    expect(screen.getByText('Lượt vào').nextSibling).toHaveTextContent('12');
    expect(screen.getByText('Giờ cao điểm').nextSibling).toHaveTextContent('08h');
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo giờ trong ngày' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo ngày' })).toBeInTheDocument();
    expect(screen.getByText('Chờ thanh toán')).toBeInTheDocument();

    const row = screen.getByText('Tầng 2').closest('tr')!;
    expect(within(row).getByText('25%')).toBeInTheDocument();
    expect(within(row).getByText('Bảo trì')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /Sạc điện \(EV\): 1 \/ 2/ })).toBeInTheDocument();
  });

  it('reloads for another lot and another range', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard').mockImplementation(async (lotId) => ({ ...sampleDashboard(), lotId }));

    renderPage('/manager?lotId=lot-2');
    await waitFor(() => expect(getDashboard).toHaveBeenCalledWith('lot-2', expect.any(String), expect.any(String)));

    fireEvent.click(screen.getByRole('button', { name: '30 ngày' }));
    await waitFor(() => {
      const [, from, to] = getDashboard.mock.calls[getDashboard.mock.calls.length - 1];
      expect((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000).toBe(29);
    });

    fireEvent.change(screen.getByLabelText('Chọn bãi'), { target: { value: 'lot-1' } });
    await waitFor(() => expect(getDashboard).toHaveBeenLastCalledWith('lot-1', expect.any(String), expect.any(String)));
  });

  it('shows the backend message when the range is refused', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    vi.spyOn(ParkingLotService, 'getDashboard').mockRejectedValue(new ApiError('Khoảng thống kê tối đa 92 ngày.', 400));

    renderPage();

    expect(await screen.findByText('Khoảng thống kê tối đa 92 ngày.')).toBeInTheDocument();
  });
});
