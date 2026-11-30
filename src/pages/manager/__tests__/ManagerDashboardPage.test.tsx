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
import { sampleDashboard, sampleHeatmap, sampleRevenue } from '@/components/manager/__tests__/fixtures';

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

    // 6 top KPI card labels removed from top bar; Tổng chỗ only exists nowhere as standalone KPI; top reload button removed
    expect(screen.queryByText('Tổng chỗ')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại' })).not.toBeInTheDocument();

    // Filter presets ("Hôm nay" removed; "7 ngày", "30 ngày", "Chọn tháng" placed directly inside Lưu lượng vào / ra; no date inputs)
    expect(screen.queryByRole('button', { name: 'Hôm nay' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Từ ngày')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Đến ngày')).not.toBeInTheDocument();
    const flowCard = screen.getByRole('heading', { name: 'Lưu lượng vào / ra' }).closest('div.rounded-2xl') as HTMLElement;
    expect(within(flowCard).getByRole('button', { name: '7 ngày' })).toBeInTheDocument();
    expect(within(flowCard).getByRole('button', { name: '30 ngày' })).toBeInTheDocument();
    expect(within(flowCard).getByRole('button', { name: 'Chọn tháng' })).toBeInTheDocument();

    // Remaining 2 stat boxes are inline inside Lưu lượng vào / ra panel
    expect(screen.getByText('Giờ cao điểm').nextSibling).toHaveTextContent('08h');
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo giờ trong ngày' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Lượt vào và ra theo ngày' })).toBeInTheDocument();

    // Lot status row (Donut + Floor + Slot types) uses canonical .slot-status-palette tokens
    const row = screen.getByText('Tầng 2').closest('tr')!;
    const statusGrid = row.closest('.slot-status-palette') as HTMLElement;
    expect(statusGrid).not.toBeNull();
    expect(statusGrid.innerHTML).toContain('var(--status-occ, #F43F5E)');
    expect(statusGrid.innerHTML).toContain('var(--status-avail, #10B981)');
    expect(statusGrid.innerHTML).toContain('var(--status-res, #F59E0B)');
    expect(statusGrid.innerHTML).toContain('var(--status-maint, #94A3B8)');
    expect(within(row).getByText('25%')).toBeInTheDocument();
    expect(within(row).getByText('Bảo trì')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /Sạc điện \(EV\): 1 \/ 2/ })).toBeInTheDocument();

    // Top strip includes revenue totals; Lịch sử giao dịch card renders full 6-column paginated table directly
    expect(screen.getByText('Tổng doanh thu')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu tháng này')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu hôm nay')).toBeInTheDocument();
    expect(screen.getByText(/^Từ \d{2}\/\d{2}\/\d{4} đến \d{2}\/\d{2}\/\d{4}$/)).toBeInTheDocument();
    expect(screen.getByText(/^Ngày \d{2}\/\d{2}\/\d{4}$/)).toBeInTheDocument();
    expect(screen.getAllByText('450.000đ').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('TXN-20261120-01')).toBeInTheDocument();
    const incomeCard = screen.getByRole('heading', { name: 'Lịch sử giao dịch' }).closest('div.rounded-2xl') as HTMLElement;
    expect(within(incomeCard).queryByText('Tổng doanh thu')).not.toBeInTheDocument();
    expect(within(incomeCard).queryByText('Doanh thu tháng này')).not.toBeInTheDocument();
    expect(within(incomeCard).queryByText('Doanh thu hôm nay')).not.toBeInTheDocument();
    expect(within(incomeCard).queryByRole('button', { name: /Xem thêm/i })).not.toBeInTheDocument();
    const compactTable = within(incomeCard).getByRole('table');
    expect(compactTable).toHaveClass('table-fixed');
    const txHeaders = within(incomeCard).getAllByRole('columnheader');
    expect(txHeaders).toHaveLength(6);
    expect(txHeaders.map((th) => th.textContent?.trim())).toEqual([
      'Mã giao dịch',
      'Biển số & loại xe',
      'Loại giao dịch',
      'Phương thức',
      'Thời gian',
      'Số tiền',
    ]);
    txHeaders.forEach((th, idx) => {
      expect(th).toHaveClass('text-center');
      expect(th).toHaveClass(idx === 0 ? 'w-[25%]' : 'w-[15%]');
    });
    expect(screen.getByText('Bãi A')).toBeInTheDocument();
    expect(screen.queryByText('Trực tiếp')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Chọn bãi')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /tổng thu/i })).toBeInTheDocument();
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

  it('reloads another range and reads lotId from query string without a lot dropdown', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const getDashboard = vi.spyOn(ParkingLotService, 'getDashboard').mockImplementation(async (lotId) => sampleDashboard({ lotId }));

    renderPage('/manager?lotId=lot-2');
    await waitFor(() => expect(getDashboard).toHaveBeenCalledWith('lot-2', expect.any(String), expect.any(String)));
    expect(await screen.findByText('Bãi B')).toBeInTheDocument();
    expect(screen.queryByLabelText('Chọn bãi')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '30 ngày' }));
    await waitFor(() => {
      const [, from, to] = getDashboard.mock.calls[getDashboard.mock.calls.length - 1];
      expect((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000).toBe(29);
    });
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

  it('supports Chọn tháng calendar button inside Lưu lượng vào / ra and isolates non-traffic cards from date filtering', async () => {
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
    await waitFor(() => expect(screen.getAllByText('450.000đ').length).toBeGreaterThanOrEqual(1));
    expect(screen.queryByLabelText('Từ ngày')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn tháng' }));
    expect(document.querySelector('input[type="month"]')).toBeNull();

    const monthButton = await screen.findByRole('button', { name: 'Tháng thống kê' });
    fireEvent.click(monthButton);
    const octoberBtn = await screen.findByRole('button', { name: /Tháng 10 năm \d{4}/ });
    fireEvent.click(octoberBtn);

    await waitFor(() => expect(getDashboard).toHaveBeenLastCalledWith('lot-1', expect.stringMatching(/^\d{4}-10-01$/), expect.stringMatching(/^\d{4}-10-31$/)));
    expect(await screen.findByText(/99 lượt vào · 77 lượt ra/)).toBeInTheDocument();
    expect(screen.getByText('Giờ cao điểm').nextSibling).toHaveTextContent('19h');

    // Occupancy, Revenue, and Pricing must remain untouched by the traffic date filter
    expect(screen.getAllByText('450.000đ').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('999.000đ')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'lấp đầy 40%' })).toBeInTheDocument();
    expect(screen.queryByText('55.000đ')).not.toBeInTheDocument();
  });

  it('refreshes all charts and revenue via SignalR while keeping Bảng giá hiện tại excluded', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const lot2Dashboard = sampleDashboard({
      lotId: 'lot-2',
      lotName: 'Bãi B',
      pricing: { version: 9, firstBlockMinutes: 60, firstBlockPrice: 35000, hourlyPrice: 88000, overnightFee: 90000, monthlyFee: 2200000, maxDynamicMultiplier: 2 },
    });
    const getDashboard = vi
      .spyOn(ParkingLotService, 'getDashboard')
      .mockImplementation(async (id) => {
        if (id === 'lot-2') return lot2Dashboard;
        if (getDashboard.mock.calls.length <= 1) return sampleDashboard();
        return sampleDashboard({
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
        });
      });

    renderPage();
    await waitFor(() => expect(screen.getAllByText('450.000đ').length).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(signalrMocks.joinLotGroup).toHaveBeenCalledWith('lot-1'));

    // Event for another lot must be ignored
    signalrCallbacks.dashboard.forEach((cb) => cb('lot-2', 'revenue'));
    await new Promise((r) => setTimeout(r, 420));
    expect(getDashboard).toHaveBeenCalledTimes(1);

    // Event for active lot updates traffic, occupancy, floors, slotTypes, and revenue, but NOT pricing
    signalrCallbacks.dashboard.forEach((cb) => cb('lot-1', 'revenue'));
    await waitFor(() => expect(screen.getAllByText('600.000đ').length).toBeGreaterThanOrEqual(1), { timeout: 2000 });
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
  });

  it('renders full 6-column transactions and 7/page pagination directly inside Lịch sử giao dịch card', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);
    const txList = Array.from({ length: 14 }, (_, idx) => {
      const n = idx + 1;
      const padded = String(n).padStart(2, '0');
      return {
        id: `pay-${n}`,
        transactionReference: `TXN-PAGE-${padded}`,
        amount: 30000 + n * 1000,
        refundedAmount: 0,
        paymentMethod: n % 2 === 0 ? 'Cash' : 'Wallet',
        paymentType: n % 3 === 0 ? 'MonthlySubscription' : 'SessionFee',
        orderReferenceId: `ORD-${padded}`,
        paidAtUtc: `2026-11-20T${String(23 - idx).padStart(2, '0')}:10:00Z`,
        orderInfo: `Giao dịch demo ${padded}`,
        vehiclePlate: `51A-100.${padded}`,
        vehicleType: n % 2 === 0 ? 'ev' : 'hybrid',
        transactionType: n % 3 === 0 ? 'MonthlyRenewal' : n % 2 === 0 ? 'ManualHourly' : 'HourlySession',
      };
    });

    vi.spyOn(ParkingLotService, 'getDashboard').mockImplementation(async (lotId) =>
      sampleDashboard({
        lotId,
        revenue: sampleRevenue({
          totalTransactions: 14,
          recentPayments: txList,
        }),
      })
    );

    renderPage();
    expect(await screen.findByText('TXN-PAGE-01')).toBeInTheDocument();

    const historyCard = screen.getByRole('heading', { name: 'Lịch sử giao dịch' }).closest('div.rounded-2xl') as HTMLElement;
    expect(within(historyCard).queryByRole('button', { name: /Xem thêm/i })).not.toBeInTheDocument();

    // Expanded table headers are centered with wider ID column (w-[25%]) and equal remaining columns (w-[15%])
    const expandedTable = within(historyCard).getByRole('table');
    expect(expandedTable).toHaveClass('table-fixed');
    const expandedHeaders = within(historyCard).getAllByRole('columnheader');
    expect(expandedHeaders).toHaveLength(6);
    expandedHeaders.forEach((th, idx) => {
      expect(th).toHaveClass('text-center');
      expect(th).toHaveClass(idx === 0 ? 'w-[25%]' : 'w-[15%]');
    });

    // Page 1 shows items 01..07, not 08, with full plate/vehicle-type/transaction-type details
    expect(within(historyCard).getByText('TXN-PAGE-01')).toBeInTheDocument();
    expect(within(historyCard).getByText('51A-100.01')).toBeInTheDocument();
    expect(within(historyCard).getAllByText('Ô tô · Hybrid').length).toBeGreaterThan(0);
    expect(within(historyCard).getAllByText('Gửi theo giờ').length).toBeGreaterThan(0);
    expect(within(historyCard).getByText('TXN-PAGE-07')).toBeInTheDocument();
    expect(within(historyCard).queryByText('TXN-PAGE-08')).not.toBeInTheDocument();

    // Switch to Page 2 -> shows items 08..14
    fireEvent.click(within(historyCard).getByRole('button', { name: '2' }));
    expect(await within(historyCard).findByText('TXN-PAGE-08')).toBeInTheDocument();
    expect(within(historyCard).getByText('TXN-PAGE-14')).toBeInTheDocument();
    expect(within(historyCard).queryByText('TXN-PAGE-07')).not.toBeInTheDocument();
  });

  it('opens Excel export dialog instead of CSV button, locks background scroll, and exports selected scope', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi Trung Tâm' }]) as any);
    vi.spyOn(ParkingLotService, 'getDashboard').mockResolvedValue(
      sampleDashboard({ lotName: 'Bãi Trung Tâm', availableReportYears: [2026, 2025] })
    );
    const getOptionsSpy = vi
      .spyOn(ParkingLotService, 'getDashboardExportOptions')
      .mockResolvedValue({ availableYears: [2026, 2025], availableMonths: ['2026-09', '2025-05'] });
    const exportSpy = vi
      .spyOn(ParkingLotService, 'exportDashboardExcel')
      .mockResolvedValue(new Blob(['xlsx-mock'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));

    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-xlsx');
    const revokeObjectUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderPage();
    expect(await screen.findByText('450.000đ')).toBeInTheDocument();
    const exportBtn = screen.getByRole('button', { name: /Xuất Báo Cáo Doanh Thu/i });
    expect(exportBtn).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'CSV' })).not.toBeInTheDocument();

    fireEvent.click(exportBtn);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(getOptionsSpy).toHaveBeenCalledWith('lot-1'));
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');

    fireEvent.click(within(dialog).getByText(/Theo năm/));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Chọn năm xuất báo cáo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Năm 2025' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xuất Báo Cáo Doanh Thu' }));

    await waitFor(() =>
      expect(exportSpy).toHaveBeenCalledWith('lot-1', { scope: 'year', year: 2025 })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:mock-xlsx');
  });

  it('renders revenue trend chart, service-type breakdown, floor capacity chart, and operational heatmap with date-filter sync', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    const initialDash = sampleDashboard({
      heatmap: sampleHeatmap(),
      revenue: sampleRevenue({
        rangeRevenue: 250_000,
        dailyBreakdown: [
          { date: '2026-10-26', netRevenue: 100_000, refundedAmount: 0, transactionCount: 2 },
          { date: '2026-10-27', netRevenue: 150_000, refundedAmount: 0, transactionCount: 2 },
        ],
        byPaymentType: [
          { paymentType: 'HourlySession', amount: 150_000, count: 2 },
          { paymentType: 'HourlyBooking', amount: 100_000, count: 2 },
        ],
      }),
    });
    const range30Dash = sampleDashboard({
      fromDate: '2026-10-01',
      toDate: '2026-10-30',
      checkIns: 44,
      heatmap: sampleHeatmap({
        weekdayHourly: Array.from({ length: 7 }, (_, dayOfWeek) => ({
          dayOfWeek,
          hourlyCheckIns: Array.from({ length: 24 }, (_, hour) => (dayOfWeek === 2 && hour === 14 ? 19 : 0)),
        })),
      }),
      revenue: sampleRevenue({
        totalRevenue: 999_000,
        rangeRevenue: 480_000,
        dailyBreakdown: [{ date: '2026-10-30', netRevenue: 480_000, refundedAmount: 0, transactionCount: 6 }],
        byPaymentType: [{ paymentType: 'MonthlySubscription', amount: 480_000, count: 6 }],
      }),
    });

    vi.spyOn(ParkingLotService, 'getDashboard')
      .mockResolvedValueOnce(initialDash)
      .mockResolvedValue(range30Dash);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Biểu đồ doanh thu theo ngày' })).toBeInTheDocument();
    expect(screen.getByText(/Trong kỳ: 250\.000đ/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Biểu đồ doanh thu thuần theo ngày' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Doanh thu theo loại dịch vụ' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Công suất sử dụng theo tầng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bản đồ nhiệt vận hành' })).toBeInTheDocument();
    expect(screen.getByText(/Thứ 2 08h \(8 lượt\)/)).toBeInTheDocument();

    // Switching to 30 ngày updates period revenue & heatmap peaks while isolating Tổng doanh thu (450.000đ stays, 999.000đ excluded)
    fireEvent.click(screen.getByRole('button', { name: '30 ngày' }));
    expect(await screen.findByText(/Trong kỳ: 480\.000đ/)).toBeInTheDocument();
    expect(screen.getByText(/Thứ 4 14h \(19 lượt\)/)).toBeInTheDocument();
    expect(screen.queryByText('999.000đ')).not.toBeInTheDocument();
  }, 30_000);

  it('handles traffic filter errors, high-load floor badge, partial fallback notice, and additional SignalR triggers', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }]) as any);
    const getDashboard = vi
      .spyOn(ParkingLotService, 'getDashboard')
      .mockResolvedValueOnce(
        sampleDashboard({
          floors: [
            { floorId: 'f1', floorNumber: 1, name: 'Tầng 1', status: 'Open', total: 10, available: 1, reserved: 2, occupied: 7, maintenance: 0, unavailable: 0, occupancyRate: 90 },
            { floorId: 'f2', floorNumber: 2, name: 'Tầng 2', status: 'Open', total: 10, available: 4, reserved: 1, occupied: 5, maintenance: 0, unavailable: 0, occupancyRate: 60 },
          ],
          revenue: sampleRevenue({
            totalTransactions: 10,
            dailyBreakdown: undefined,
            byPaymentType: undefined,
          }),
        })
      )
      .mockRejectedValueOnce(new ApiError('Lỗi lọc kỳ thống kê.', 400))
      .mockResolvedValue(sampleDashboard());

    renderPage();

    expect(await screen.findByText('Cao tải')).toBeInTheDocument();
    expect(screen.getByText(/Đang tổng hợp tạm từ 2 giao dịch gần nhất trong tổng 10 giao dịch/)).toBeInTheDocument();

    // Traffic filter failure shows trafficError notice
    fireEvent.click(screen.getByRole('button', { name: '30 ngày' }));
    expect(await screen.findByText('Lỗi lọc kỳ thống kê.')).toBeInTheDocument();

    // Additional SignalR events trigger debounced refresh
    signalrCallbacks.batch.forEach((cb) => cb('lot-1', 'f1', []));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(3), { timeout: 2000 });
    signalrCallbacks.capacity.forEach((cb) => cb('f1', 5, 10));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(4), { timeout: 2000 });
    signalrCallbacks.layout.forEach((cb) => cb('lot-1', 'f1'));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(5), { timeout: 2000 });
    signalrCallbacks.reconnect.forEach((cb) => cb());
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(6), { timeout: 2000 });
  });

  it('redirects unauthorized roles away from ManagerDashboardPage', () => {
    useUserStore.getState().login({ name: 'Khách', role: 'user' });
    renderPage();
    expect(screen.queryByRole('heading', { name: 'Tổng quan' })).not.toBeInTheDocument();
  });
});
