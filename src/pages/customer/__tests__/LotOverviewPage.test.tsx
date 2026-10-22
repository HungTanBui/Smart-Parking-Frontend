import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LotOverviewPage from '../LotOverviewPage';
import { ParkingSpotService } from '@/services/api/parking-spot.service';

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: {
    getFacilityInfo: vi.fn().mockImplementation((lotId?: string) => {
      if (lotId === 'lot-outdoor' || lotId?.includes('outdoor')) {
        return Promise.resolve({
          id: 'lot-outdoor',
          name: 'Bãi xe ngoài trời B',
          code: 'lot-outdoor',
          address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam',
          totalFloors: 1,
          totalCapacity: 232,
          availableSlots: 68,
          occupiedSlots: 108,
          reservedSlots: 56,
          maintenanceSlots: 0,
          floors: [{ floorNumber: 0, name: 'Ngoài trời', totalSlots: 232, availableSlots: 68 }],
        });
      }
      return Promise.resolve({
        id: 'lot-central',
        name: 'Bãi xe nhiều tầng A',
        code: 'LOT-CENTRAL',
        address: '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam',
        totalFloors: 4,
        totalCapacity: 120,
        availableSlots: 45,
        occupiedSlots: 65,
        reservedSlots: 10,
        maintenanceSlots: 0,
        floors: [],
      });
    }),
    getSlots: vi.fn().mockResolvedValue([]),
  },
  STATUS_ENUM_TO_STRING: {
    0: 'available',
    1: 'occupied',
    2: 'reserved',
    3: 'maintenance',
  },
}));

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
  },
}));

vi.mock('@/three-engine/ParkingCanvas', () => ({
  default: () => <div data-testid="mock-parking-canvas">Mock 3D Canvas</div>,
}));

vi.mock('@/components/lot-detail/ParkingSVGMap', () => ({
  default: ({ lotId }: any) => <div data-testid="mock-indoor-svg-map">Indoor SVG Map for {lotId}</div>,
}));

describe('LotOverviewPage - Multi-lot & 2D Vector Map (US-2.2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderWithLotId = (lotId: string, search = '') => {
    return render(
      <MemoryRouter initialEntries={[`/lots/${lotId}${search}`]}>
        <Routes>
          <Route path="/lots/:lotId" element={<LotOverviewPage />} />
        </Routes>
      </MemoryRouter>
    );
  };

  it('renders OutdoorParkingSVGMap by default when viewing outdoor lot B (2D mode)', async () => {
    const { container } = renderWithLotId('lot-outdoor');

    // Outdoor SVG Map must be present
    expect(container.querySelector('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"]')).toBeInTheDocument();
    expect(await screen.findByText('Bãi xe ngoài trời B')).toBeInTheDocument();

    // Floor list must only show 1 floor: "Ngoài trời"
    expect(screen.getByRole('button', { name: 'Ngoài trời' })).toBeInTheDocument();
    expect(screen.queryByText('Tầng F1')).not.toBeInTheDocument();
    expect(screen.queryByText('Tầng F2')).not.toBeInTheDocument();
  });

  it('renders indoor SVG map when viewing central lot in 2D mode', () => {
    renderWithLotId('lot-central', '?view=2d');

    expect(screen.getByTestId('mock-indoor-svg-map')).toBeInTheDocument();
    expect(screen.getByText('Indoor SVG Map for lot-central')).toBeInTheDocument();

    // Floor list must contain multi-floor structure
    expect(screen.getByText('Tầng G')).toBeInTheDocument();
    expect(screen.getByText('Tầng F1')).toBeInTheDocument();
    expect(screen.getByText('Tầng F2')).toBeInTheDocument();
    expect(screen.getByText('Tầng thượng')).toBeInTheDocument();
  });

  it('renders 3D ParkingCanvas when mode is set to 3D for outdoor lot', () => {
    renderWithLotId('lot-outdoor', '?view=3d');

    expect(screen.getByTestId('mock-parking-canvas')).toBeInTheDocument();
  });

  it('selects an outdoor slot when clicked in 2D map and updates the legend/sidebar', () => {
    const { container } = renderWithLotId('lot-outdoor');

    // Click on slot A01 in outdoor SVG
    const slotNode = container.querySelector('[data-slot-id="A01"]')!;
    expect(slotNode).toBeInTheDocument();
    fireEvent.click(slotNode);

    // Selected spot ID appears in UI
    expect(screen.getAllByText('A01').length).toBeGreaterThan(0);
  });
});
