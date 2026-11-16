// BugRepro BUG-01: "Doanh thu ngày" is fabricated as occupied x hourly price x 4 while the API has no revenue.
//   -> LotManagementPage.tsx:223 (todayRevenue) rendered at :559-562 (owner: Hau)
//   Expected: a placeholder ("—" / "Chưa có dữ liệu") or the API value, never the computed number.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import LotManagementPage from '../../LotManagementPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore } from '@/stores/useUserStore';

beforeEach(() => {
  vi.restoreAllMocks();
  useUserStore.getState().logout();
  vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(null as never);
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
        <LotManagementPage />
      </BrowserRouter>
    );

    const label = await screen.findByText('Doanh thu ngày');
    const value = within(label.parentElement as HTMLElement).getByText(/./, { selector: 'strong' });
    // 260 occupied x 10,000 default price x 4 = 10.4M
    await waitFor(() => expect(value).toBeInTheDocument());
    expect(value.textContent, 'BUG-01: fabricated revenue shown (occupied x price x 4)').not.toMatch(/10\.4M/);
    expect(value.textContent).toMatch(/—|Chưa có dữ liệu/);
  });
});
