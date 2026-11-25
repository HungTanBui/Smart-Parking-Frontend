import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MapLegend } from '../MapLegend';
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
    expect(screen.getByText('Bảo trì')).toBeInTheDocument();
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

    // Act: Rerender with maintenance status
    rerender(
      <MapLegend
        selectedSpot={{ id: 'B-11', status: 'maintenance' }}
        onConfirmSpot={onConfirmSpot}
      />
    );

    // Assert
    expect(screen.getByText(/Đang bảo trì/i)).toBeInTheDocument();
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
});
