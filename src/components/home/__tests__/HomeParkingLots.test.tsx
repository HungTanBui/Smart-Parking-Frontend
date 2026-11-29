import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomeParkingLots, type HomeSearch } from '../HomeParkingLots';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { bookingService } from '@/services/api/booking.service';
import type { ParkingLot } from '@/domain/entities/parking-lot.entity';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';

vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: {
    getParkingLots: vi.fn(),
    getCurrentPricing: vi.fn(),
  },
}));

vi.mock('@/services/api/booking.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/booking.service')>(
    '@/services/api/booking.service'
  );
  return {
    ...actual,
    bookingService: {
      ...actual.bookingService,
      getAvailability: vi.fn(),
    },
  };
});

const makeLot = (overrides: Partial<ParkingLot>): ParkingLot => ({
  id: 'lot-1',
  name: 'Bãi Xe Trung Tâm',
  code: 'bai-xe-nguyen-hue',
  address: '12 Nguyễn Huệ, Q1',
  latitude: 10.774,
  longitude: 106.703,
  status: 'Open',
  isActive: true,
  totalFloors: 2,
  totalCapacity: 100,
  width: 86,
  depth: 42,
  floorHeight: 3.8,
  hourlyPrice: 15000,
  is24Hours: true,
  isCovered: true,
  hasEvCharging: true,
  distanceText: '1.2 km',
  slots: { available: 18, total: 100, occupied: 80, reserved: 2, maintenance: 0, occupancyRate: 80 },
  ...overrides,
});

const samplePricing: LotPricingPolicy = {
  id: 'p-1',
  lotId: 'lot-1',
  name: 'Giá chuẩn',
  vehicleType: 'car',
  firstBlockMinutes: 60,
  firstBlockPrice: 20000,
  hourlyPrice: 15000,
  isActive: true,
} as unknown as LotPricingPolicy;

describe('HomeParkingLots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-05-15T09:00:00+07:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads multi-page parking lots in discovery mode and renders all status/badge/pricing variants', async () => {
    vi.mocked(ParkingLotService.getParkingLots)
      .mockResolvedValueOnce({
        items: [
          makeLot({ id: 'lot-1', code: 'bai-xe-nguyen-hue', status: 'Open' }),
          makeLot({
            id: 'lot-2',
            code: 'lot-maint',
            name: 'Bãi Bảo Trì',
            status: 'Maintenance',
            is24Hours: false,
            isCovered: false,
            hasEvCharging: false,
            distanceText: undefined,
            hourlyPrice: 12000,
            slots: undefined,
          }),
        ],
        totalCount: 3,
        page: 1,
        pageSize: 12,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        items: [
          makeLot({
            id: 'lot-3',
            code: '',
            name: 'Bãi Đóng Cửa',
            status: 'Closed' as ParkingLot['status'],
            hourlyPrice: undefined,
            slots: undefined,
          }),
        ],
        totalCount: 3,
        page: 2,
        pageSize: 12,
        totalPages: 2,
      });

    vi.mocked(ParkingLotService.getCurrentPricing)
      .mockResolvedValueOnce(samplePricing)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    render(
      <MemoryRouter>
        <HomeParkingLots />
      </MemoryRouter>
    );

    expect(screen.getByText('Đang tải bãi đỗ…')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Bãi Xe Trung Tâm')).toBeInTheDocument();
    });

    expect(screen.getByText('18 ô trống')).toBeInTheDocument();
    expect(screen.getByText('Bảo trì')).toBeInTheDocument();
    expect(screen.getByText('Đang đóng cửa')).toBeInTheDocument();
    expect(screen.getByText('Xem bảng giá')).toBeInTheDocument();

    // Links: bai-xe-nguyen-hue maps to /lots/lot-central; empty code falls back to lot.id
    const links = screen.getAllByRole('link');
    const hrefs = links.map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/lots/lot-central');
    expect(hrefs).toContain('/lots/lot-3');
  });

  it('handles open lot without slot count, empty discovery list, full failure, and retry', async () => {
    vi.mocked(ParkingLotService.getParkingLots)
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 12,
        totalPages: 1,
      });

    render(
      <MemoryRouter>
        <HomeParkingLots />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Chưa tải được dữ liệu bãi đỗ.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(screen.getByText('Chưa có bãi đỗ để khám phá.')).toBeInTheDocument();
    });
  });

  it('filters by availability in search mode, surfaces partial error when one lot fails, and handles empty search results', async () => {
    const searchWithPos: HomeSearch = {
      query: '',
      range: { start: '2026-05-15T10:00', end: '2026-05-15T12:00' },
      position: { latitude: 10.77, longitude: 106.7 },
    };

    vi.mocked(ParkingLotService.getParkingLots).mockResolvedValueOnce({
      items: [
        makeLot({ id: 'lot-ok', code: 'lot-ok', name: 'Bãi Còn Chỗ', slots: undefined }),
        makeLot({ id: 'lot-full', code: 'lot-full', name: 'Bãi Hết Chỗ' }),
        makeLot({ id: 'lot-err', code: 'lot-err', name: 'Bãi Lỗi' }),
      ],
      totalCount: 3,
      page: 1,
      pageSize: 6,
      totalPages: 1,
    });

    vi.mocked(bookingService.getAvailability)
      .mockResolvedValueOnce([{ id: 's1' }, { id: 's2' }] as never)
      .mockResolvedValueOnce([] as never)
      .mockRejectedValueOnce(new Error('Timeout'));

    vi.mocked(ParkingLotService.getCurrentPricing).mockResolvedValueOnce(null);

    const { rerender } = render(
      <MemoryRouter>
        <HomeParkingLots search={searchWithPos} />
      </MemoryRouter>
    );

    expect(screen.getByText(/Gần vị trí của bạn/)).toBeInTheDocument();
    expect(screen.getByText('Đang kiểm tra ô trống theo giờ…')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Bãi Còn Chỗ')).toBeInTheDocument();
    });

    expect(screen.getByText('2 ô trống')).toBeInTheDocument();
    expect(screen.getByText('Một số bãi chưa trả về kết quả.')).toBeInTheDocument();
    expect(screen.queryByText('Bãi Hết Chỗ')).not.toBeInTheDocument();

    // Rerender with search without query and without position -> 'Tất cả bãi' and 0 matches
    vi.mocked(ParkingLotService.getParkingLots).mockResolvedValueOnce({
      items: [makeLot({ id: 'lot-empty', slots: undefined })],
      totalCount: 1,
      page: 1,
      pageSize: 6,
      totalPages: 1,
    });
    vi.mocked(bookingService.getAvailability).mockResolvedValueOnce([] as never);

    rerender(
      <MemoryRouter>
        <HomeParkingLots
          search={{
            query: '',
            range: { start: '2026-05-16T10:00', end: '2026-05-16T12:00' },
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Tất cả bãi/)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText('Chưa tìm thấy bãi còn chỗ. Bạn có thể đổi địa điểm hoặc khung giờ.')
      ).toBeInTheDocument();
    });

    // Also test Open lot without count (count == null) in discovery mode
    vi.mocked(ParkingLotService.getParkingLots).mockResolvedValueOnce({
      items: [makeLot({ id: 'lot-nocount', code: 'lot-nocount', name: 'Bãi Không Đếm', slots: undefined })],
      totalCount: 1,
      page: 1,
      pageSize: 12,
      totalPages: 1,
    });
    vi.mocked(ParkingLotService.getCurrentPricing).mockResolvedValueOnce(null);

    rerender(
      <MemoryRouter>
        <HomeParkingLots />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Bãi Không Đếm')).toBeInTheDocument();
    });
  });
});
