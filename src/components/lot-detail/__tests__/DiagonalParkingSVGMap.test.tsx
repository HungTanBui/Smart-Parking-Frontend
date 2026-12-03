import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import DiagonalParkingSVGMap from '../DiagonalParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<any>('@/services/api/parking-spot.service');
  return {
    ...actual,
    ParkingSpotService: {
      ...actual.ParkingSpotService,
      getSlots: vi.fn(),
    },
  };
});

vi.mock('@/components/mascot/navi/Navi', () => ({ default: () => null }));

describe('DiagonalParkingSVGMap (Lot D)', () => {
  let signalRHandler: ((slot: any) => void) | null = null;
  const proto = SVGElement.prototype as any;
  const savedCtm = proto.getScreenCTM;

  beforeEach(() => {
    vi.clearAllMocks();
    proto.getScreenCTM = () => null;
    (ParkingSpotService.getSlots as any).mockResolvedValue([]);
    vi.spyOn(SignalRService, 'onSlotStatusChanged').mockImplementation((cb: any) => {
      signalRHandler = cb;
      return () => {
        signalRHandler = null;
      };
    });
  });

  afterEach(() => {
    proto.getScreenCTM = savedCtm;
    vi.restoreAllMocks();
  });

  it('renders 144 diagonal slots, static landmarks, loads initial API data, and handles API failure gracefully', async () => {
    (ParkingSpotService.getSlots as any).mockResolvedValueOnce([
      { slotCode: 'A01', status: 'Occupied', currentPlateNumber: '51H-123.45' },
      { slotCode: 'A02', status: 'Available', currentPlateNumber: null },
    ]);

    const { container, unmount } = render(<DiagonalParkingSVGMap lotId="lot-diagonal" isStaff />);
    expect(container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(144);
    expect(screen.getByText('GARAGE')).toBeInTheDocument();
    expect(screen.getByText('CỔNG VÀO')).toBeInTheDocument();
    expect(screen.getByText('CỔNG RA')).toBeInTheDocument();

    // Occupied slot A01 renders top-down car group and plate in title for staff
    await waitFor(() => {
      const a01 = container.querySelector('[data-slot-id="A01"]')!;
      expect(a01.querySelector('title')?.textContent).toContain('51H-123.45');
      expect(a01.querySelector('path')).toBeInTheDocument();
    });
    unmount();

    // API rejection fallback + default lotId fallback
    (ParkingSpotService.getSlots as any).mockRejectedValueOnce(new Error('Network down'));
    const view2 = render(<DiagonalParkingSVGMap />);
    expect(view2.container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(144);
  });

  it('handles slot selection, keyboard Enter/Space, hover/leave, SignalR updates, and clear selection', async () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <DiagonalParkingSVGMap lotId="lot-diagonal" isStaff onSlotSelect={onSlotSelect} />
    );

    // Foreign lot SignalR ignored; matching lot updates slot B01 to occupied with plate
    signalRHandler?.({ lotId: 'other-lot', slotCode: 'B01', status: 'Occupied', currentPlateNumber: '99X-000.00' });
    signalRHandler?.({ slotCode: 'B01', status: 'Occupied', currentPlateNumber: '51K-999.88' });
    signalRHandler?.({ slotCode: 'B02', status: 'Reserved', currentPlateNumber: null });

    await waitFor(() => {
      const b01 = container.querySelector('[data-slot-id="B01"]')!;
      expect(b01.querySelector('title')?.textContent).toContain('51K-999.88');
    });

    // Click occupied B01, reserved B02 (no plate, not available -> preserves slot.vehicle), and available A01
    fireEvent.click(container.querySelector('[data-slot-id="B01"]')!);
    expect(onSlotSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'B01', status: 'occupied', vehicle: expect.objectContaining({ plate: '51K-999.88' }) })
    );

    fireEvent.click(container.querySelector('[data-slot-id="B02"]')!);
    expect(onSlotSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'B02', status: 'reserved' })
    );

    const a01 = container.querySelector('[data-slot-id="A01"]')!;
    fireEvent.mouseEnter(a01);
    fireEvent.mouseLeave(a01);
    fireEvent.keyDown(a01, { key: 'Escape' });
    fireEvent.keyDown(a01, { key: 'Enter' });
    expect(onSlotSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'A01', status: 'available', vehicle: null })
    );

    fireEvent.keyDown(container.querySelector('[data-slot-id="A02"]')!, { key: ' ' });
    expect(onSlotSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'A02' }));

    // Clear selection via surface and wrapper/svg click
    fireEvent.click(container.querySelector('[data-lot-surface="true"]')!);
    expect(onSlotSelect).toHaveBeenLastCalledWith(null);

    onSlotSelect.mockClear();
    fireEvent.click(container.querySelector('svg')!);
    expect(onSlotSelect).toHaveBeenCalledWith(null);
  });

  it('draws Navi route for free selected slot on customer view, hides for staff/editor, and supports admin pending spots & zoom', () => {
    const onSlotSelect = vi.fn();
    const { container, rerender } = render(
      <DiagonalParkingSVGMap lotId="lot-diagonal" selectedSlotId="A01" onSlotSelect={onSlotSelect} />
    );

    expect(container.querySelector('[data-testid="navi-guide"]')).toBeInTheDocument();

    // Staff hides Navi
    rerender(<DiagonalParkingSVGMap lotId="lot-diagonal" selectedSlotId="A01" isStaff />);
    expect(container.querySelector('[data-testid="navi-guide"]')).not.toBeInTheDocument();

    // Zoom controls
    fireEvent.click(screen.getByTitle('Phóng to bản đồ'));
    expect(screen.getByText('125%')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Khôi phục góc nhìn chuẩn'));
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Admin mode with pendingState & plateNumber
    const adminSpot: any = {
      id: 'spot-d1',
      code: 'A01',
      zoneCode: 'A',
      type: 'car',
      lotState: 'available',
      lotStatus: 'occupied',
      status: 'occupied',
      plateNumber: '51A-555.55',
      pendingState: 'maintenance',
      positionX: 0,
      positionY: 0,
      positionZ: 0,
      rotationY: 0,
      row: 1,
      col: 1,
      orientation: 'vertical',
    };
    rerender(
      <DiagonalParkingSVGMap
        lotId="lot-diagonal"
        spots={[adminSpot]}
        isEditable
        onSlotSelect={onSlotSelect}
      />
    );
    const adminNode = container.querySelector('[data-slot-id="A01"]')!;
    expect(adminNode.querySelector('title')?.textContent).toContain('51A-555.55');
    expect(adminNode.querySelector('circle')).toBeInTheDocument();
    fireEvent.click(adminNode);
    expect(onSlotSelect).toHaveBeenLastCalledWith(adminSpot);
  });
});
