import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useUserStore } from '@/stores/useUserStore';
import { makeLot } from '@/components/admin/__tests__/fixtures';

vi.mock('@/services/api/parking-lot.service', () => ({
  parkingLotAdminService: { getLots: vi.fn() },
}));

import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import MultiLotOverviewPage from '../MultiLotOverviewPage';

describe('MultiLotOverviewPage', () => {
  it('shows one card per active lot with availability and occupancy', async () => {
    useUserStore.setState({ role: 'manager', isLoggedIn: true });
    vi.mocked(parkingLotAdminService.getLots).mockResolvedValue({
      items: [
        makeLot(),
        makeLot({ id: 'b', code: 'bai-b', name: 'Bãi B', status: 'Maintenance', slots: { total: 10, available: 0, reserved: 0, occupied: 0, maintenance: 10, occupancyRate: 0 } }),
      ],
      page: 1,
      pageSize: 50,
      totalCount: 2,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <MultiLotOverviewPage />
      </MemoryRouter>
    );

    const seed = await screen.findByTestId('overview-bai-xe-nguyen-hue');
    expect(seed).toHaveAttribute('href', '/admin/lots/lot-seed');
    expect(seed).toHaveTextContent('83');
    expect(seed).toHaveTextContent('/ 401');
    expect(seed).toHaveTextContent('76,1%');
    expect(screen.getByTestId('overview-bai-b')).toHaveTextContent('Bảo trì');
    expect(screen.getByRole('progressbar', { name: 'Tỷ lệ lấp đầy Bãi xe Nguyễn Huệ' })).toHaveAttribute('aria-valuenow', '76.1');
    expect(screen.getByText('411')).toBeInTheDocument(); // tổng chỗ
    expect(parkingLotAdminService.getLots).toHaveBeenCalledWith({ page: 1, pageSize: 50 });
  });
});
