import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerPricingPage from '../ManagerPricingPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore } from '@/stores/useUserStore';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';

const policy = (lotId: string, hourlyPrice: number): LotPricingPolicy => ({
  id: `p-${lotId}`,
  parkingLotId: lotId,
  version: 1,
  effectiveFrom: '2026-10-19T01:00:00Z',
  isCurrent: true,
  isScheduled: false,
  currency: 'VND',
  graceMinutes: 15,
  roundingMinutes: 15,
  firstBlockMinutes: 90,
  firstBlockPrice: 30000,
  hourlyPrice,
  extendedBlockMinutes: 720,
  extendedBlockPrice: 75000,
  overnightFee: 50000,
  overnightStart: '22:00',
  overnightEnd: '06:00',
  monthlyFee: 1600000,
  maxDynamicMultiplier: 1.5,
});

const lots = (items: { id: string; name: string; hourlyPrice?: number }[]) => ({
  items: items.map((l) => ({ code: l.id.toUpperCase(), isActive: true, ...l })),
  page: 1,
  pageSize: 50,
  totalCount: items.length,
  totalPages: 1,
});

const renderPage = (url = '/manager/pricing') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ManagerPricingPage />
    </MemoryRouter>
  );

describe('ManagerPricingPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockImplementation(async (lotId) => policy(lotId, lotId === 'lot-2' ? 20000 : 10000));
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValue([]);
  });

  it('asks the owner to contact the admin when no lot is assigned', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([]) as any);
    renderPage();
    expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeInTheDocument();
  });

  it('lists the owner lots with their hourly price and shows the tariff of the first lot', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(
      lots([{ id: 'lot-1', name: 'Bãi A', hourlyPrice: 10000 }, { id: 'lot-2', name: 'Bãi B', hourlyPrice: 20000 }]) as any
    );

    renderPage();

    expect(await screen.findByRole('button', { name: /Bãi A/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: /Bãi B/ })).toHaveTextContent('20.000đ/giờ');
    expect(await screen.findByTestId('lot-pricing-panel')).toBeInTheDocument();
    await waitFor(() => expect(ParkingLotService.getCurrentPricing).toHaveBeenCalledWith('lot-1'));
  });

  it('shows the header lot badge without a lot switcher when managing a single lot', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi Duy Nhất', hourlyPrice: 10000 }]) as any);

    renderPage();

    expect(await screen.findByText('Bãi Duy Nhất')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Chọn bãi' })).not.toBeInTheDocument();
    expect(await screen.findByTestId('lot-pricing-panel')).toBeInTheDocument();
    await waitFor(() => expect(ParkingLotService.getCurrentPricing).toHaveBeenCalledWith('lot-1'));
  });

  it('switches to another lot', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots([{ id: 'lot-1', name: 'Bãi A' }, { id: 'lot-2', name: 'Bãi B' }]) as any);

    renderPage('/manager/pricing?lotId=lot-1');
    fireEvent.click(await screen.findByRole('button', { name: /Bãi B/ }));

    await waitFor(() => expect(ParkingLotService.getCurrentPricing).toHaveBeenLastCalledWith('lot-2'));
    expect(await screen.findByTestId('price-hourlyPrice')).toHaveTextContent('20.000 ₫');
  });
});
