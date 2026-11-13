import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import LotOverviewPage from '../LotOverviewPage';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { OPEN_NAVI_CHAT, selectSlotOnPage } from '@/components/lot-detail/naviSlot';
import { useUserStore } from '@/stores/useUserStore';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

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
  default: ({ focusSlot, floorId }: any) => (
    <div data-testid="mock-parking-canvas" data-focus={focusSlot?.code ?? ''} data-floor={floorId ?? ''}>
      Mock 3D Canvas
    </div>
  ),
}));

vi.mock('@/components/lot-detail/ParkingSVGMap', () => ({
  default: ({ lotId, floorId, selectedSlotId }: any) => (
    <div data-testid="mock-indoor-svg-map" data-floor={floorId} data-selected={selectedSlotId ?? ''}>
      Indoor SVG Map for {lotId}
    </div>
  ),
}));

vi.mock('@/components/lot-detail/UndergroundParkingSVGMap', () => ({
  default: ({ lotId, floorId, selectedSlotId }: any) => (
    <div data-testid="mock-underground-svg-map" data-floor={floorId} data-selected={selectedSlotId ?? ''}>
      Underground SVG Map for {lotId}
    </div>
  ),
}));

// The chat is tested through naviSlot; here it would call the assistant API
vi.mock('@/components/landing/NaviChatbot', () => ({ default: () => null }));

const LocationCapture = () => {
  const location = useLocation();
  return <div data-testid="current-location" data-search={location.search}>{location.pathname}</div>;
};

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

  // First test of the file: it also pays for loading the page's modules (~2 s alone, over 5 s in a full run with coverage)
  it('renders OutdoorParkingSVGMap by default when viewing outdoor lot B (2D mode)', async () => {
    const { container } = renderWithLotId('lot-outdoor');

    // Outdoor SVG Map must be present
    expect(container.querySelector('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"]')).toBeInTheDocument();
    expect(await screen.findByText('Bãi xe ngoài trời B', {}, { timeout: 5000 })).toBeInTheDocument();

    // Floor list must only show 1 floor: "Ngoài trời"
    expect(screen.getByRole('button', { name: 'Ngoài trời' })).toBeInTheDocument();
    expect(screen.queryByText('Tầng F1')).not.toBeInTheDocument();
    expect(screen.queryByText('Tầng F2')).not.toBeInTheDocument();
  }, 15_000);

  it('renders indoor SVG map when viewing central lot in 2D mode', () => {
    renderWithLotId('lot-central', '?view=2d');

    expect(screen.getByTestId('mock-indoor-svg-map')).toBeInTheDocument();
    // 2D maps receive the backend lot code, since the slots API rejects unknown aliases with 404.
    expect(screen.getByText('Indoor SVG Map for bai-xe-nguyen-hue')).toBeInTheDocument();

    // Floor list must contain multi-floor structure
    expect(screen.getByText('Tầng G')).toBeInTheDocument();
    expect(screen.getByText('Tầng 1')).toBeInTheDocument();
    expect(screen.getByText('Tầng 2')).toBeInTheDocument();
    expect(screen.getByText('Tầng 3')).toBeInTheDocument();
  });

  it('renders 3D ParkingCanvas when mode is set to 3D for outdoor lot', () => {
    renderWithLotId('lot-outdoor', '?view=3d');

    expect(screen.getByTestId('mock-parking-canvas')).toBeInTheDocument();
  });

  it('opens in 2D mode by default when viewing underground lot C and allows switching to 3D', () => {
    renderWithLotId('lot-underground');

    // 2D Underground SVG map is rendered by default
    expect(screen.getByTestId('mock-underground-svg-map')).toBeInTheDocument();
    expect(screen.getByText('Underground SVG Map for lot-underground')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-parking-canvas')).not.toBeInTheDocument();

    // Floor list must contain B1 and B2
    expect(screen.getByText('Tầng B1')).toBeInTheDocument();
    expect(screen.getByText('Tầng B2')).toBeInTheDocument();

    // Clicking "3D" switches to 3D canvas
    const switch3dBtn = screen.getByRole('button', { name: /^3D$/ });
    expect(switch3dBtn).toBeInTheDocument();
    fireEvent.click(switch3dBtn);

    const canvas = screen.getByTestId('mock-parking-canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute('data-floor', '');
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

  describe('"Chỗ tối ưu (AI)" – Navi picks the slot', () => {
    it('asks Navi quietly for the best slot of this lot, so the chat does not cover the map', async () => {
      // Arrange
      const onOpen = vi.fn();
      window.addEventListener(OPEN_NAVI_CHAT, onOpen);
      renderWithLotId('lot-central', '?view=2d');
      await screen.findByText('Bãi xe nhiều tầng A');

      // Act
      fireEvent.click(screen.getByRole('button', { name: /Chỗ tối ưu \(AI\)/ }));
      window.removeEventListener(OPEN_NAVI_CHAT, onOpen);

      // Assert
      expect((onOpen.mock.calls[0][0] as CustomEvent).detail).toEqual({
        message: 'Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe nhiều tầng A',
        quiet: true,
      });
    });

    it('selects the slot Navi picked for this lot: switches floor on the 2D map', () => {
      // Arrange
      renderWithLotId('lot-central', '?view=2d');

      // Act
      let taken = false;
      act(() => {
        taken = selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: '2-E03', floorNumber: 2 });
      });

      // Assert
      expect(taken).toBe(true);
      const map = screen.getByTestId('mock-indoor-svg-map');
      expect(map).toHaveAttribute('data-selected', 'E03');
      expect(map).toHaveAttribute('data-floor', '2');
      expect(screen.getAllByText(/zone E/i).length).toBeGreaterThan(0);
    });

    it('"Xem 3D" switches to the 3D view, which flies to the slot on its floor', () => {
      // Arrange
      const emit = vi.spyOn(bus, 'emit');
      renderWithLotId('lot-central', '?view=2d');

      // Act
      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'G-D10', floorNumber: 0, view: '3d' });
      });

      // Assert
      const canvas = screen.getByTestId('mock-parking-canvas');
      expect(canvas).toHaveAttribute('data-focus', 'G-D10');
      expect(canvas).toHaveAttribute('data-floor', '0');
      expect(emit).toHaveBeenCalledWith('slot:clear-selection');   // the previous 2D selection
      emit.mockRestore();
    });

    it('switching to 3D by hand does not jump back to the slot Navi picked earlier', () => {
      // Arrange
      renderWithLotId('lot-central', '?view=2d');
      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'G-D10', floorNumber: 0 });
      });

      // Act
      fireEvent.click(screen.getByRole('button', { name: /^3D$/ }));

      // Assert
      expect(screen.getByTestId('mock-parking-canvas')).toHaveAttribute('data-focus', '');
    });

    it('leaves a slot of another lot alone', () => {
      // Arrange
      renderWithLotId('lot-central', '?view=2d');

      // Act
      const taken = selectSlotOnPage({ lotCode: 'lot-outdoor', slotCode: 'A02', floorNumber: 0 });

      // Assert
      expect(taken).toBe(false);
      expect(screen.getByTestId('mock-indoor-svg-map')).toHaveAttribute('data-selected', '');
    });

    it("opens on the slot of Navi's link from another page", () => {
      // Act
      renderWithLotId('lot-central', '?view=2d&slot=1-A01&floor=1');

      // Assert
      const map = screen.getByTestId('mock-indoor-svg-map');
      expect(map).toHaveAttribute('data-selected', 'A01');
      expect(map).toHaveAttribute('data-floor', '1');
    });

    it('selects a slot of outdoor lot B too', () => {
      // Arrange
      renderWithLotId('lot-outdoor');

      // Act
      act(() => {
        selectSlotOnPage({ lotCode: 'lot-outdoor', slotCode: 'A02', floorNumber: 0 });
      });

      // Assert
      expect(screen.getAllByText('A02').length).toBeGreaterThan(0);
    });

    it('renders bottom slot selection bar with slot info and renders booking button', () => {
      renderWithLotId('lot-outdoor');
      act(() => {
        selectSlotOnPage({ lotCode: 'lot-outdoor', slotCode: 'A02', floorNumber: 0 });
      });

      // Bottom bar "Ô ĐÃ CHỌN:" should be rendered with slot information
      expect(screen.getByText(/Ô đã chọn:/i)).toBeInTheDocument();
      expect(screen.getAllByText('A02').length).toBeGreaterThan(0);

      // Confirm booking button in bottom bar should be present
      const confirmBtn = screen.getByRole('button', { name: /Xác nhận đặt/i });
      expect(confirmBtn).toBeInTheDocument();

      // Top-left floating button has been removed to avoid duplicate action buttons
      expect(screen.queryByRole('button', { name: /Đặt chỗ ô A02/i })).not.toBeInTheDocument();
    });

    it('passes the originating detail route, address, and EV slot type to the booking page', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({ role: 'user', isLoggedIn: true });

      render(
        <MemoryRouter initialEntries={['/lots/lot-central?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
            <Route path="/booking" element={<LocationCapture />} />
          </Routes>
        </MemoryRouter>
      );
      await act(async () => {
        await Promise.resolve();
      });

      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'EV-01', floorNumber: 0 });
      });
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt/i }));

      const location = screen.getByTestId('current-location');
      const params = new URLSearchParams(location.getAttribute('data-search') || '');
      expect(location).toHaveTextContent('/booking');
      expect(params.get('lotRouteId')).toBe('lot-central');
      expect(params.get('lotAddress')).toBe('332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam');
      expect(params.get('slotType')).toBe('ev');

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    });
  });
});
