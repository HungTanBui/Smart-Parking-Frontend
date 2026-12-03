import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import FindParkingPage from '../FindParkingPage';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import type { ParkingLot } from '@/domain/entities/parking-lot.entity';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

let mockOutdoorSlots = 68;
let triggerSlotStatusChange: ((slot: { parkingLotId: string; floorId: string }) => void) | null = null;
let triggerFloorChange: ((floorId: string) => void) | null = null;
let triggerReconnect: (() => void) | null = null;

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn((cb) => {
      triggerSlotStatusChange = cb;
      return () => {
        triggerSlotStatusChange = null;
      };
    }),
    onFloorCapacityChanged: vi.fn((cb) => {
      triggerFloorChange = cb;
      return () => { triggerFloorChange = null; };
    }),
    onReconnected: vi.fn((cb) => {
      triggerReconnect = cb;
      return () => { triggerReconnect = null; };
    }),
  },
}));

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
          availableSlots: mockOutdoorSlots,
          occupiedSlots: 232 - mockOutdoorSlots,
          reservedSlots: 56,
          maintenanceSlots: 0,
        });
      }
      return Promise.resolve({
        id: 'lot-central',
        name: 'Bãi xe nhiều tầng A',
        code: 'bai-xe-nguyen-hue',
        address: '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam',
        totalFloors: 4,
        totalCapacity: 120,
        availableSlots: 12,
        occupiedSlots: 98,
        reservedSlots: 10,
        maintenanceSlots: 0,
      });
    }),
  },
}));

describe('FindParkingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOutdoorSlots = 68;
    sessionStorage.clear();
  });

  it('selects the exact lot linked from a parking session by its server ID', async () => {
    const lotId = '66c5fed3-58fd-4f25-b177-122b0061197b';
    const facility = vi.mocked(ParkingSpotService.getFacilityInfo);
    const original = facility.getMockImplementation()!;
    facility.mockImplementation(async code => {
      const result = await original(code);
      return code === 'lot-outdoor' && result ? { ...result, id: lotId } : result;
    });
    const getLot = vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null);
    try {
      const { container } = render(
        <MemoryRouter initialEntries={[`/find?lotId=${lotId}`]}>
          <FindParkingPage />
        </MemoryRouter>
      );
      await waitFor(() => expect(container.querySelector('[aria-pressed="true"]')).toHaveTextContent('Bãi xe ngoài trời B'));
      expect(screen.getByTitle('Đóng tab chi tiết')).toBeInTheDocument();
    } finally {
      getLot.mockRestore();
      facility.mockImplementation(original);
    }
  });

  it('shows the linked lot even when it is outside the featured map list', async () => {
    const lotId = 'cd2a3a71-57fa-4fed-8caf-c36fd921158d';
    const getLot = vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue({
      id: lotId, code: 'bai-phien-do', name: 'Bãi từ phiên đỗ', address: '20 Võ Văn Ngân',
      latitude: 10.83, longitude: 106.76, status: 'Open', isActive: true, is24Hours: true,
      isCovered: false, totalFloors: 1, totalCapacity: 20, slots: { total: 20, available: 10 },
    } as ParkingLot);
    const getPrice = vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(null);
    try {
      const { container } = render(
        <MemoryRouter initialEntries={[`/find?lotId=${lotId}`]}>
          <FindParkingPage />
        </MemoryRouter>
      );
      await waitFor(() => expect(container.querySelector('[aria-pressed="true"]')).toHaveTextContent('Bãi từ phiên đỗ'));
      expect(screen.getByTitle('Đóng tab chi tiết')).toBeInTheDocument();
      expect(getLot).toHaveBeenCalledWith(lotId);
    } finally {
      getLot.mockRestore();
      getPrice.mockRestore();
    }
  });

  it('should render search bar, 2 parking lots, and header correctly', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Search bar
    expect(screen.getByPlaceholderText('Tìm bãi xe gần bạn')).toBeInTheDocument();

    // Section title
    expect(screen.getByText('Gần bạn')).toBeInTheDocument();
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();

    // Lots in sidebar
    expect(screen.getAllByText('Bãi xe nhiều tầng A').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bãi xe ngoài trời B').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Bãi xe ngầm C/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Bãi xe ngoài trời D/).length).toBeGreaterThan(0);

    // Check map controls
    expect(screen.getByTitle('Phóng to')).toBeInTheDocument();
  });

  it('should switch active lot when clicking on Bãi xe ngoài trời B', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Find card for Bãi xe ngoài trời B in sidebar
    const lotBCard = screen.getAllByText('Bãi xe ngoài trời B')[0];
    fireEvent.click(lotBCard);

    // Floating card should display Bãi xe ngoài trời B details
    expect(screen.getAllByText('550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam').length).toBeGreaterThan(0);
    expect(screen.getByText('68 chỗ trống')).toBeInTheDocument();
  });

  it('should close adjacent detail tab and remove active selection styling when clicking close button', async () => {
    const { container } = render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Select lot A first to open detail
    fireEvent.click(screen.getAllByText('Bãi xe nhiều tầng A')[0]);

    // Active lot (Bãi xe nhiều tầng A) uses soft primary selection styling and aria-pressed
    const activeCard = container.querySelector('[aria-pressed="true"]');
    expect(activeCard).toBeInTheDocument();
    expect(activeCard?.className).toContain('bg-[var(--primary-soft)]');

    const closeBtn = screen.getByTitle('Đóng tab chi tiết');
    fireEvent.click(closeBtn);

    // Active selection state should disappear immediately or upon close
    expect(container.querySelector('[aria-pressed="true"]')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByTitle('Đóng tab chi tiết')).not.toBeInTheDocument();
    });
  });

  it('should navigate to view lot page when clicking "Đặt chỗ"', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Select lot A to open detail
    fireEvent.click(screen.getAllByText('Bãi xe nhiều tầng A')[0]);

    const ctaBtn = screen.getByTestId('btn-book-lot');
    fireEvent.click(ctaBtn);

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/^\/lots\//)
    );

    // Switch to outdoor lot and click CTA
    fireEvent.click(screen.getAllByText('Bãi xe ngoài trời B')[0]);
    fireEvent.click(screen.getByTestId('btn-book-lot'));

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/^\/lots\//)
    );
  });

  it('should show instant search suggestions when typing and select a result', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText('Tìm bãi xe gần bạn');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Cách Mạng Tháng Tám' } });

    // Autocomplete dropdown appears
    expect(screen.getByText(/Kết quả tìm kiếm/i)).toBeInTheDocument();
    const suggestions = screen.getAllByText('550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam');
    expect(suggestions.length).toBeGreaterThan(0);

    // Click on suggestion
    fireEvent.click(suggestions[0]);

    // Detail tab is shown
    expect(screen.getByTitle('Đóng tab chi tiết')).toBeInTheDocument();
  });

  it('should navigate to lot directly on double click', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const lotBCard = screen.getAllByText('Bãi xe ngoài trời B')[0];
    fireEvent.doubleClick(lotBCard);

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-outdoor');
  });

  it('should open and close adjacent detail drawer when clicking lot card and close button', async () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Click on lot card to ensure detail tab is open
    const lotBCard = screen.getAllByText('Bãi xe ngoài trời B')[0];
    fireEvent.click(lotBCard);

    expect(screen.getByTitle('Đóng tab chi tiết')).toBeInTheDocument();

    // Click close button
    const closeBtn = screen.getByTitle('Đóng tab chi tiết');
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByTitle('Đóng tab chi tiết')).not.toBeInTheDocument();
    });
  });

  it('should render map zoom and recenter controls', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const zoomInBtn = screen.getByTitle('Phóng to');
    expect(zoomInBtn).toBeInTheDocument();
    fireEvent.click(zoomInBtn);

    const zoomOutBtn = screen.getByTitle('Thu nhỏ');
    expect(zoomOutBtn).toBeInTheDocument();
    fireEvent.click(zoomOutBtn);
  });

  it('should open and close the image lightbox modal via close button and Escape key', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Select lot A to open detail
    fireEvent.click(screen.getAllByText('Bãi xe nhiều tầng A')[0]);

    // Click on lot image in detail panel to open modal
    const imageHero = screen.getByTitle('Nhấn để phóng to ảnh bãi xe');
    fireEvent.click(imageHero);

    // Modal is visible
    expect(screen.getByText(/Hình ảnh thực tế/i)).toBeInTheDocument();
    const closeImageBtn = screen.getByTitle('Đóng xem ảnh');
    expect(closeImageBtn).toBeInTheDocument();

    // Click close button
    fireEvent.click(closeImageBtn);
    expect(screen.queryByText(/Hình ảnh thực tế/i)).not.toBeInTheDocument();

    // Open again and close via Escape key
    fireEvent.click(imageHero);
    expect(screen.getByText(/Hình ảnh thực tế/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText(/Hình ảnh thực tế/i)).not.toBeInTheDocument();
  });

  it('should show live availability for one lot while another lot is still loading', async () => {
    mockOutdoorSlots = 55;
    const loadFacility = vi.mocked(ParkingSpotService.getFacilityInfo);
    const loadNormally = loadFacility.getMockImplementation()!;
    let finishSlowRequest: (info: null) => void = () => {};
    const slowFacility = new Promise<null>((resolve) => { finishSlowRequest = resolve; });
    loadFacility.mockImplementation((lotId) =>
      lotId === 'bai-xe-nguyen-hue' ? slowFacility : loadNormally(lotId),
    );

    try {
      render(
        <MemoryRouter>
          <FindParkingPage />
        </MemoryRouter>
      );

      expect(await screen.findByText('55 chỗ trống')).toBeInTheDocument();
    } finally {
      await act(async () => { finishSlowRequest(null); });
      loadFacility.mockImplementation(loadNormally);
    }
  });

  it('should synchronize live available spots from API and update in realtime when SignalR fires', async () => {
    mockOutdoorSlots = 55;
    const loadLots = vi.spyOn(ParkingLotService, 'getParkingLots');
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initial fetch should update available slots to 55 chỗ trống
    await waitFor(() => {
      expect(screen.getByText('55 chỗ trống')).toBeInTheDocument();
    });

    // Simulate SignalR slot status changed with a car parking (slots drop to 54)
    vi.mocked(ParkingSpotService.getFacilityInfo).mockClear();
    mockOutdoorSlots = 54;
    triggerFloorChange?.('floor-b');
    triggerSlotStatusChange?.({ parkingLotId: 'lot-outdoor', floorId: 'floor-b' });

    await waitFor(() => {
      expect(screen.getByText('54 chỗ trống')).toBeInTheDocument();
    });
    expect(ParkingSpotService.getFacilityInfo).toHaveBeenCalledExactlyOnceWith('lot-outdoor');
    expect(loadLots).not.toHaveBeenCalled();

    vi.mocked(ParkingSpotService.getFacilityInfo).mockClear();
    triggerReconnect?.();
    await waitFor(() => expect(ParkingSpotService.getFacilityInfo).toHaveBeenCalledTimes(4));
    expect(loadLots).not.toHaveBeenCalled();
    loadLots.mockRestore();
  });

  it('uses ParkingSpotService.getBatchFacilityInfo for initial multi-lot load when available', async () => {
    const getBatch = vi.fn().mockResolvedValue({
      'bai-xe-nguyen-hue': {
        id: '11111111-1111-1111-1111-111111111111',
        code: 'bai-xe-nguyen-hue',
        name: 'Bãi xe nhiều tầng A',
        availableSlots: 22,
        totalCapacity: 120,
      },
      'lot-outdoor': {
        id: '22222222-2222-2222-2222-222222222222',
        code: 'lot-outdoor',
        name: 'Bãi xe ngoài trời B',
        availableSlots: 77,
        totalCapacity: 200,
      },
    });
    (ParkingSpotService as unknown as { getBatchFacilityInfo?: typeof getBatch }).getBatchFacilityInfo = getBatch;
    try {
      render(
        <MemoryRouter>
          <FindParkingPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('77 chỗ trống')).toBeInTheDocument();
      });
      expect(getBatch).toHaveBeenCalledTimes(1);
      expect(ParkingSpotService.getFacilityInfo).not.toHaveBeenCalled();
    } finally {
      delete (ParkingSpotService as unknown as { getBatchFacilityInfo?: typeof getBatch }).getBatchFacilityInfo;
    }
  });

  it('should display green color and exact available spots for available parking lot', async () => {
    mockOutdoorSlots = 68;
    const { container } = render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('68 chỗ trống')).toBeInTheDocument();
    });

    const availTexts = container.querySelectorAll('.text-emerald-600');
    expect(availTexts.length).toBeGreaterThan(0);

    // Select lot A to view detail
    fireEvent.click(screen.getAllByText('Bãi xe nhiều tầng A')[0]);

    // Booking button is enabled
    const ctaBtn = screen.getByTestId('btn-book-lot');
    expect(ctaBtn).not.toBeDisabled();
    expect(ctaBtn).toHaveTextContent('Đặt chỗ');
  });

  it('should display red color, 0 chỗ trống, and clean lot name without HẾT CHỖ status label next to name when parking lot is full', async () => {
    mockOutdoorSlots = 0;
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // List should show 0 chỗ trống in red
    await waitFor(() => {
      expect(screen.getByText('0 chỗ trống')).toBeInTheDocument();
    });

    // Lot title should be clean and not have "HẾT CHỖ" badge next to it
    expect(screen.queryByText('HẾT CHỖ')).not.toBeInTheDocument();
    expect(screen.queryByText('SẮP HẾT')).not.toBeInTheDocument();
  });

  it('should keep red color and 0 chỗ trống status when selecting a full lot, and disable booking button with clean lot header', async () => {
    mockOutdoorSlots = 0;
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('0 chỗ trống').length).toBeGreaterThan(0);
    });

    // Click on the full lot (Bãi xe ngoài trời B)
    const lotBCard = screen.getAllByText('Bãi xe ngoài trời B')[0];
    fireEvent.click(lotBCard);

    // Detail panel must show 0 chỗ trống and honest "Hết chỗ" pill without screaming "HẾT CHỖ" next to name
    await waitFor(() => {
      expect(screen.getAllByText('0 chỗ trống').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getAllByText('Hết chỗ').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Đang mở cửa')).not.toBeInTheDocument();
    expect(screen.queryByText('HẾT CHỖ')).not.toBeInTheDocument();

    // Booking CTA button MUST be disabled with label "Đã hết chỗ"
    const ctaBtn = screen.getByTestId('btn-book-lot');
    expect(ctaBtn).toBeDisabled();
    expect(screen.getByText('Đã hết chỗ')).toBeInTheDocument();

    // Clicking disabled button should not navigate
    fireEvent.click(ctaBtn);
    expect(mockNavigate).not.toHaveBeenCalledWith('/lots/lot-outdoor');
  });

  it('should toggle multi-row wrapping and single-row scrolling with expand button', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const toggleExpandBtn = screen.getByTestId('btn-toggle-expand-filters');
    expect(toggleExpandBtn).toHaveAttribute('aria-label', 'Mở rộng bộ lọc');

    // Click to expand filters to multiple rows
    fireEvent.click(toggleExpandBtn);
    expect(toggleExpandBtn).toHaveAttribute('aria-label', 'Thu gọn bộ lọc');

    // Click again to collapse
    fireEvent.click(toggleExpandBtn);
    expect(toggleExpandBtn).toHaveAttribute('aria-label', 'Mở rộng bộ lọc');
  });

  it('should support filter toggling, clear filter button, and additional filters in dropdown', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initial state: 4 lots visible
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();

    // Click "Còn chỗ" filter chip
    const availableChip = screen.getByRole('button', { name: 'Còn chỗ' });
    fireEvent.click(availableChip);

    // Filtered to available lots only (4 lots with available spots > 0)
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();

    // Clear filter button appears
    const clearBtn = screen.getByTitle('Xóa bộ lọc');
    expect(clearBtn).toBeInTheDocument();

    // Clicking active filter chip again toggles it off (returns to 'all')
    fireEvent.click(availableChip);
    expect(screen.queryByTitle('Xóa bộ lọc')).not.toBeInTheDocument();
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();

    // Open "Bộ lọc" dropdown
    const filterBtn = screen.getByTitle('Các bộ lọc bổ sung');
    fireEvent.click(filterBtn);
    expect(screen.getByText(/Bộ lọc bổ sung/i)).toBeInTheDocument();

    // Select "Có sạc EV" filter from dropdown button
    const evOption = screen.getByRole('button', { name: /Có sạc EV/i });
    fireEvent.click(evOption);

    // Outdoor lot B, underground lot C, and diagonal lot D have EV (3 lots)
    expect(screen.getByText('3 bãi xe')).toBeInTheDocument();

    // Verify feature tags are rendered on outdoor lot
    expect(screen.getAllByText('Có sạc EV').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Có mái che').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Không gian mở').length).toBeGreaterThan(0);

    // Click "Xóa lọc" to reset
    const resetBtn = screen.getByTitle('Xóa bộ lọc');
    fireEvent.click(resetBtn);
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();
  });

  it('should toggle ascending and descending sort order when clicking sort order button', () => {
    const { container } = render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initial sort is distance: ascending (closest first: Bãi xe nhiều tầng A, then Ngoài trời B)
    const sortBtn = screen.getByTestId('btn-toggle-sort-order');
    expect(screen.getByText('Gần → Xa')).toBeInTheDocument();

    const getFirstLotTitle = () => {
      const titles = container.querySelectorAll('h3');
      return titles[0]?.textContent || '';
    };

    expect(getFirstLotTitle()).toContain('Bãi xe nhiều tầng A');

    // Click to toggle to descending (farthest first: Bãi xe ngoài trời D 8,5 km)
    fireEvent.click(sortBtn);
    expect(screen.getByText('Xa → Gần')).toBeInTheDocument();
    expect(getFirstLotTitle()).toContain('Bãi xe ngoài trời D');

    // Click again to toggle back to ascending (closest first: Bãi xe nhiều tầng A 600m)
    fireEvent.click(sortBtn);
    expect(screen.getByText('Gần → Xa')).toBeInTheDocument();
    expect(getFirstLotTitle()).toContain('Bãi xe nhiều tầng A');
  });

  it('should filter lots when clicking on tag chips such as Bãi trong nhà', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Click chip "Bãi trong nhà"
    const indoorChip = screen.getByRole('button', { name: /Bãi trong nhà/i });
    fireEvent.click(indoorChip);

    // Both Bãi xe nhiều tầng A and Bãi xe ngầm C have this tag / are indoor
    expect(screen.getByText('2 bãi xe')).toBeInTheDocument();
    expect(screen.getAllByText('Bãi xe nhiều tầng A').length).toBeGreaterThan(0);

    // Click again to toggle off
    fireEvent.click(indoorChip);
    expect(screen.getByText('4 bãi xe')).toBeInTheDocument();
  });

  it('should render locate vehicle button on map controls and trigger vehicle location', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const locateBtn = screen.getByTestId('btn-locate-vehicle');
    expect(locateBtn).toBeInTheDocument();
    expect(locateBtn).toHaveAttribute('title', 'Vị trí của tôi (GPS)');

    fireEvent.click(locateBtn);
    expect(locateBtn).toBeInTheDocument();
  });

  it('should filter parking lots within 5km and 10km Haversine radius when clicking radius chips', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initial state: shows "Gần bạn"
    expect(screen.getByText('Gần bạn')).toBeInTheDocument();

    // Click quick chip "Bán kính 5 km"
    const radius5kmChip = screen.getByTestId('filter-radius-5km');
    expect(radius5kmChip).toBeInTheDocument();
    fireEvent.click(radius5kmChip);

    // Header updates to "Bán kính 5 km" and shows Đường chim bay badge
    expect(screen.getAllByText('Bán kính 5 km').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Đường chim bay')).toBeInTheDocument();

    // Click quick chip "Bán kính 10 km"
    const radius10kmChip = screen.getByTestId('filter-radius-10km');
    expect(radius10kmChip).toBeInTheDocument();
    fireEvent.click(radius10kmChip);

    // Header updates to "Bán kính 10 km"
    expect(screen.getAllByText('Bán kính 10 km').length).toBeGreaterThanOrEqual(2);

    // Click 10km chip again to toggle off
    fireEvent.click(radius10kmChip);
    expect(screen.getByText('Gần bạn')).toBeInTheDocument();
  });

  it('should support selecting Haversine radius options from filter dropdown', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Open filter dropdown
    const filterBtn = screen.getByTitle('Các bộ lọc bổ sung');
    fireEvent.click(filterBtn);

    // Click option "≤ 5 km"
    const opt5km = screen.getByTestId('radius-opt-5000');
    expect(opt5km).toBeInTheDocument();
    fireEvent.click(opt5km);

    // Header updates to "Bán kính 5 km"
    expect(screen.getAllByText('Bán kính 5 km').length).toBeGreaterThanOrEqual(1);

    // Reset with "Tất cả" in the open dropdown
    const optAll = screen.getByTestId('radius-opt-all');
    fireEvent.click(optAll);
    expect(screen.getByText('Gần bạn')).toBeInTheDocument();
  });

  // ── US-3.2: Filter & Sort Tests ──────────────────────────────────────────

  it('should filter lots by hourly price range (≤ 20k/h chip & dropdown)', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initial: both lots are visible
    expect(screen.getByTestId('lot-card-lot-central')).toBeInTheDocument();
    expect(screen.getByTestId('lot-card-lot-outdoor')).toBeInTheDocument();

    // Click quick chip "Giá ≤ 20k/h"
    const priceChip = screen.getByTestId('filter-price-under20k');
    expect(priceChip).toBeInTheDocument();
    fireEvent.click(priceChip);

    // Both lots have hourlyPrice <= 20000 (central: 20000, outdoor: 15000), so both still match
    expect(screen.getByTestId('lot-card-lot-central')).toBeInTheDocument();
    expect(screen.getByTestId('lot-card-lot-outdoor')).toBeInTheDocument();

    // Open filter dropdown and select price range "≥ 40.000 đ/h"
    const filterBtn = screen.getByTitle('Các bộ lọc bổ sung');
    fireEvent.click(filterBtn);
    const optAbove40k = screen.getByTestId('price-opt-above40k');
    fireEvent.click(optAbove40k);

    // Neither lot is >= 40000, so empty state is shown
    expect(screen.queryByTestId('lot-card-lot-central')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lot-card-lot-outdoor')).not.toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy bãi đỗ xe phù hợp')).toBeInTheDocument();

    // Reset with "Tất cả giá"
    const optAllPrice = screen.getByTestId('price-opt-all');
    fireEvent.click(optAllPrice);
    expect(screen.getByTestId('lot-card-lot-central')).toBeInTheDocument();
    expect(screen.getByTestId('lot-card-lot-outdoor')).toBeInTheDocument();
  });

  it('should sort lots by hourly price ascending (cheap first) and descending (expensive first)', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const sortTrigger = screen.getByRole('button', { name: 'Sắp xếp theo' });
    expect(sortTrigger).toBeInTheDocument();
    expect(sortTrigger).toHaveTextContent('Khoảng cách');

    // Open dropdown and select "Giá theo giờ"
    fireEvent.click(sortTrigger);
    const priceOption = screen.getByRole('button', { name: 'Giá theo giờ' });
    expect(priceOption.className).toContain('hover:bg-[var(--primary-soft)]');
    fireEvent.click(priceOption);
    expect(sortTrigger).toHaveTextContent('Giá theo giờ');

    // Default price order is asc ("Rẻ → Đắt"): 15k lots (outdoor, diagonal) appear before 20k lots (central, underground)
    expect(screen.getByText('Rẻ → Đắt')).toBeInTheDocument();
    const cards = screen.getAllByTestId(/^lot-card-/);
    expect(cards[0]).toHaveAttribute('data-testid', 'lot-card-lot-outdoor');
    expect(cards[1]).toHaveAttribute('data-testid', 'lot-card-lot-diagonal');

    // Click sort toggle button to switch to desc ("Đắt → Rẻ"): 20k lots (central, underground) appear before 15k lots
    const toggleBtn = screen.getByTestId('btn-toggle-sort-order');
    fireEvent.click(toggleBtn);
    expect(screen.getByText('Đắt → Rẻ')).toBeInTheDocument();

    const descCards = screen.getAllByTestId(/^lot-card-/);
    expect(descCards[0]).toHaveAttribute('data-testid', 'lot-card-lot-central');
    expect(descCards[1]).toHaveAttribute('data-testid', 'lot-card-lot-underground');
  });

  it('should display EV badge on lot card with EV charging station', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // lot-outdoor has hasEV: true -> badge should exist
    expect(screen.getByTestId('badge-ev-lot-outdoor')).toBeInTheDocument();

    // lot-central has hasEV: false -> badge should not exist
    expect(screen.queryByTestId('badge-ev-lot-central')).not.toBeInTheDocument();
  });

  it('should filter lots using dual-range slider (min & max handles)', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Open filter dropdown popover
    const filterBtn = screen.getByTitle('Các bộ lọc bổ sung');
    fireEvent.click(filterBtn);

    const minSlider = screen.getByTestId('slider-price-min') as HTMLInputElement;
    const maxSlider = screen.getByTestId('slider-price-max') as HTMLInputElement;
    expect(minSlider).toBeInTheDocument();
    expect(maxSlider).toBeInTheDocument();

    // Set min price to 18.000: lot-outdoor (15k) is filtered out, lot-central (20k) remains
    fireEvent.change(minSlider, { target: { value: '18000' } });
    expect(screen.getByTestId('lot-card-lot-central')).toBeInTheDocument();
    expect(screen.queryByTestId('lot-card-lot-outdoor')).not.toBeInTheDocument();

    // Set min price to 0 and max price to 16.000: lot-central (20k) is filtered out, lot-outdoor (15k) remains
    fireEvent.change(minSlider, { target: { value: '0' } });
    fireEvent.change(maxSlider, { target: { value: '16000' } });
    expect(screen.queryByTestId('lot-card-lot-central')).not.toBeInTheDocument();
    expect(screen.getByTestId('lot-card-lot-outdoor')).toBeInTheDocument();

    // Reset via "Đặt lại" button
    const resetBtn = screen.getByText('Đặt lại');
    fireEvent.click(resetBtn);
    expect(screen.getByTestId('lot-card-lot-central')).toBeInTheDocument();
    expect(screen.getByTestId('lot-card-lot-outdoor')).toBeInTheDocument();
  });

  it('should render search toggle button by default and toggle search sidebar visibility', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // By default, search sidebar is closed and search toggle button is rendered
    const toggleSearchBtn = screen.getByTestId('btn-toggle-search-mobile');
    expect(toggleSearchBtn).toBeInTheDocument();

    // Clicking search button opens search sidebar and reveals close button
    fireEvent.click(toggleSearchBtn);
    const closeSearchPanelBtn = screen.getByTestId('btn-close-search-panel');
    expect(closeSearchPanelBtn).toBeInTheDocument();

    // Close button inside search panel closes sidebar and restores search button
    fireEvent.click(closeSearchPanelBtn);
    expect(screen.getByTestId('btn-toggle-search-mobile')).toBeInTheDocument();
  });

  it('should initialize in unsearched state with no lot selected and detail panel closed', () => {
    const { container } = render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Search input is empty
    const searchInput = screen.getByPlaceholderText('Tìm bãi xe gần bạn') as HTMLInputElement;
    expect(searchInput.value).toBe('');

    // Detail panel and booking button are not in DOM initially
    expect(screen.queryByTitle('Đóng tab chi tiết')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-book-lot')).not.toBeInTheDocument();

    // No lot card has active selection border
    expect(container.querySelector('.border-l-emerald-600')).not.toBeInTheDocument();

    // Both lots are rendered in list
    expect(screen.getAllByText('Bãi xe ngoài trời B').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bãi xe nhiều tầng A').length).toBeGreaterThan(0);
  });
});



