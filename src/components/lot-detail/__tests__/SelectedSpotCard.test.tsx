import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SelectedSpotCard, SpotInfo } from '../SelectedSpotCard';

describe('SelectedSpotCard', () => {
  it('should render nothing when spot is null', () => {
    // Arrange
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    // Act
    const { container } = render(
      <SelectedSpotCard spot={null} onClose={onClose} onConfirm={onConfirm} />
    );

    // Assert
    expect(container.firstChild).toBeNull();
  });

  it('should render available spot details and trigger onConfirm', () => {
    // Arrange
    const spot: SpotInfo = {
      id: 'A-101',
      floorName: 'Tầng B1',
      zone: 'Khu A',
      pricePer90Min: '30.000đ',
      isNearElevator: true,
      status: 'available',
    };
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    // Act
    render(<SelectedSpotCard spot={spot} onClose={onClose} onConfirm={onConfirm} />);

    // Assert
    expect(screen.getByText('A-101')).toBeInTheDocument();
    expect(screen.getByText(/Còn trống/)).toBeInTheDocument();

    // Act: Click confirm button
    const confirmButton = screen.getByRole('button', { name: /Đặt chỗ này/i });
    fireEvent.click(confirmButton);

    // Assert
    expect(onConfirm).toHaveBeenCalledWith(spot);
  });

  it('should render occupied badge and trigger onClose', () => {
    // Arrange
    const spot: SpotInfo = {
      id: 'B-202',
      status: 'occupied',
    };
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    // Act
    render(<SelectedSpotCard spot={spot} onClose={onClose} onConfirm={onConfirm} />);

    // Assert
    expect(screen.getByText('B-202')).toBeInTheDocument();
    expect(screen.getByText(/Đang đỗ/)).toBeInTheDocument();

    // Act: Click close icon button
    const closeButton = screen.getByTitle('Đóng thẻ (Bỏ chọn ô)');
    fireEvent.click(closeButton);

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should render reserved badge for reserved spot', () => {
    // Arrange
    const spot: SpotInfo = {
      id: 'C-303',
      status: 'reserved',
    };

    // Act
    render(<SelectedSpotCard spot={spot} onClose={vi.fn()} onConfirm={vi.fn()} />);

    // Assert
    expect(screen.getByText(/Đã đặt trước/)).toBeInTheDocument();
  });

  it('should render guest restriction notice and random booking button when isGuest is true', () => {
    // Arrange
    const spot: SpotInfo = {
      id: 'A-101',
      floorName: 'Tầng B1',
      zone: 'Khu A',
      pricePer90Min: '30.000đ',
      isNearElevator: true,
      status: 'available',
    };
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const onBookRandom = vi.fn();
    const onLogin = vi.fn();

    // Act
    render(
      <SelectedSpotCard
        spot={spot}
        isGuest={true}
        onClose={onClose}
        onConfirm={onConfirm}
        onBookRandom={onBookRandom}
        onLogin={onLogin}
      />
    );

    // Assert
    expect(screen.getByText('A-101')).toBeInTheDocument();
    expect(screen.getByText(/không thể đặt đích danh ô này/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đặt chỗ này/i })).not.toBeInTheDocument();

    const randomBtn = screen.getByRole('button', { name: /Đặt ô ngẫu nhiên/i });
    expect(randomBtn).toBeInTheDocument();
    fireEvent.click(randomBtn);
    expect(onBookRandom).toHaveBeenCalledTimes(1);

    const loginBtn = screen.getByRole('button', { name: /Đăng nhập/i });
    expect(loginBtn).toBeInTheDocument();
    fireEvent.click(loginBtn);
    expect(onLogin).toHaveBeenCalledTimes(1);
  });
});
