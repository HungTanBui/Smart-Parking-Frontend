import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MapLegend, formatZoneLocation } from '../MapLegend';
import { SpotInfo } from '../SelectedSpotCard';

describe('MapLegend', () => {
  it('should render default legend captions and mouse interaction hints', () => {
    // Arrange & Act
    render(<MapLegend />);

    // Assert
    expect(screen.getByText('Chú thích:')).toBeInTheDocument();
    expect(screen.getByText('Còn trống')).toBeInTheDocument();
    expect(screen.getByText('Đang đỗ')).toBeInTheDocument();
    expect(screen.getByText('Đã đặt trước')).toBeInTheDocument();
    expect(screen.getByText('Vô hiệu')).toBeInTheDocument();
    expect(screen.queryByText('Bảo trì')).not.toBeInTheDocument();
  });

  it('should render selected spot bar and trigger onConfirmSpot and onClearSpot', () => {
    // Arrange
    const selectedSpot: SpotInfo = {
      id: 'A-205',
      floorName: 'Tầng 1',
      zone: 'Khu VIP',
      distanceToLift: '5m đến thang máy',
      status: 'available',
    };
    const onConfirmSpot = vi.fn();
    const onClearSpot = vi.fn();

    // Act
    render(
      <MapLegend
        selectedSpot={selectedSpot}
        onConfirmSpot={onConfirmSpot}
        onClearSpot={onClearSpot}
      />
    );

    // Assert
    expect(screen.getByText('A-205')).toBeInTheDocument();
    expect(screen.getByText(/\(Tầng 1 - Zone VIP\)/)).toBeInTheDocument();

    // Act: Click Confirm
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận đặt/i });
    fireEvent.click(confirmBtn);

    // Assert
    expect(onConfirmSpot).toHaveBeenCalledWith('A-205');

    // Act: Click Clear
    const clearBtn = screen.getByRole('button', { name: /Hủy/i });
    fireEvent.click(clearBtn);

    // Assert
    expect(onClearSpot).toHaveBeenCalledTimes(1);
  });

  it('should disable confirm button when spot is occupied or in maintenance', () => {
    // Arrange
    const occupiedSpot: SpotInfo = { id: 'B-10', status: 'occupied' };
    const onConfirmSpot = vi.fn();

    // Act
    const { rerender } = render(
      <MapLegend selectedSpot={occupiedSpot} onConfirmSpot={onConfirmSpot} />
    );

    // Assert
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận đặt/i });
    expect(confirmBtn).toBeDisabled();

    // Act: Rerender with legacy maintenance status -> unified as Vô hiệu
    rerender(
      <MapLegend
        selectedSpot={{ id: 'B-11', status: 'maintenance' }}
        onConfirmSpot={onConfirmSpot}
      />
    );

    // Assert
    expect(screen.getAllByText('Vô hiệu').length).toBeGreaterThanOrEqual(2);
    expect(confirmBtn).toBeDisabled();
  });

  it('should render reserved badge and floor without zone', () => {
    // Arrange
    const reservedSpot: SpotInfo = {
      id: 'C-99',
      floorName: 'Tầng Hầm',
      status: 'reserved',
    };

    // Act
    render(<MapLegend selectedSpot={reservedSpot} />);

    // Assert
    expect(screen.getByText('C-99')).toBeInTheDocument();
    expect(screen.getByText(/\(Tầng Hầm\)/)).toBeInTheDocument();
    expect(screen.getAllByText('Đã đặt trước').length).toBeGreaterThanOrEqual(1);
  });

  it('should hide confirm button and show occupied plate with detail button for staff', () => {
    // Arrange
    const occupiedSpot: SpotInfo = {
      id: 'A01',
      floorName: 'Ngoài trời',
      zone: 'Ngoài trời - Zone A',
      status: 'occupied',
    };
    const onOpenSessionDetail = vi.fn();

    // Act
    render(
      <MapLegend
        selectedSpot={occupiedSpot}
        isStaff={true}
        occupiedPlate="27F-222.27"
        onOpenSessionDetail={onOpenSessionDetail}
      />
    );

    // Assert: Xác nhận đặt button is hidden for staff
    expect(screen.queryByRole('button', { name: /Xác nhận đặt/i })).not.toBeInTheDocument();

    // Assert: Zone is formatted cleanly as (ngoài trời - zone A)
    expect(screen.getByText('(Ngoài trời - Zone A)')).toBeInTheDocument();

    // Assert: Plate number is displayed for staff
    expect(screen.getByText('27F-222.27')).toBeInTheDocument();

    // Assert: Chi tiết button is rendered and clickable
    const detailBtn = screen.getByRole('button', { name: /Chi tiết/i });
    expect(detailBtn).toBeInTheDocument();
    fireEvent.click(detailBtn);
    expect(onOpenSessionDetail).toHaveBeenCalledTimes(1);
  });

  it('should NOT show license plate or detail button for regular user when spot is occupied', () => {
    // Arrange
    const occupiedSpot: SpotInfo = {
      id: 'A01',
      floorName: 'Tầng 1',
      zone: 'Khu G',
      status: 'occupied',
      vehicle: { plate: '27F-222.27' },
    };

    // Act: Regular user view (isStaff = false)
    render(
      <MapLegend
        selectedSpot={occupiedSpot}
        isStaff={false}
        occupiedPlate="27F-222.27"
      />
    );

    // Assert: License plate and Chi tiết button must NOT be present
    expect(screen.queryByText('27F-222.27')).not.toBeInTheDocument();
    expect(screen.queryByText(/Biển số:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chi tiết/i })).not.toBeInTheDocument();

    // Assert: Shows occupied badge and disabled confirm button
    expect(screen.getByText(/Đang có xe đỗ/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận đặt/i })).toBeDisabled();
  });

  it('should render booked schedule badges and empty-day indicator for selected spot', () => {
    const spot: SpotInfo = {
      id: 'A-01',
      floorName: 'Tầng G',
      zone: 'Zone A',
      status: 'available',
    };

    const { rerender } = render(
      <MapLegend
        selectedSpot={spot}
        selectedSpotSchedules={[
          {
            slotCode: 'A-01',
            normalizedSlotCode: 'A01',
            startTime: '2026-11-20T07:00:00.000Z',
            endTime: '2026-11-20T09:00:00.000Z',
            startDate: '2026-11-20',
            startTimeLocal: '14:00',
            endDate: '2026-11-20',
            endTimeLocal: '16:00',
          },
        ]}
        scheduleDateLabel="20/11"
      />
    );

    expect(screen.getByTestId('selected-spot-schedules')).toBeInTheDocument();
    expect(screen.getByText(/Lịch đã đặt \(20\/11\):/i)).toBeInTheDocument();
    expect(screen.getByText('14:00 – 16:00')).toBeInTheDocument();

    rerender(
      <MapLegend
        selectedSpot={spot}
        selectedSpotSchedules={[]}
        scheduleDateLabel="20/11"
      />
    );

    expect(screen.getByText(/Trống suốt ngày 20\/11/i)).toBeInTheDocument();
  });

  it('should show conflict warning and disable confirm button when time filter conflicts with spot', () => {
    const conflictingSpot: SpotInfo = {
      id: 'A-01',
      floorName: 'Tầng G',
      zone: 'Zone A',
      status: 'reserved',
    };

    render(
      <MapLegend
        selectedSpot={conflictingSpot}
        isTimeFilterActive={true}
        isConflictingWithFilter={true}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Ô này đã có lịch đặt trong khung giờ bạn chọn/i
    );
    expect(screen.getByRole('button', { name: /Xác nhận đặt/i })).toBeDisabled();
  });

  it('formats outdoor, ground, and fallback zone locations cleanly', () => {
    expect(formatZoneLocation('Ngoài trời', 'Khu B')).toBe('Ngoài trời - Zone B');
    expect(formatZoneLocation('Ngoài trời', '')).toBe('Ngoài trời');
    expect(formatZoneLocation('Ngoài trời', 'Ngoài trời - Zone C')).toBe('Ngoài trời - Zone C');
    expect(formatZoneLocation('Tầng trệt', 'Zone A')).toBe('Tầng G - Zone A');
    expect(formatZoneLocation('Ground Floor', 'Khu B')).toBe('Tầng G - Zone B');
    expect(formatZoneLocation('', '')).toBe('Tầng G');
  });

  it('renders unavailable badges, loading schedules, overflow schedules, and staff fallback plate', () => {
    const onOpenStaffDetail = vi.fn();
    const unavailableSpot: SpotInfo = { id: 'U-01', status: 'unavailable' };
    const { rerender } = render(<MapLegend selectedSpot={unavailableSpot} isLoadingSchedules={true} />);

    expect(screen.getAllByText('Vô hiệu').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Đang tải lịch đặt...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận đặt/i })).toBeDisabled();

    const manySchedules = Array.from({ length: 6 }, (_, i) => ({
      slotCode: 'A-01',
      normalizedSlotCode: 'A01',
      startTime: `2026-11-20T0${i}:00:00.000Z`,
      endTime: `2026-11-20T0${i + 1}:00:00.000Z`,
      startDate: '2026-11-20',
      startTimeLocal: `0${i + 7}:00`,
      endDate: '2026-11-20',
      endTimeLocal: `0${i + 8}:00`,
    }));

    rerender(
      <MapLegend
        selectedSpot={{ id: 'A-01', status: 'occupied' }}
        isStaff={true}
        onOpenStaffDetail={onOpenStaffDetail}
        selectedSpotSchedules={manySchedules}
      />
    );

    expect(screen.getByText('Đang cập nhật')).toBeInTheDocument();
    expect(screen.getByText('+2 khung giờ khác')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chi tiết/i }));
    expect(onOpenStaffDetail).toHaveBeenCalledTimes(1);
  });

  it('omits "Khu phạt" from the legend while still disabling booking confirmation for legacy penalty slots', () => {
    render(
      <MapLegend
        selectedSpot={{ id: 'P-01', status: 'available', isPenaltySlot: true }}
        onConfirmSpot={vi.fn()}
      />
    );

    expect(screen.getAllByText('Khu phạt')).toHaveLength(1);
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận đặt/i });
    expect(confirmBtn).toBeDisabled();
    expect(confirmBtn).toHaveAttribute('aria-disabled', 'true');
    expect(confirmBtn).toHaveAttribute('title', 'Ô thuộc khu vực phạt, không đặt được');
  });
});
