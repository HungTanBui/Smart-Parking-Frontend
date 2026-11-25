import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import LotOverviewPage from '../LotOverviewPage';
import { OPEN_NAVI_CHAT, selectSlotOnPage } from '@/components/lot-detail/naviSlot';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { bookingService } from '@/services/api/booking.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { sensorService } from '@/services/api/sensor.service';
import { SignalRService } from '@/services/realtime/signalr.service';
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
  normalizeSlotStatus: (status: any) => {
    if (typeof status === 'number') {
      return (['available', 'occupied', 'reserved', 'maintenance'][status] ?? 'available');
    }
    return String(status ?? 'available').toLowerCase();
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
  default: ({ lotId, floorId, selectedSlotId, slotStatusOverrides }: any) => (
    <div
      data-testid="mock-indoor-svg-map"
      data-floor={floorId}
      data-selected={selectedSlotId ?? ''}
      data-overrides={slotStatusOverrides ? JSON.stringify(slotStatusOverrides) : ''}
    >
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

  it('renders 3D ParkingCanvas when mode is set to 3D for outdoor lot', async () => {
    renderWithLotId('lot-outdoor', '?view=3d');

    expect(await screen.findByTestId('mock-parking-canvas')).toBeInTheDocument();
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

  describe('Time-Range Availability Filter & Slot Schedules', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([]);
    });

    it('filters slot availability by time range, blocks conflicting slots, and carries schedule to /booking', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({ role: 'user', isLoggedIn: true });

      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const yyyy = tomorrow.getFullYear();
      const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const dd = String(tomorrow.getDate()).padStart(2, '0');
      const targetDate = `${yyyy}-${mm}-${dd}`;

      const bookedStartIso = new Date(`${targetDate}T13:30:00`).toISOString();
      const bookedEndIso = new Date(`${targetDate}T15:30:00`).toISOString();

      const occupiedSlot = { id: 'slot-a02', slotCode: 'A-02', floorId: 'f0', zoneName: 'Zone A', status: 1, slotType: 0 } as any;
      const physicalSlots = [
        { id: 'slot-a01', slotCode: 'A-01', floorId: 'f0', zoneName: 'Zone A', status: 0, slotType: 0 } as any,
        { id: 'slot-ev01', slotCode: 'EV-01', floorId: 'f0', zoneName: 'Zone EV', status: 0, slotType: 1 } as any,
      ];
      vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([...physicalSlots, occupiedSlot]);

      const availSpy = vi.spyOn(bookingService, 'getAvailability').mockResolvedValue([
        { id: 'slot-a02', slotCode: 'A-02', floorNumber: 0, zoneName: 'Zone A', slotType: 'car4' },
        {
          id: 'slot-ev01',
          slotCode: 'EV-01',
          floorNumber: 0,
          zoneName: 'Zone EV',
          slotType: 'ev',
        },
      ]);
      const schedSpy = vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([
        {
          slotCode: 'A-01',
          normalizedSlotCode: 'A01',
          startTime: bookedStartIso,
          endTime: bookedEndIso,
          startDate: targetDate,
          startTimeLocal: '13:30',
          endDate: targetDate,
          endTimeLocal: '15:30',
        },
      ]);

      render(
        <MemoryRouter initialEntries={['/lots/lot-central?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
            <Route path="/booking" element={<LocationCapture />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByTestId('time-range-filter-bar')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Ngày bắt đầu lọc'), { target: { value: targetDate } });
      fireEvent.change(screen.getByLabelText('Giờ bắt đầu lọc'), { target: { value: '14:00' } });
      fireEvent.change(screen.getByLabelText('Ngày kết thúc lọc'), { target: { value: targetDate } });
      fireEvent.change(screen.getByLabelText('Giờ kết thúc lọc'), { target: { value: '16:00' } });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Lọc chỗ trống/i }));
      });

      await waitFor(() => {
        expect(screen.getByTestId('time-filter-active-summary')).toBeInTheDocument();
      });

      expect(availSpy).toHaveBeenCalled();
      expect(schedSpy).toHaveBeenCalled();

      const mapEl = screen.getByTestId('mock-indoor-svg-map');
      const overrides = JSON.parse(mapEl.getAttribute('data-overrides') || '{}');
      expect(overrides['A01']).toBe('reserved');
      expect(overrides['A02']).toBe('occupied');
      expect(overrides['EV01']).toBe('available');

      const checkedOutSlot = { ...occupiedSlot, status: 0 };
      vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([...physicalSlots, checkedOutSlot]);
      act(() => {
        vi.mocked(SignalRService.onSlotStatusChanged).mock.lastCall?.[0](checkedOutSlot);
      });
      await waitFor(() => {
        const currentOverrides = JSON.parse(mapEl.getAttribute('data-overrides') || '{}');
        expect(currentOverrides['A02']).toBe('available');
        expect(currentOverrides['A01']).toBe('reserved');
      });

      // Select conflicting slot A-01 -> shows schedule & disables booking
      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'A-01', floorNumber: 0 });
      });
      await waitFor(() => {
        expect(screen.getByTestId('selected-spot-schedules')).toBeInTheDocument();
      });
      expect(screen.getByText('13:30 – 15:30')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xác nhận đặt/i })).toBeDisabled();

      // Switch to available slot EV-01 and confirm booking -> carries time window params
      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'EV-01', floorNumber: 0 });
      });
      const confirmBtn = screen.getByRole('button', { name: /Xác nhận đặt/i });
      expect(confirmBtn).not.toBeDisabled();
      fireEvent.click(confirmBtn);

      const location = screen.getByTestId('current-location');
      const params = new URLSearchParams(location.getAttribute('data-search') || '');
      expect(location).toHaveTextContent('/booking');
      expect(params.get('startDate')).toBe(targetDate);
      expect(params.get('startTime')).toBe('14:00');
      expect(params.get('endDate')).toBe(targetDate);
      expect(params.get('endTime')).toBe('16:00');

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    });

    it('clears active time filter overrides when clicking Xem trực tiếp', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const yyyy = tomorrow.getFullYear();
      const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const dd = String(tomorrow.getDate()).padStart(2, '0');
      const targetDate = `${yyyy}-${mm}-${dd}`;

      vi.spyOn(bookingService, 'getAvailability').mockResolvedValue([]);
      vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([]);

      render(
        <MemoryRouter initialEntries={['/lots/lot-central?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText('Ngày bắt đầu lọc'), { target: { value: targetDate } });
      fireEvent.change(screen.getByLabelText('Giờ bắt đầu lọc'), { target: { value: '10:00' } });
      fireEvent.change(screen.getByLabelText('Ngày kết thúc lọc'), { target: { value: targetDate } });
      fireEvent.change(screen.getByLabelText('Giờ kết thúc lọc'), { target: { value: '12:00' } });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Lọc chỗ trống/i }));
      });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Xem trực tiếp/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Xem trực tiếp/i }));
      expect(screen.queryByTestId('time-filter-active-summary')).not.toBeInTheDocument();
    });

    it('highlights upcoming confirmed bookings on the live customer map even before applying time filter', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({ role: 'user', isLoggedIn: true });

      const futureStart = new Date(Date.now() + 30 * 60_000);
      const futureEnd = new Date(Date.now() + 3.5 * 60 * 60_000);
      const localDate = `${futureStart.getFullYear()}-${String(futureStart.getMonth() + 1).padStart(2, '0')}-${String(futureStart.getDate()).padStart(2, '0')}`;
      const endDate = `${futureEnd.getFullYear()}-${String(futureEnd.getMonth() + 1).padStart(2, '0')}-${String(futureEnd.getDate()).padStart(2, '0')}`;
      const startTimeLocal = `${String(futureStart.getHours()).padStart(2, '0')}:${String(futureStart.getMinutes()).padStart(2, '0')}`;
      const endTimeLocal = `${String(futureEnd.getHours()).padStart(2, '0')}:${String(futureEnd.getMinutes()).padStart(2, '0')}`;

      vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([
        {
          slotCode: 'A02',
          normalizedSlotCode: 'A02',
          startTime: futureStart.toISOString(),
          endTime: futureEnd.toISOString(),
          startDate: localDate,
          startTimeLocal,
          endDate,
          endTimeLocal,
        },
      ]);

      render(
        <MemoryRouter initialEntries={['/lots/lot-central?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        const mapEl = screen.getByTestId('mock-indoor-svg-map');
        const overrides = JSON.parse(mapEl.getAttribute('data-overrides') || '{}');
        expect(overrides['A02']).toBe('reserved_if_available');
      });

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    });

    it('highlights upcoming bookings on the live staff map and shows booked time badges on click', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({
        role: 'staff',
        isLoggedIn: true,
        assignedLots: [{ id: 'lot-central', code: 'bai-xe-nguyen-hue', name: 'Bãi xe nhiều tầng A' }],
      });

      const futureStart = new Date(Date.now() + 45 * 60_000);
      const futureEnd = new Date(Date.now() + 2.5 * 60 * 60_000);
      const localDate = `${futureStart.getFullYear()}-${String(futureStart.getMonth() + 1).padStart(2, '0')}-${String(futureStart.getDate()).padStart(2, '0')}`;
      const endDate = `${futureEnd.getFullYear()}-${String(futureEnd.getMonth() + 1).padStart(2, '0')}-${String(futureEnd.getDate()).padStart(2, '0')}`;
      const pad = (n: number) => String(n).padStart(2, '0');
      const startTimeLocal = `${pad(futureStart.getHours())}:${pad(futureStart.getMinutes())}`;
      const endTimeLocal = `${pad(futureEnd.getHours())}:${pad(futureEnd.getMinutes())}`;

      vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([
        {
          slotCode: 'A02',
          normalizedSlotCode: 'A02',
          startTime: futureStart.toISOString(),
          endTime: futureEnd.toISOString(),
          startDate: localDate,
          startTimeLocal,
          endDate,
          endTimeLocal,
        },
      ]);

      render(
        <MemoryRouter initialEntries={['/staff/map']}>
          <Routes>
            <Route path="/staff/map" element={<LotOverviewPage isStaffView={true} staffLotId="lot-central" />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        const mapEl = screen.getByTestId('mock-indoor-svg-map');
        const overrides = JSON.parse(mapEl.getAttribute('data-overrides') || '{}');
        expect(overrides['A02']).toBe('reserved_if_available');
      });

      act(() => {
        selectSlotOnPage({ lotCode: 'bai-xe-nguyen-hue', slotCode: 'A02', floorNumber: 0 });
      });

      await waitFor(() => {
        expect(screen.getByTestId('selected-spot-schedules')).toBeInTheDocument();
      });
      expect(screen.getByText(new RegExp(`${startTimeLocal}.*${endTimeLocal}`))).toBeInTheDocument();

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
        assignedLots: previousUser.assignedLots,
      });
    });
  });

  describe('Remember Selected Lot Across Page Switches', () => {
    afterEach(() => {
      window.sessionStorage.clear();
      useParkingLotStore.getState().setRememberedLotPath(null);
    });

    it('remembers current lot across tab switches and only returns to /find when clicking Quay lại', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({ role: 'user', isLoggedIn: true });

      render(
        <MemoryRouter initialEntries={['/lots/lot-outdoor?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
            <Route path="/vehicles" element={<LotDetailHeader activeTab="vehicles" />} />
            <Route path="/find" element={<LocationCapture />} />
          </Routes>
        </MemoryRouter>
      );

      expect(useParkingLotStore.getState().rememberedLotPath).toBe('/lots/lot-outdoor?view=2d');

      // Switch to Xe page -> lot remains remembered
      fireEvent.click(screen.getByRole('button', { name: 'Xe' }));
      expect(useParkingLotStore.getState().rememberedLotPath).toBe('/lots/lot-outdoor?view=2d');

      // Click Tìm bãi from Xe page -> returns directly to /lots/lot-outdoor?view=2d, NOT /find
      fireEvent.click(screen.getByRole('button', { name: 'Tìm bãi' }));
      await waitFor(() => {
        expect(screen.getByText('Bãi xe ngoài trời B')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('current-location')).not.toBeInTheDocument();

      // Click Quay lại inside LotDetailSidebar -> clears remembered lot and navigates to /find
      fireEvent.click(screen.getByRole('button', { name: /Quay lại/i }));
      expect(useParkingLotStore.getState().rememberedLotPath).toBeNull();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/find');

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    });

    it('never flashes Lot A fallback while loading another lot and preserves cached lot info across tab switches', async () => {
      const previousUser = useUserStore.getState();
      useUserStore.setState({ role: 'user', isLoggedIn: true });

      let resolveDeferred!: (val: any) => void;
      const deferredInfo = new Promise<any>((res) => {
        resolveDeferred = res;
      });
      vi.mocked(ParkingSpotService.getFacilityInfo).mockImplementationOnce(() => deferredInfo);

      render(
        <MemoryRouter initialEntries={['/lots/lot-diagonal?view=2d']}>
          <Routes>
            <Route path="/lots/:lotId" element={<LotOverviewPage />} />
            <Route path="/vehicles" element={<LotDetailHeader activeTab="vehicles" />} />
          </Routes>
        </MemoryRouter>
      );

      // While getFacilityInfo is still pending: Lot A must NOT flash in the sidebar
      expect(screen.queryByText('Bãi xe nhiều tầng A')).not.toBeInTheDocument();
      expect(screen.queryByText(/332 Tô Hiến Thành/)).not.toBeInTheDocument();
      expect(screen.getByLabelText('Đang tải thông tin bãi xe')).toBeInTheDocument();

      // Resolve with Lot D info
      await act(async () => {
        resolveDeferred({
          id: 'lot-diagonal',
          code: 'lot-diagonal',
          name: 'Bãi xe ngoài trời D',
          address: '1 Võ Văn Ngân, TP. Thủ Đức',
          totalFloors: 1,
          totalCapacity: 144,
          availableSlots: 62,
          occupiedSlots: 60,
          reservedSlots: 22,
          maintenanceSlots: 0,
          floors: [{ floorNumber: 0, name: 'Ngoài trời', totalSlots: 144, availableSlots: 62 }],
        });
      });

      expect(screen.getByText('Bãi xe ngoài trời D')).toBeInTheDocument();

      // Switch to Xe page and back via Tìm bãi -> Lot D renders immediately from cache without Lot A flash
      fireEvent.click(screen.getByRole('button', { name: 'Xe' }));
      vi.mocked(ParkingSpotService.getFacilityInfo).mockImplementationOnce(() => new Promise(() => {}));
      fireEvent.click(screen.getByRole('button', { name: 'Tìm bãi' }));

      expect(screen.getByText('Bãi xe ngoài trời D')).toBeInTheDocument();
      expect(screen.queryByText('Bãi xe nhiều tầng A')).not.toBeInTheDocument();

      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    });
  });

  it('shows Giả lập IoT button for Manager and toggles IoTSimulatorPanel', async () => {
    const previousUser = useUserStore.getState();
    const statusSpy = vi.spyOn(sensorService, 'getStatus').mockResolvedValue({
      enabled: true,
      isConnected: false,
      brokerHost: 'localhost',
      brokerPort: 1883,
      topicFilter: 'smartparking/+/+/sensors/+',
      autoSimulationEnabled: false,
      autoSimulationIntervalSeconds: 5,
      messagesProcessed: 0,
      isSubscribed: false,
    });
    const feedSpy = vi.spyOn(sensorService, 'getTelemetryFeed').mockResolvedValue([]);

    useUserStore.setState({ isLoggedIn: true, role: 'manager' });
    try {
      renderWithLotId('lot-outdoor', '?view=2d');

      const toggleBtn = await screen.findByRole('button', { name: /Giả lập IoT/i });
      expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(toggleBtn);
      expect(await screen.findByLabelText('Bảng điều khiển giả lập cảm biến IoT')).toBeInTheDocument();
      expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    } finally {
      statusSpy.mockRestore();
      feedSpy.mockRestore();
      useUserStore.setState({
        role: previousUser.role,
        isLoggedIn: previousUser.isLoggedIn,
      });
    }
  });
});
