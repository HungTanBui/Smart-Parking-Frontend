// BugRepro BUG-01: "Doanh thu ngày" must never be fabricated as occupied x hourly price x 4 when API has no revenue.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BrowserRouter } from 'react-router-dom';
import ManagerLotPage from '../../../manager/ManagerLotPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { useUserStore } from '@/stores/useUserStore';

beforeEach(() => {
  vi.restoreAllMocks();
  useUserStore.getState().logout();
  vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(null as never);
  vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([]);
  vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null as never);
  vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([]);
});

describe('[BugRepro][BUG-01] manager lot card revenue', () => {
  it('does not show a fabricated daily revenue when the API returns revenue: null', async () => {
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
      items: [
        {
          id: 'lot-central',
          code: 'LOT-CENTRAL-01',
          name: 'Lot Central',
          address: '72 Lê Thánh Tôn, Quận 1',
          latitude: 10.77,
          longitude: 106.7,
          status: 'Open',
          isActive: true,
          totalFloors: 2,
          totalCapacity: 400,
          revenue: null,
          slots: { total: 400, available: 140, occupied: 260, reserved: 0, maintenance: 0 },
          updatedAt: new Date().toISOString(),
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    } as never);

    render(
      <BrowserRouter>
        <ManagerLotPage />
      </BrowserRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Lot Central' })).toBeInTheDocument();
    // 260 occupied x 10,000 default price x 4 = 10.4M must never appear
    expect(screen.queryByText(/10\.4M/)).not.toBeInTheDocument();
  });
});
