import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { MapToolbar } from '../MapToolbar';

describe('MapToolbar', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should switch between 2D and 3D view modes on button click', () => {
    // Arrange
    const onViewModeChange = vi.fn();
    render(<MapToolbar viewMode="3d" onViewModeChange={onViewModeChange} />);

    // Act: Click 2D button
    const btn2D = screen.getByRole('button', { name: /2D/i });
    fireEvent.click(btn2D);

    // Assert
    expect(onViewModeChange).toHaveBeenCalledWith('2d');

    // Act: Click 3D button
    const btn3D = screen.getByRole('button', { name: /^3D$/ });
    fireEvent.click(btn3D);

    // Assert
    expect(onViewModeChange).toHaveBeenCalledWith('3d');
  });

  it('should switch to sky mode and emit bus event', () => {
    // Arrange
    const onViewModeChange = vi.fn();
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={onViewModeChange} />);

    // Act: Click sky view button
    const skyBtn = screen.getByLabelText('Nhìn từ trên trời xuống');
    fireEvent.click(skyBtn);

    // Assert
    expect(onViewModeChange).toHaveBeenCalledWith('sky');
    expect(busEmitSpy).toHaveBeenCalledWith('camera:preset', 'sky');
  });

  it('should toggle auto play tour and emit corresponding events', () => {
    // Arrange
    const onViewModeChange = vi.fn();
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={onViewModeChange} />);

    // Act: Start tour
    const tourBtn = screen.getByLabelText('Auto Play');
    fireEvent.click(tourBtn);

    // Assert
    expect(onViewModeChange).toHaveBeenCalledWith('3d');
    expect(busEmitSpy).toHaveBeenCalledWith('ui:isolate-floor', null);
    expect(busEmitSpy).toHaveBeenCalledWith('tour:request-start');

    // Act: Stop tour
    fireEvent.click(tourBtn);

    // Assert
    expect(busEmitSpy).toHaveBeenCalledWith('tour:request-stop');
  });

  it('should update tour state on bus events', () => {
    // Arrange
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Act: Simulate bus tour:started
    act(() => {
      bus.emit('tour:started');
    });

    // Assert
    expect(screen.getByLabelText('Tạm dừng Auto Play')).toBeInTheDocument();

    // Act: Simulate bus tour:stopped
    act(() => {
      bus.emit('tour:stopped');
    });

    // Assert
    expect(screen.getByLabelText('Auto Play')).toBeInTheDocument();

    // Act: Simulate bus tour:completed
    act(() => {
      bus.emit('tour:started');
      bus.emit('tour:completed');
    });

    // Assert
    expect(screen.getByLabelText('Auto Play')).toBeInTheDocument();
  });

  it('should toggle 3D vehicles and emit ui:toggle-vehicles event', () => {
    // Arrange
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Act: Click toggle vehicles (default in 3D is true -> turns to false)
    const vehicleBtn = screen.getByLabelText('Bật tắt hiển thị xe 3D');
    fireEvent.click(vehicleBtn);

    // Assert
    expect(busEmitSpy).toHaveBeenCalledWith('ui:toggle-vehicles', false);

    // Act: Click again to turn back on
    fireEvent.click(vehicleBtn);

    // Assert
    expect(busEmitSpy).toHaveBeenCalledWith('ui:toggle-vehicles', true);
  });

  it('should toggle status colors and emit ui:toggle-status-colors', () => {
    // Arrange
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Act: Click toggle status colors (default false -> true)
    const colorBtn = screen.getByLabelText('Bật tắt màu trạng thái ô đỗ');
    fireEvent.click(colorBtn);

    // Assert
    expect(busEmitSpy).toHaveBeenCalledWith('ui:toggle-status-colors', true);
  });

  it('should toggle exploded view and emit ui:toggle-explode', () => {
    // Arrange
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Act: Click explode button
    const explodeBtn = screen.getByLabelText('Bung tầng');
    fireEvent.click(explodeBtn);

    // Assert
    expect(busEmitSpy).toHaveBeenCalledWith('ui:toggle-explode', true);
  });

  it('should reset overview camera when reset button is clicked', () => {
    // Arrange
    const onViewModeChange = vi.fn();
    const busEmitSpy = vi.spyOn(bus, 'emit');
    render(<MapToolbar viewMode="3d" onViewModeChange={onViewModeChange} />);

    // Act: Click overview reset button
    const overviewBtn = screen.getByLabelText('Đặt lại toàn cảnh góc nhìn');
    fireEvent.click(overviewBtn);

    // Assert
    expect(onViewModeChange).toHaveBeenCalledWith('3d');
    expect(busEmitSpy).toHaveBeenCalledWith('camera:preset', 'overview');
  });

  it('should call onBack when Quay lại button is clicked', () => {
    const onBack = vi.fn();
    render(<MapToolbar viewMode="2d" onViewModeChange={vi.fn()} onBack={onBack} />);

    fireEvent.click(screen.getByRole('button', { name: /Quay lại/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('should call onSelectOptimalSpot when AI button is clicked and render blinking magnifier', () => {
    // Arrange
    const onSelectOptimalSpot = vi.fn();
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} onSelectOptimalSpot={onSelectOptimalSpot} />);

    // Act
    const aiBtn = screen.getByRole('button', { name: /Chỗ tối ưu \(AI\)/i });
    const magnifier = screen.getByTestId('ai-optimal-magnifier-icon');
    expect(aiBtn.className).toContain('btn-ai-optimal');
    expect(magnifier.getAttribute('class')).toContain('animate-magnifier-blink');

    fireEvent.click(aiBtn);

    // Assert
    expect(onSelectOptimalSpot).toHaveBeenCalledTimes(1);
  });

  it('should not render AI optimal spot button when isStaff is true', () => {
    // Arrange
    const onSelectOptimalSpot = vi.fn();
    render(
      <MapToolbar
        viewMode="3d"
        onViewModeChange={vi.fn()}
        onSelectOptimalSpot={onSelectOptimalSpot}
        isStaff={true}
      />
    );

    // Assert
    expect(screen.queryByRole('button', { name: /Chỗ tối ưu \(AI\)/i })).not.toBeInTheDocument();
  });

  it('starts collapsed on mobile (<768px), opens downward on click, and hides the row when closed again', () => {
    const originalWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
      render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

      const drawer = screen.getByTestId('map-3d-tools-drawer');
      expect(drawer).toHaveAttribute('aria-hidden', 'true');
      expect(drawer.className).toContain('max-h-0');

      const expandBtn = screen.getByTitle('Mở rộng danh sách công cụ');
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(expandBtn);

      expect(drawer).toHaveAttribute('aria-hidden', 'false');
      expect(drawer.className).toContain('max-h-14');

      const collapseBtn = screen.getByTitle('Thu gọn danh sách công cụ');
      expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(collapseBtn);

      expect(drawer).toHaveAttribute('aria-hidden', 'true');
      expect(drawer.className).toContain('max-h-0');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
    }
  });

  it('should expand and collapse toolbar on chevron button click', () => {
    // Arrange
    render(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Act: Click collapse chevron
    const chevronBtn = screen.getByTitle('Thu gọn danh sách công cụ');
    fireEvent.click(chevronBtn);

    // Assert
    expect(screen.getByTitle('Mở rộng danh sách công cụ')).toBeInTheDocument();
  });
  it('should hide 3D tools when in 2D view mode and display them in 3D view mode', () => {
    // Arrange 2D
    const { rerender } = render(<MapToolbar viewMode="2d" onViewModeChange={vi.fn()} />);

    // Assert tools are hidden in 2D
    expect(screen.queryByLabelText('Auto Play')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Nhìn từ trên trời xuống')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Bật tắt hiển thị xe 3D')).not.toBeInTheDocument();

    // Rerender in 3D
    rerender(<MapToolbar viewMode="3d" onViewModeChange={vi.fn()} />);

    // Assert tools appear in 3D
    expect(screen.getByLabelText('Auto Play')).toBeInTheDocument();
    expect(screen.getByLabelText('Nhìn từ trên trời xuống')).toBeInTheDocument();
    expect(screen.getByLabelText('Bật tắt hiển thị xe 3D')).toBeInTheDocument();
  });

  it('should show and toggle Giả lập IoT button when canSimulateIoT is enabled', () => {
    const onToggleIoTSimulator = vi.fn();
    const { rerender } = render(
      <MapToolbar viewMode="3d" onViewModeChange={vi.fn()} canSimulateIoT={false} />
    );
    expect(screen.queryByRole('button', { name: /Giả lập IoT/i })).not.toBeInTheDocument();

    rerender(
      <MapToolbar
        viewMode="3d"
        onViewModeChange={vi.fn()}
        canSimulateIoT
        isIoTSimulatorOpen={false}
        onToggleIoTSimulator={onToggleIoTSimulator}
      />
    );

    const iotBtn = screen.getByRole('button', { name: /Giả lập IoT/i });
    expect(iotBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(iotBtn);
    expect(onToggleIoTSimulator).toHaveBeenCalledTimes(1);
  });
});