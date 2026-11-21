import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { signalrMocks, signalrCallbacks } = vi.hoisted(() => {
  const signalrCallbacks = {
    slot: new Set<(slot: any) => void>(),
    batch: new Set<(lotId: string, floorId: string, slots: any[]) => void>(),
    capacity: new Set<(floorId: string, availableCount: number, totalCount: number) => void>(),
    layout: new Set<(lotId: string, floorId: string) => void>(),
    dashboard: new Set<(lotId: string, reason: string) => void>(),
    reconnect: new Set<() => void>(),
  };

  const signalrMocks = {
    startConnection: vi.fn().mockResolvedValue({ state: 'Connected' }),
    isConnected: vi.fn().mockReturnValue(true),
    joinLotGroup: vi.fn().mockResolvedValue(undefined),
    leaveLotGroup: vi.fn().mockResolvedValue(undefined),
    onSlotStatusChanged: vi.fn((cb: any) => {
      signalrCallbacks.slot.add(cb);
      return () => signalrCallbacks.slot.delete(cb);
    }),
    onSlotsBatchUpdated: vi.fn((cb: any) => {
      signalrCallbacks.batch.add(cb);
      return () => signalrCallbacks.batch.delete(cb);
    }),
    onFloorCapacityChanged: vi.fn((cb: any) => {
      signalrCallbacks.capacity.add(cb);
      return () => signalrCallbacks.capacity.delete(cb);
    }),
    onFloorLayoutUpdated: vi.fn((cb: any) => {
      signalrCallbacks.layout.add(cb);
      return () => signalrCallbacks.layout.delete(cb);
    }),
    onDashboardUpdated: vi.fn((cb: any) => {
      signalrCallbacks.dashboard.add(cb);
      return () => signalrCallbacks.dashboard.delete(cb);
    }),
    onReconnected: vi.fn((cb: any) => {
      signalrCallbacks.reconnect.add(cb);
      return () => signalrCallbacks.reconnect.delete(cb);
    }),
  };

  return { signalrMocks, signalrCallbacks };
});

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: signalrMocks,
}));

import ManagerDashboardPage from '../ManagerDashboardPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import { sampleDashboard, sampleRevenue } from '@/components/manager/__tests__/fixtures';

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
    vi.clearAllMocks();
    Object.values(signalrCallbacks).forEach((set) => set.clear());
    signalrMocks.startConnection.mockResolvedValue({ state: 'Connected' });
    signalrMocks.isConnected.mockReturnValue(true);
    signalrMocks.joinLotGroup.mockResolvedValue(undefined);
    signalrMocks.leaveLotGroup.mockResolvedValue(undefined);
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
  });

  it('asks the owner to contact the admin when no lot is assigned', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard');

    renderPage();

    expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeInTheDocument();
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it('shows inline peak/avg boxes, in/out charts, status row, revenue, methods, and mini pricing without top 6 KPI boxes', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard').mockResolvedValue(sampleDashboard());

    renderPage();

    expect(await screen.findByText('1g 35p')).toBeInTheDocument();
    const [lotId, from, to] = getDashboard.mock.calls[0];
    expect(lotId).toBe('lot-1');
    expect((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000).toBe(6);

    // 6 top KPI card labels removed from top bar; Tổng chỗ only exists nowhere as standalone KPI
    expect(screen.queryByText('Tổng chỗ')).not.toBeInTheDocument();

    // Filter presets ("Hôm nay" removed; "7 ngày", "30 ngày", "Chọn tháng" placed directly inside Lưu lượng vào / ra)
    expect(screen.queryByRole('button', { name: 'Hôm nay' })).not.toBeInTheDocument();
    const flowCard = screen.getByRole('heading', { name: 'Lưu lượng vào / ra' }).closest('div.rounded-2xl') as HTMLElement;
    expect(within(flowCard).getByRole('button', { name: '7 ngày' })).toBeInTheDocument();
    expect(within(flowCard).getByRole('button', { name: '30 ngày' })).toBeInTheDocument();
    expect(within(flowCard).getByRole('button', { name: 'Chọn tháng' })).toBeInTheDocument();

    // Remaining 2 stat boxes are inline inside Lưu lượng vào / ra panel
    expect(screen.getByText('Giờ cao điểm').nextSibling).toHaveTextContent('08h');
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo giờ trong ngày' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo ngày' })).toBeInTheDocument();

    // Lot status row (Donut + Floor + Slot types)
    const row = screen.getByText('Tầng 2').closest('tr')!;
    expect(within(row).getByText('25%')).toBeInTheDocument();
    expect(within(row).getByText('Bảo trì')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /Sạc điện \(EV\): 1 \/ 2/ })).toBeInTheDocument();

    // Revenue totals + payments list + breakdown + mini pricing
    expect(screen.getByText('Tổng doanh thu')).toBeInTheDocument();
    expect(screen.getByText('450.000đ')).toBeInTheDocument();
    expect(screen.getByText('TXN-20261120-01')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /Ví SPACEIN/ })).toBeInTheDocument();
    expect(screen.getByText('60 phút đầu')).toBeInTheDocument();
    expect(screen.getByText('1.500.000đ')).toBeInTheDocument();
  });

  it('renders pending payment state when revenue is null', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    vi.spyOn(ParkingLotService, 'getDashboard').mockResolvedValue(sampleDashboard({ revenue: null }));

    renderPage();

    expect(await screen.findByText('Chờ dữ liệu thanh toán')).toBeInTheDocument();
  });

  it('reloads for another lot and another range', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard').mockImplementation(async (lotId) => sampleDashboard({ lotId }));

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

  it('shows unavailable column when floors have unavailable slots', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    vi.spyOn(ParkingLotService, 'getDashboard').mockResolvedValue(
      sampleDashboard({
        floors: [
          {
            floorId: 'f1',
            floorNumber: 1,
            name: 'Tầng 1',
            status: 'Open',
            total: 5,
            available: 3,
            reserved: 0,
            occupied: 1,
            maintenance: 0,
            unavailable: 1,
            occupancyRate: 20,
          },
        ],
      })
    );

    renderPage();

    expect(await screen.findByRole('columnheader', { name: 'Khóa' })).toBeInTheDocument();
  });

  it('displays error notice when getMyLots fails instead of empty lot prompt', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockRejectedValue(new ApiError('Không tải được danh sách bãi từ máy chủ.', 500));

    renderPage();

    expect(await screen.findByText('Không tải được danh sách bãi từ máy chủ.')).toBeInTheDocument();
    expect(screen.queryByText(/Bạn chưa được giao bãi đỗ nào/)).not.toBeInTheDocument();
  });

  it('supports Chọn tháng filter inside Lưu lượng vào / ra and isolates non-traffic cards from date filtering', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    const getDashboard = vi
      .spyOn(ParkingLotService, 'getDashboard')
      .mockResolvedValueOnce(sampleDashboard())
      .mockResolvedValue(
        sampleDashboard({
          fromDate: '2026-10-01',
          toDate: '2026-10-31',
          checkIns: 99,
          checkOuts: 77,
          peakHour: 19,
          peakHourCheckIns: 14,
          occupancy: { total: 10, available: 1, reserved: 0, occupied: 9, maintenance: 0, unavailable: 0, occupancyRate: 90 },
          revenue: sampleRevenue({ totalRevenue: 999000 }),
          pricing: { version: 5, firstBlockMinutes: 60, firstBlockPrice: 40000, hourlyPrice: 55000, overnightFee: 90000, monthlyFee: 2000000, maxDynamicMultiplier: 2 },
        })
      );

    renderPage();
    expect(await screen.findByText('450.000đ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn tháng' }));
    const monthInput = await screen.findByLabelText('Tháng thống kê');
    fireEvent.change(monthInput, { target: { value: '2026-10' } });

    await waitFor(() => expect(getDashboard).toHaveBeenLastCalledWith('lot-1', '2026-10-01', '2026-10-31'));
    expect(await screen.findByText(/99 lượt vào · 77 lượt ra/)).toBeInTheDocument();
    expect(screen.getByText('Giờ cao điểm').nextSibling).toHaveTextContent('19h');

    // Occupancy, Revenue, and Pricing must remain untouched by the traffic date filter
    expect(screen.getByText('450.000đ')).toBeInTheDocument();
    expect(screen.queryByText('999.000đ')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'lấp đầy 40%' })).toBeInTheDocument();
    expect(screen.queryByText('55.000đ')).not.toBeInTheDocument();
  });

  it('refreshes all charts and revenue via SignalR while keeping Bảng giá hiện tại excluded', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi
      .spyOn(ParkingLotService, 'getDashboard')
      .mockResolvedValueOnce(sampleDashboard())
      .mockResolvedValue(
        sampleDashboard({
          checkIns: 25,
          checkOuts: 18,
          occupancy: { total: 10, available: 4, reserved: 1, occupied: 4, maintenance: 1, unavailable: 0, occupancyRate: 50 },
          floors: [
            { floorId: 'f1', floorNumber: 1, name: 'Tầng 1', status: 'Open', total: 6, available: 1, reserved: 1, occupied: 4, maintenance: 0, unavailable: 0, occupancyRate: 83.3 },
            { floorId: 'f2', floorNumber: 2, name: 'Tầng 2', status: 'Maintenance', total: 4, available: 3, reserved: 0, occupied: 0, maintenance: 1, unavailable: 0, occupancyRate: 0 },
          ],
          slotTypes: [
            { slotType: 'Standard', total: 8, inUse: 4 },
            { slotType: 'EV', total: 2, inUse: 2 },
          ],
          revenue: sampleRevenue({
            totalRevenue: 600000,
            recentPayments: [
              {
                id: 'pay-99',
                transactionReference: 'TXN-LIVE-99',
                amount: 150000,
                refundedAmount: 0,
                paymentMethod: 'Wallet',
                paymentType: 'SessionFee',
                orderReferenceId: 'SES-999',
                paidAtUtc: '2026-11-20T05:00:00Z',
                orderInfo: 'Thanh toán live',
              },
            ],
          }),
          pricing: { version: 9, firstBlockMinutes: 60, firstBlockPrice: 35000, hourlyPrice: 88000, overnightFee: 90000, monthlyFee: 2200000, maxDynamicMultiplier: 2 },
        })
      );

    renderPage();
    expect(await screen.findByText('450.000đ')).toBeInTheDocument();
    expect(screen.getByText('Trực tiếp')).toBeInTheDocument();
    await waitFor(() => expect(signalrMocks.joinLotGroup).toHaveBeenCalledWith('lot-1'));

    // Event for another lot must be ignored
    signalrCallbacks.dashboard.forEach((cb) => cb('lot-2', 'revenue'));
    await new Promise((r) => setTimeout(r, 420));
    expect(getDashboard).toHaveBeenCalledTimes(1);

    // Event for active lot updates traffic, occupancy, floors, slotTypes, and revenue, but NOT pricing
    signalrCallbacks.dashboard.forEach((cb) => cb('lot-1', 'revenue'));
    expect(await screen.findByText('600.000đ', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByText('TXN-LIVE-99')).toBeInTheDocument();
    expect(screen.getByText(/25 lượt vào · 18 lượt ra/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'lấp đầy 50%' })).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /Sạc điện \(EV\): 2 \/ 2/ })).toBeInTheDocument();
    expect(screen.getByText('v2')).toBeInTheDocument();
    expect(screen.queryByText('v9')).not.toBeInTheDocument();
    expect(screen.queryByText('88.000đ')).not.toBeInTheDocument();

    // SlotStatusChanged event for active lot also triggers live refresh
    signalrCallbacks.slot.forEach((cb) => cb({ id: 's1', floorId: 'f1', parkingLotId: 'lot-1' }));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(3), { timeout: 2000 });

    // Manual Refresh updates pricing too
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByText('v9')).toBeInTheDocument();
    expect(screen.getByText('88.000đ')).toBeInTheDocument();
  });
});
