import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import FindParkingPage from '../FindParkingPage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

let mockOutdoorSlots = 68;
let triggerSlotStatusChange: (() => void) | null = null;

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn((cb) => {
      triggerSlotStatusChange = cb;
      return () => {
        triggerSlotStatusChange = null;
      };
    }),
    onFloorCapacityChanged: vi.fn(() => () => {}),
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
    expect(screen.getByText('2 bãi xe')).toBeInTheDocument();

    // 2 lots in sidebar
    expect(screen.getAllByText('Bãi xe nhiều tầng A').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bãi xe ngoài trời B').length).toBeGreaterThan(0);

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
    expect(screen.getByText('550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam')).toBeInTheDocument();
    expect(screen.getByText('68 chỗ trống')).toBeInTheDocument();
  });

  it('should close adjacent detail tab and remove active selection styling when clicking close button', async () => {
    const { container } = render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Initially active lot has emerald left border
    expect(container.querySelector('.border-l-emerald-600')).toBeInTheDocument();

    const closeBtn = screen.getByTitle('Đóng tab chi tiết');
    fireEvent.click(closeBtn);

    // Active border should disappear immediately or upon close
    expect(container.querySelector('.border-l-emerald-600')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByTitle('Đóng tab chi tiết')).not.toBeInTheDocument();
    });
  });

  it('should navigate to lot detail page when clicking "Đặt chỗ"', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const ctaBtn = screen.getByTestId('btn-book-lot');
    fireEvent.click(ctaBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-central');

    // Switch to outdoor lot and click CTA
    fireEvent.click(screen.getAllByText('Bãi xe ngoài trời B')[0]);
    fireEvent.click(screen.getByTestId('btn-book-lot'));

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-outdoor');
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

  it('should toggle between map and satellite tile layers', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const satelliteBtn = screen.getByText('Vệ tinh');
    fireEvent.click(satelliteBtn);

    const mapBtn = screen.getByText('Bản đồ');
    expect(mapBtn).toBeInTheDocument();
  });

  it('should open and close the image lightbox modal via close button and Escape key', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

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

  it('should synchronize live available spots from API and update in realtime when SignalR fires', async () => {
    mockOutdoorSlots = 55;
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
    mockOutdoorSlots = 54;
    triggerSlotStatusChange?.();

    await waitFor(() => {
      expect(screen.getByText('54 chỗ trống')).toBeInTheDocument();
    });
  });
});

