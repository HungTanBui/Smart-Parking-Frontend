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
    expect(screen.getByText(/\(Tầng 1 • Khu VIP\)/)).toBeInTheDocument();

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
});
