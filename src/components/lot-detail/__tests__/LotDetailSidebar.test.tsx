import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LotDetailSidebar } from '../LotDetailSidebar';
import type { ParkingFacilityInfoDto } from '@/services/api/parking-spot.service';

describe('LotDetailSidebar (AAA Pattern)', () => {
  const mockFacilityInfo: ParkingFacilityInfoDto = {
    id: 'lot-1',
    code: 'LOT-01',
    name: 'Bãi Xe Thông Minh Q1',
    address: '123 Lê Lợi, P. Bến Thành, Q.1, TP.HCM',
    totalFloors: 3,
    totalCapacity: 300,
    availableSlots: 100,
    occupiedSlots: 150,
    reservedSlots: 40,
    maintenanceSlots: 10,
    width: 90,
    depth: 45,
    floorHeight: 4.0,
    imageUrl: '/test-parking.jpg',
    rating: 4.8,
    reviewCount: 520,
    floors: [
      { floorNumber: 0, name: 'Tầng Trệt G', totalSlots: 100, availableSlots: 30 },
      { floorNumber: 1, name: 'Tầng 1 VIP', totalSlots: 100, availableSlots: 40 },
      { floorNumber: 2, name: 'Tầng 2 Thường', totalSlots: 100, availableSlots: 30 },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders neutral loading placeholder without Lot A fallback when facilityInfo is not provided', () => {
    // Arrange & Act
    render(
      <LotDetailSidebar
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Assert: Must NOT flash Lot A name, address, or image
    expect(screen.getByLabelText('Đang tải thông tin bãi xe')).toBeInTheDocument();
    expect(screen.queryByText('Bãi xe nhiều tầng A')).not.toBeInTheDocument();
    expect(screen.queryByText(/332 Tô Hiến Thành/)).not.toBeInTheDocument();
    expect(screen.queryByText('Đang mở cửa')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quay lại/i })).not.toBeInTheDocument();
  });

  it('calls onBack when clicking back button', () => {
    const onBack = vi.fn();
    render(<LotDetailSidebar activeTab="overview" onTabChange={vi.fn()} onBack={onBack} />);

    fireEvent.click(screen.getByRole('button', { name: /Quay lại/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders provided facilityInfo data accurately', () => {
    // Arrange & Act
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Assert
    expect(screen.getByText('Bãi Xe Thông Minh Q1')).toBeInTheDocument();
    expect(screen.getByText('123 Lê Lợi, P. Bến Thành, Q.1, TP.HCM')).toBeInTheDocument();
    expect(screen.getAllByText('100').length).toBeGreaterThan(0); // available slots
    expect(screen.getByText('4.8')).toBeInTheDocument(); // rating
  });

  it('triggers onToggleCollapse when collapse button is clicked', () => {
    // Arrange
    const onToggleCollapse = vi.fn();
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
        onToggleCollapse={onToggleCollapse}
      />
    );

    // Act
    const collapseBtn = screen.getByTitle('Thu gọn thông tin tòa nhà (Mở rộng bản đồ)');
    fireEvent.click(collapseBtn);

    // Assert
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
  });

  it('applies collapsed styling and shows expand button when isCollapsed is true', () => {
    // Arrange & Act
    const onToggleCollapse = vi.fn();
    const { container } = render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
        isCollapsed={true}
        onToggleCollapse={onToggleCollapse}
      />
    );

    // Assert
    const aside = container.querySelector('aside');
    expect(aside).toHaveClass('w-0');
    expect(aside).toHaveClass('opacity-0');

    // Nút mở rộng cạnh bên vẫn hiển thị và click được khi thu vào
    const expandBtn = screen.getByTitle('Mở rộng thông tin tòa nhà');
    expect(expandBtn).toBeInTheDocument();
    fireEvent.click(expandBtn);
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
  });

  it('opens and closes the image lightbox modal', () => {
    // Arrange
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Act 1: Click image to open modal
    const imageContainer = screen.getByTitle('Nhấn để phóng to ảnh bãi xe');
    fireEvent.click(imageContainer);

    // Assert 1: Modal is visible
    expect(screen.getByText('Bãi Xe Thông Minh Q1 - Hình ảnh thực tế')).toBeInTheDocument();

    // Act 2: Click close modal button
    const closeBtn = screen.getByTitle('Đóng xem ảnh');
    fireEvent.click(closeBtn);

    // Assert 2: Modal is closed
    expect(screen.queryByText('Bãi Xe Thông Minh Q1 - Hình ảnh thực tế')).not.toBeInTheDocument();
  });

  it('renders neutral placeholder without Lot A fallback on image load error', () => {
    // Arrange
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Act
    const img = screen.getByAltText('Bãi Xe Thông Minh Q1') as HTMLImageElement;
    fireEvent.error(img);

    // Assert
    expect(screen.getByText('Không thể tải hình ảnh bãi xe')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Bãi Xe Thông Minh Q1' })).not.toBeInTheDocument();
  });

  it('opens Google Maps when clicking the directions button', () => {
    // Arrange
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Act
    const directionsBtn = screen.getByText('Đường đi');
    fireEvent.click(directionsBtn);

    // Assert
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('google.com/maps/dir'),
      '_blank'
    );
  });

  it('toggles saved bookmark state on click', () => {
    // Arrange
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Act 1: Click Save
    const saveBtn = screen.getByText('Lưu');
    fireEvent.click(saveBtn);

    // Assert 1: Saved state
    expect(screen.getByText('Đã lưu')).toBeInTheDocument();

    // Act 2: Click Unsave
    fireEvent.click(screen.getByText('Đã lưu'));

    // Assert 2: Back to Unsaved
    expect(screen.getByText('Lưu')).toBeInTheDocument();
  });

  it('copies link to clipboard and resets after timeout', () => {
    // Arrange
    vi.useFakeTimers();
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextSpy },
    });

    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Act
    const shareBtn = screen.getByText('Chia sẻ');
    fireEvent.click(shareBtn);

    // Assert
    expect(writeTextSpy).toHaveBeenCalled();
    expect(screen.getByText('Đã sao chép')).toBeInTheDocument();

    // Fast-forward 2 seconds
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByText('Chia sẻ')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('switches tabs between Overview and Pricing', () => {
    // Arrange
    const onTabChange = vi.fn();
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={onTabChange}
      />
    );

    // Act 1: Click Pricing tab
    const pricingTab = screen.getByText('Bảng giá dịch vụ');
    fireEvent.click(pricingTab);

    // Assert 1
    expect(onTabChange).toHaveBeenCalledWith('pricing');
  });

  it('switches to pricing tab when clicking pricing preview card in overview', () => {
    // Arrange
    const onTabChange = vi.fn();
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={onTabChange}
      />
    );

    // Act: Click preview card
    const pricingPreview = screen.getByText('/ 90 phút đầu');
    fireEvent.click(pricingPreview);

    // Assert
    expect(onTabChange).toHaveBeenCalledWith('pricing');
  });

  it('toggles floors breakdown list in overview tab', () => {
    // Arrange
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
      />
    );

    // Initially floors are expanded
    expect(screen.getByText('Tầng Trệt G')).toBeInTheDocument();
    expect(screen.getByText('Tầng 1 VIP')).toBeInTheDocument();

    // Act: Click to collapse
    const floorsHeader = screen.getByText(/3 tầng nổi/);
    fireEvent.click(floorsHeader);

    // Assert: Collapsed
    expect(screen.queryByText('Tầng Trệt G')).not.toBeInTheDocument();

    // Act: Click again to expand
    fireEvent.click(floorsHeader);
    expect(screen.getByText('Tầng Trệt G')).toBeInTheDocument();
  });

  it('renders all pricing details in pricing tab', () => {
    // Arrange & Act
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="pricing"
        onTabChange={vi.fn()}
      />
    );

    // Assert
    expect(screen.getByText('Vé lượt theo giờ')).toBeInTheDocument();
    expect(screen.getByText('Dưới 15 phút đầu:')).toBeInTheDocument();
    expect(screen.getByText('Miễn phí')).toBeInTheDocument();
    expect(screen.getByText('Gói thuê bao tháng')).toBeInTheDocument();
    expect(screen.getByText('1.600.000 đ')).toBeInTheDocument();
    expect(screen.getByText('Phụ thu phát sinh')).toBeInTheDocument();
    expect(screen.getByText('+20%')).toBeInTheDocument();
    // The occupancy surcharge was removed on 25/11
    expect(screen.queryByText('Bãi xe gần đầy')).not.toBeInTheDocument();
    expect(screen.queryByText('+30%')).not.toBeInTheDocument();
  });

  it('renders real pricing from API and honest unavailable copy when pricing is null', () => {
    const { rerender } = render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        pricing={{
          id: 'p-live',
          parkingLotId: 'lot-1',
          version: 2,
          effectiveFrom: '2026-11-01T00:00:00Z',
          graceMinutes: 10,
          roundingMinutes: 15,
          firstBlockMinutes: 60,
          firstBlockPrice: 35000,
          hourlyPrice: 12000,
          extendedBlockMinutes: 720,
          extendedBlockPrice: 90000,
          overnightFee: 50000,
          overnightStart: '22:00',
          overnightEnd: '06:00',
          monthlyFee: 1850000,
          maxDynamicMultiplier: 1.5,
        }}
        activeTab="pricing"
        onTabChange={vi.fn()}
      />
    );

    expect(screen.getByText('Dưới 10 phút đầu:')).toBeInTheDocument();
    expect(screen.getByText('35.000 đ')).toBeInTheDocument();
    expect(screen.getByText('+12.000 đ/giờ')).toBeInTheDocument();
    expect(screen.getByText('1.850.000 đ')).toBeInTheDocument();
    expect(screen.queryByText('1.600.000 đ')).toBeNull();

    rerender(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        pricing={null}
        activeTab="pricing"
        onTabChange={vi.fn()}
      />
    );

    expect(screen.getByText('Chưa cấu hình giá')).toBeInTheDocument();
    expect(screen.queryByText('1.600.000 đ')).toBeNull();
  });

  it('calls onBookSpot with selected spot id when clicking booking button', () => {
    // Arrange
    const onBookSpot = vi.fn();
    render(
      <LotDetailSidebar
        selectedSpotId="G-N05"
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
        onBookSpot={onBookSpot}
      />
    );

    // Act
    expect(screen.getByText('G-N05')).toBeInTheDocument();
    const bookBtn = screen.getByText('Tiếp tục đặt chỗ này');
    fireEvent.click(bookBtn);

    // Assert
    expect(onBookSpot).toHaveBeenCalledTimes(1);
    expect(onBookSpot).toHaveBeenCalledWith('G-N05');
  });

  it('does not render directions, save, share, call, booking buttons, or star rating when isStaff is true', () => {
    render(
      <LotDetailSidebar
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
        isStaff={true}
      />
    );

    expect(screen.queryByText('4.8')).not.toBeInTheDocument();
    expect(screen.queryByText(/đánh giá/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Đường đi')).not.toBeInTheDocument();
    expect(screen.queryByText('Lưu')).not.toBeInTheDocument();
    expect(screen.queryByText('Chia sẻ')).not.toBeInTheDocument();
    expect(screen.queryByText('Gọi điện')).not.toBeInTheDocument();
    expect(screen.queryByText('Tiếp tục đặt chỗ này')).not.toBeInTheDocument();
  });

  it('renders random booking button and guest restriction notice when isGuest is true', () => {
    const onBookRandomSpot = vi.fn();
    render(
      <LotDetailSidebar
        selectedSpotId="A-01"
        facilityInfo={mockFacilityInfo}
        activeTab="overview"
        onTabChange={vi.fn()}
        isGuest={true}
        onBookRandomSpot={onBookRandomSpot}
      />
    );

    expect(screen.getByText(/Khách vãng lai được cấp ô ngẫu nhiên khi đặt chỗ/i)).toBeInTheDocument();
    expect(screen.queryByText('Tiếp tục đặt chỗ này')).not.toBeInTheDocument();
    const randomBtn = screen.getByText('Đặt ô ngẫu nhiên tại bãi');
    expect(randomBtn).toBeInTheDocument();
    fireEvent.click(randomBtn);
    expect(onBookRandomSpot).toHaveBeenCalledTimes(1);
  });

  it('switches back to overview tab and closes enlarged image modal via backdrop click', () => {
    const onTabChange = vi.fn();
    render(
      <LotDetailSidebar
        facilityInfo={{ ...mockFacilityInfo, imageUrl: 'https://example.com/lot.jpg' }}
        activeTab="pricing"
        onTabChange={onTabChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tổng quan' }));
    expect(onTabChange).toHaveBeenCalledWith('overview');

    fireEvent.click(screen.getByTitle('Nhấn để phóng to ảnh bãi xe'));
    expect(screen.getByTitle('Đóng xem ảnh')).toBeInTheDocument();

    const backdrop = screen.getByTitle('Đóng xem ảnh').closest('.fixed.inset-0') as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByTitle('Đóng xem ảnh')).not.toBeInTheDocument();
  });

  it('renders monthly booking link, collapsed toggle state, guest fallback to onBookSpot, and image error fallback', () => {
    const onBookSpot = vi.fn();
    const onToggleCollapse = vi.fn();
    render(
      <MemoryRouter>
        <LotDetailSidebar
          selectedSpotId="A-01"
          facilityInfo={{ ...mockFacilityInfo, rating: 4.0, imageUrl: 'https://example.com/broken.jpg' }}
          activeTab="pricing"
          onTabChange={vi.fn()}
          monthlyBookingPath="/subscriptions?lot=lot-1"
          isGuest={true}
          onBookSpot={onBookSpot}
          isCollapsed={true}
          onToggleCollapse={onToggleCollapse}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Đặt vé tháng' })).toHaveAttribute('href', '/subscriptions?lot=lot-1');
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng thông tin tòa nhà' }));
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Đặt ô ngẫu nhiên tại bãi'));
    expect(onBookSpot).toHaveBeenCalledWith('A-01');

    const img = screen.getByAltText('Bãi Xe Thông Minh Q1');
    fireEvent.error(img);
    expect(screen.queryByTitle('Nhấn để phóng to ảnh bãi xe')).not.toBeInTheDocument();
  });
});
