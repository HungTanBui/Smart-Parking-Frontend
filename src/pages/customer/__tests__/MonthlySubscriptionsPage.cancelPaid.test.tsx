import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import MonthlySubscriptionsPage from '../MonthlySubscriptionsPage';
import { subscriptionService, SubscriptionDto } from '@/services/api/subscription.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { useWalletStore } from '@/stores/useWalletStore';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/lot-detail/LotDetailHeader', () => ({
  default: () => <div data-testid="lot-detail-header" />,
}));

const isoFromNow = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

const makeSub = (over: Partial<SubscriptionDto> = {}): SubscriptionDto => {
  const startIso = over.startDate ?? isoFromNow(5 * 3600_000);
  const endIso =
    over.endDate ?? new Date(Date.parse(startIso) + 30 * 24 * 3600_000).toISOString();
  return {
    id: 'sub-1',
    subscriptionCode: 'SUB-100',
    parkingLotId: 'lot-1',
    parkingLotName: 'Bãi Trung Tâm',
    planType: 'Fixed',
    slotId: 'slot-1',
    slotCode: 'A-01',
    plateNumber: '51A-12345',
    vehicleType: 'car4',
    startDate: startIso,
    endDate: endIso,
    totalMonths: 1,
    monthlyFee: 1_600_000,
    totalAmount: 1_600_000,
    status: 'Active',
    holdExpiresAt: isoFromNow(15 * 60_000),
    remainingHoldSeconds: 0,
    activatedAt: isoFromNow(-3600_000),
    cancelledAt: null,
    pendingOrderId: null,
    orders: [
      {
        id: 'ord-1',
        orderCode: 'SUBORD-1',
        monthlySubscriptionId: 'sub-1',
        orderType: 'Registration',
        months: 1,
        unitMonthlyFee: 1_600_000,
        amount: 1_600_000,
        newEndDate: endIso,
        status: 'Paid',
        holdExpiresAt: isoFromNow(-3000_000),
        remainingHoldSeconds: 0,
        paidAt: isoFromNow(-3600_000),
      },
    ],
    ...over,
  };
};

describe('MonthlySubscriptionsPage paid subscription cancellation and refund UI', () => {
  let fetchWalletSpy: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let fetchTransactionsSpy: ReturnType<typeof vi.fn<() => Promise<void>>>;

  beforeEach(() => {
    vi.restoreAllMocks();
    fetchWalletSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    fetchTransactionsSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

    useWalletStore.setState({
      wallet: { balance: 2_000_000 } as never,
      fetchWallet: fetchWalletSpy,
      fetchTransactions: fetchTransactionsSpy,
    });

    vi.spyOn(ParkingLotService, 'getParkingLots').mockResolvedValue({
      items: [{ id: 'lot-1', name: 'Bãi Trung Tâm', address: 'Q1, TP.HCM' }] as never,
      totalCount: 1,
      page: 1,
      pageSize: 50,
      totalPages: 1,
    });
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      success: true,
      vehicles: [],
    } as never);
    vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue({
      policyVersionId: 'ver-1',
      lotId: 'lot-1',
      isDefault: true,
      versionNumber: 1,
      title: 'Policy',
      publishedAt: null,
      clauses: [],
      accepted: true,
      acceptedAt: null,
    });
  });

  const mockList = (items: SubscriptionDto[]) =>
    vi.spyOn(subscriptionService, 'getMySubscriptions').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        items,
        totalCount: items.length,
        page: 1,
        pageSize: 30,
        totalPages: 1,
      },
    });

  it('cancels an Active subscription > 1h before start with 100% wallet refund and refreshes wallet', async () => {
    const sub = makeSub();
    const listSpy = mockList([sub]);
    const cancelSpy = vi.spyOn(subscriptionService, 'cancelSubscription').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        ...sub,
        status: 'Cancelled',
        cancellationRefundPercent: 100,
        refundAmount: 1_600_000,
        refundChannel: 'Wallet',
      },
    });

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    const cancelBtn = await screen.findByRole('button', { name: 'Huỷ vé SUB-100' });
    expect(screen.getByText(/Hoàn 100% nếu huỷ sớm trước 1h/i)).toBeInTheDocument();

    fireEvent.click(cancelBtn);
    const dialog = screen.getByRole('dialog', { name: /Huỷ vé tháng SUB-100/i });
    expect(dialog.textContent).toMatch(/hoàn 100% vào ví SPACEIN/i);
    expect(dialog.textContent).not.toMatch(/tại quầy/i);

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));

    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith('sub-1'));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/1\.600\.000 đ đã được hoàn vào ví SPACEIN/i))
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchWalletSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(fetchTransactionsSpy).toHaveBeenCalled();
    await waitFor(() => expect(listSpy.mock.calls.length).toBeGreaterThan(1));
  });

  it('warns about 0% refund inside the last hour (15-60 min) and shows no-refund outcome', async () => {
    const sub = makeSub({
      id: 'sub-late',
      subscriptionCode: 'SUB-LATE',
      startDate: isoFromNow(30 * 60_000),
    });
    mockList([sub]);
    vi.spyOn(subscriptionService, 'cancelSubscription').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        ...sub,
        status: 'Cancelled',
        cancellationRefundPercent: 0,
        refundAmount: 0,
        refundChannel: 'None',
      },
    });

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    const cancelBtn = await screen.findByRole('button', { name: 'Huỷ vé SUB-LATE' });
    expect(screen.getByText(/không hoàn tiền \(0%\)/i)).toBeInTheDocument();

    fireEvent.click(cancelBtn);
    expect(screen.getByRole('dialog').textContent).toMatch(/không được hoàn tiền \(0%\)/i);

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/không được hoàn tiền/i))
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps dialog open and shows error when cancel fails', async () => {
    const sub = makeSub({ id: 'sub-err', subscriptionCode: 'SUB-ERR' });
    mockList([sub]);
    vi.spyOn(subscriptionService, 'cancelSubscription').mockRejectedValue(
      new Error('Vé tháng đã đến thời gian hiệu lực nên không thể huỷ.')
    );

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé SUB-ERR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));

    expect(
      await screen.findByText('Vé tháng đã đến thời gian hiệu lực nên không thể huỷ.')
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('hides cancel button within 15 minutes of start and once active window has started', async () => {
    mockList([
      makeSub({
        id: 'sub-soon',
        subscriptionCode: 'SUB-SOON',
        startDate: isoFromNow(10 * 60_000),
      }),
      makeSub({
        id: 'sub-started',
        subscriptionCode: 'SUB-STARTED',
        startDate: isoFromNow(-2 * 3600_000),
      }),
    ]);

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    await screen.findByText('SUB-SOON');
    await screen.findByText('SUB-STARTED');
    expect(screen.queryByRole('button', { name: 'Huỷ vé SUB-SOON' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Huỷ vé SUB-STARTED' })).toBeNull();
  });

  it('renders refunded vs non-refunded outcome text on cancelled paid subscriptions', async () => {
    mockList([
      makeSub({
        id: 'sub-ref',
        subscriptionCode: 'SUB-REF',
        status: 'Cancelled',
        cancellationRefundPercent: 100,
      }),
      makeSub({
        id: 'sub-noref',
        subscriptionCode: 'SUB-NOREF',
        status: 'Cancelled',
        cancellationRefundPercent: 0,
      }),
    ]);

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    await screen.findByText('SUB-REF');
    expect(screen.getByText('Đã hủy vé (đã hoàn tiền)')).toBeInTheDocument();
    expect(screen.getByText('(không hoàn tiền)')).toBeInTheDocument();
  });

  it('renders booking-history layout: top search + sort, Shopee tabs with counts, left stripe, lot photo, 2-column summary, and payment status', async () => {
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      success: true,
      vehicles: [
        {
          id: 'veh-m1',
          licensePlate: '51A-12345',
          brand: 'Toyota',
          model: 'Camry',
          type: 'gas/oil',
        },
      ],
    } as never);

    mockList([
      makeSub({ id: 's1', subscriptionCode: 'SUB-A', totalAmount: 1_600_000, status: 'Active' }),
      makeSub({ id: 's2', subscriptionCode: 'SUB-P', totalAmount: 3_200_000, status: 'Pending' }),
    ]);

    render(<MemoryRouter><MonthlySubscriptionsPage /></MemoryRouter>);

    const codeNode = await screen.findByText('SUB-A');
    expect(codeNode.className).toContain('text-[11px]');

    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và sắp xếp vé tháng' });
    const sortSelect = within(toolbar).getByRole('combobox', {
      name: 'Sắp xếp vé tháng',
    }) as HTMLSelectElement;
    expect(sortSelect).toBeInTheDocument();

    const tabsNav = screen.getByRole('navigation', { name: 'Trạng thái vé tháng' });
    expect(within(within(tabsNav).getByRole('button', { name: 'Tất cả' })).getByText('2')).toBeInTheDocument();
    expect(within(within(tabsNav).getByRole('button', { name: 'Đang hiệu lực' })).getByText('1')).toBeInTheDocument();
    expect(within(within(tabsNav).getByRole('button', { name: 'Chờ thanh toán' })).getByText('1')).toBeInTheDocument();

    const card = codeNode.closest('article')!;
    expect(within(card).getByTestId('subscription-status-stripe').className).toContain('bg-emerald-600');
    expect(within(card).queryByText('Đang hiệu lực')).toBeNull();
    expect(within(card).getByText('Thời gian')).toBeInTheDocument();
    expect(within(card).getByText('Vị trí & Xe')).toBeInTheDocument();
    expect(within(card).getByText('Bắt đầu:')).toBeInTheDocument();
    expect(within(card).getByText('Kết thúc:')).toBeInTheDocument();
    expect(within(card).getByText('Ô A-01')).toBeInTheDocument();
    expect(within(card).getByText('51A-12345')).toBeInTheDocument();
    expect(within(card).getByText('Toyota Camry')).toBeInTheDocument();
    const paidStatus = within(card).getByText('Đã thanh toán');
    expect(paidStatus.parentElement?.querySelector('svg')).not.toBeNull();

    const thumb = within(card).getByRole('img', { name: 'Bãi Trung Tâm' });
    expect(thumb.getAttribute('src')).toContain('/parking-thumbnails/');

    const searchInput = within(toolbar).getByPlaceholderText(
      'Tìm theo mã vé tháng, bãi đỗ, ô đỗ, biển số xe...'
    );
    fireEvent.change(searchInput, { target: { value: 'SUB-P' } });
    expect(screen.queryByText('SUB-A')).toBeNull();
    expect(screen.getByText('SUB-P')).toBeInTheDocument();
  });
});
