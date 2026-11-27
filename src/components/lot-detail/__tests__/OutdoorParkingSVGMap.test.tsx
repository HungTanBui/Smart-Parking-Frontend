import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import OutdoorParkingSVGMap from '../OutdoorParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<any>('@/services/api/parking-spot.service');
  const mockStatusMap: Record<any, any> = {
    0: 'available',
    1: 'occupied',
    2: 'reserved',
    3: 'maintenance',
    Occupied: 'occupied',
    occupied: 'occupied',
    Reserved: 'reserved',
    reserved: 'reserved',
    Available: 'available',
    available: 'available',
  };
  return {
    ...actual,
    ParkingSpotService: {
      ...actual.ParkingSpotService,
      getSlots: vi.fn(),
    },
    STATUS_ENUM_TO_STRING: mockStatusMap,
    normalizeSlotStatus: (s: any) => mockStatusMap[s] ?? actual.normalizeSlotStatus(s),
  };
});

vi.mock('@/components/mascot/navi/Navi', () => ({ default: () => null }));

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(),
  },
}));

describe('OutdoorParkingSVGMap (US-2.2)', () => {
  let signalRHandler: ((slot: any) => void) | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    (ParkingSpotService.getSlots as any).mockResolvedValue([]);
    (SignalRService.onSlotStatusChanged as any).mockImplementation((cb: (slot: any) => void) => {
      signalRHandler = cb;
      return () => {
        signalRHandler = null;
      };
    });
  });

  it('renders the outdoor lot geometry, gate plaza, arrows, labels, and all 232 slots', () => {
    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    // SVG root and canvas surface
    expect(container.querySelector('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"]')).toBeInTheDocument();
    // role=img would hide the slot buttons (axe nested-interactive)
    expect(container.querySelector('svg[role="group"][aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"]')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Ô B/ }).length).toBeGreaterThan(0);
    expect(container.querySelector('[data-lot-surface="true"]')).toBeInTheDocument();

    // Check key slots
    expect(container.querySelector('[data-slot-id="A01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot-id="L01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot-id="K01"]')).toBeInTheDocument();

    // Total slots count
    expect(container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(232);

    // Gate and Zone markers
    expect(screen.queryByText('XE ĐIỆN')).not.toBeInTheDocument();
    expect(screen.getAllByText('WC')).toHaveLength(2);
    expect(screen.getByText(/lối vào/i)).toBeInTheDocument();
    expect(screen.getByText(/lối ra/i)).toBeInTheDocument();
  });

  it('passes the clicked slot with live layout data to onSlotSelect callback', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotNode = container.querySelector('[data-slot-id="A01"]')!;
    fireEvent.click(slotNode);

    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'A01',
        zoneCode: 'A',
        status: expect.any(String),
      })
    );
  });

  it('deselects the slot when clicking an already selected slot', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap
        lotId="lot-outdoor"
        floorId={0}
        selectedSlotId="A01"
        onSlotSelect={onSlotSelect}
      />
    );

    const slotNode = container.querySelector('[data-slot-id="A01"]')!;
    fireEvent.click(slotNode);

    expect(onSlotSelect).toHaveBeenCalledWith(null);
  });

  it('supports keyboard accessibility via Enter and Space keys', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotNode = container.querySelector('[data-slot-id="B02"]')!;
    
    // Press Space
    fireEvent.keyDown(slotNode, { key: ' ' });
    expect(onSlotSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'B02' }));

    // Press Enter on another slot
    const slotNode2 = container.querySelector('[data-slot-id="C03"]')!;
    fireEvent.keyDown(slotNode2, { key: 'Enter' });
    expect(onSlotSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'C03' }));
  });

  it('applies yellow stroke highlight to the selected slot', () => {
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A01" />
    );

    const rect = container.querySelector('[data-slot-id="A01"] rect');
    expect(rect).toHaveAttribute('stroke', '#facc15');
    expect(rect).toHaveAttribute('stroke-width', '0.35');
  });

  it('updates slot status and license plate in real-time via SignalR', async () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    // Simulate SignalR event
    expect(signalRHandler).not.toBeNull();
    await waitFor(() => {
      signalRHandler!({
        slotCode: 'A01',
        status: 1, // occupied
        currentPlateNumber: '51K-999.88',
      });
    });

    await waitFor(() => {
      const rect = container.querySelector('[data-slot-id="A01"] rect');
      expect(rect).toHaveAttribute('fill', 'var(--status-occ)');
    });

    // Clicking the slot now includes the live vehicle plate
    fireEvent.click(container.querySelector('[data-slot-id="A01"]')!);
    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'A01',
        status: 'occupied',
        vehicle: expect.objectContaining({ plate: '51K-999.88' }),
      })
    );
  });

  it('loads initial slot statuses from ParkingSpotService and handles errors gracefully', async () => {
    (ParkingSpotService.getSlots as any).mockResolvedValueOnce([
      { slotCode: 'A02', status: 2, currentPlateNumber: '51F-123.45' }, // reserved
    ]);

    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    await waitFor(() => {
      const rect = container.querySelector('[data-slot-id="A02"] rect');
      expect(rect).toHaveAttribute('fill', 'var(--status-res)');
    });
  });

  it('safely handles empty or rejected API response without crashing', async () => {
    (ParkingSpotService.getSlots as any).mockRejectedValueOnce(new Error('Network failure'));

    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    // Should still render fallback default layout safely
    expect(container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(232);
  });

  it('always renders all 3 zoom control buttons (+, -, and reset) by default', () => {
    render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');
    const zoomOutBtn = screen.getByTitle('Thu nhỏ bản đồ');
    const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

    // All 3 buttons must be in the document immediately at 100%
    expect(zoomInBtn).toBeInTheDocument();
    expect(zoomOutBtn).toBeInTheDocument();
    expect(resetBtn).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Zoom out and reset are initially disabled at 100%
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();

    // Click Zoom In
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(zoomOutBtn).not.toBeDisabled();
    expect(resetBtn).not.toBeDisabled();

    // Click Reset
    fireEvent.click(resetBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();
  });

  describe('Navi walks to the selected free slot (like the lot A map)', () => {
    // The dashed guide line Navi follows
    const guideLine = (container: HTMLElement) => container.querySelector('path[stroke="#0284c7"]');

    const proto = SVGElement.prototype as any;
    const savedCtm = proto.getScreenCTM;
    beforeEach(() => {
      // jsdom has no SVG screen geometry: Navi simply stays hidden instead of throwing in its animation frame
      proto.getScreenCTM = () => null;
    });
    afterEach(() => {
      proto.getScreenCTM = savedCtm;
    });

    it('draws the route from the entry gate to a free selected slot', async () => {
      // Act
      const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A01" />);

      // Assert
      await waitFor(() => expect(guideLine(container)).toBeInTheDocument());
      expect(guideLine(container)?.getAttribute('d')).toMatch(/^M -6\.5 31 L -37\.32 31 L -37\.32 /);
    });

    it('does not guide to a slot that is taken', async () => {
      // Arrange
      (ParkingSpotService.getSlots as any).mockResolvedValue([{ slotCode: 'A01', status: 1, currentPlateNumber: '51A-123.45' }]);

      // Act
      const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A01" />);

      // Assert
      await waitFor(() => expect(ParkingSpotService.getSlots).toHaveBeenCalled());
      await waitFor(() => expect(guideLine(container)).not.toBeInTheDocument());
    });

    it('stays out of the admin layout editor', () => {
      // Act
      const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A01" isEditable />);

      // Assert
      expect(guideLine(container)).not.toBeInTheDocument();
    });

    it('stays hidden for staff members', () => {
      // Act
      const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A01" isStaff />);

      // Assert
      expect(guideLine(container)).not.toBeInTheDocument();
    });
  });

  it('renders zoom controls and handles zoom and pan', () => {
    // Arrange & Act
    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={null} />);
    const mapWrapper = container.querySelector('#arch-map-wrapper') as HTMLElement;
    const transformContainer = mapWrapper.querySelector('div.w-full.h-full') as HTMLElement;
    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');
    const zoomOutBtn = screen.getByTitle('Thu nhỏ bản đồ');
    const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

    // Default 100%: cursor is default, buttons disabled
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();
    expect(mapWrapper.style.cursor).toBe('default');
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Attempt to drag at 100% zoom (mouse drag) - should not pan
    fireEvent.mouseDown(mapWrapper, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(mapWrapper, { clientX: 150, clientY: 150, movementX: 50, movementY: 50 });
    fireEvent.mouseUp(mapWrapper);

    // Assert: Pan offset remains 0px, 0px
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Attempt touch drag at 100% zoom - should not pan
    fireEvent.touchStart(mapWrapper, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(mapWrapper, { touches: [{ clientX: 160, clientY: 180 }] });
    fireEvent.touchEnd(mapWrapper);

    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Zoom In to 125%
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(zoomOutBtn).not.toBeDisabled();
    expect(resetBtn).not.toBeDisabled();
    expect(mapWrapper.style.cursor).toBe('grab');
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1.25)');

    // Now drag with mouse when zoomed in - should pan
    fireEvent.mouseDown(mapWrapper, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(mapWrapper, { clientX: 150, clientY: 170, movementX: 50, movementY: 70 });

    expect(transformContainer.style.transform).toBe('translate(50px, 70px) scale(1.25)');

    fireEvent.mouseUp(mapWrapper);

    // Reset zoom
    fireEvent.click(resetBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('handles slot hover/leave, surface & svg background clear clicks, foreign lot SignalR events, and admin pending spots', () => {
    const onSlotSelect = vi.fn();
    const { container, rerender } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    // Foreign lot SignalR event is ignored
    signalRHandler?.({ lotId: 'other-lot', slotCode: 'A01', status: 1, currentPlateNumber: '99A-111.11' });
    expect(container.querySelector('[data-slot-id="A01"] rect')).not.toHaveAttribute('fill', 'var(--status-occ)');

    // Hover and leave slot
    const slotA01 = container.querySelector('[data-slot-id="A01"]')!;
    fireEvent.mouseEnter(slotA01);
    fireEvent.mouseLeave(slotA01);
    // Non-Enter/Space key is ignored
    fireEvent.keyDown(slotA01, { key: 'Escape' });
    expect(onSlotSelect).not.toHaveBeenCalled();

    // Background surface and SVG clicks clear selection
    fireEvent.click(container.querySelector('[data-lot-surface="true"]')!);
    expect(onSlotSelect).toHaveBeenCalledWith(null);
    onSlotSelect.mockClear();

    fireEvent.click(container.querySelector('svg')!);
    expect(onSlotSelect).toHaveBeenCalledWith(null);

    // Admin mode with pendingState & plateNumber
    const adminSpot: any = {
      id: 'spot-a01',
      code: 'A01',
      zoneCode: 'A',
      type: 'car',
      lotState: 'available',
      lotStatus: 'occupied',
      status: 'occupied',
      plateNumber: '51G-777.77',
      pendingState: 'maintenance',
      positionX: 0,
      positionY: 0,
      positionZ: 0,
      rotationY: 0,
      row: 1,
      col: 1,
      orientation: 'horizontal',
    };
    rerender(
      <OutdoorParkingSVGMap
        lotId="lot-outdoor"
        floorId={0}
        spots={[adminSpot]}
        isEditable
        onSlotSelect={onSlotSelect}
      />
    );
    const adminNode = container.querySelector('[data-slot-id="A01"]')!;
    expect(adminNode.querySelector('title')?.textContent).toContain('51G-777.77');
    expect(adminNode.querySelector('circle')).toBeInTheDocument();
    fireEvent.click(adminNode);
    expect(onSlotSelect).toHaveBeenLastCalledWith(adminSpot);
  });
});
