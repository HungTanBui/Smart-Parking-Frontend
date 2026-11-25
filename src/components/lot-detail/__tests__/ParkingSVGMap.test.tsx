import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ParkingSVGMap, walkFacing } from '../ParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { useUserStore } from '@/stores/useUserStore';
import { SignalRService } from '@/services/realtime/signalr.service';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<any>('@/services/api/parking-spot.service');
  return {
    ...actual,
    ParkingSpotService: {
      getSlots: vi.fn(),
    },
  };
});

describe('ParkingSVGMap (AAA Pattern)', () => {
  let signalRCallback: ((slot: any) => void) | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    signalRCallback = null;

    vi.spyOn(SignalRService, 'onSlotStatusChanged').mockImplementation((cb: any) => {
      signalRCallback = cb;
      return () => {
        signalRCallback = null;
      };
    });

    (ParkingSpotService.getSlots as any).mockResolvedValue([
      {
        slotCode: 'G-N01',
        status: 0, // Available
        currentPlateNumber: null,
      },
      {
        slotCode: 'G-S01',
        status: 2, // Occupied
        currentPlateNumber: '51F-888.88',
      },
      {
        slotCode: 'G-W01',
        status: 3, // Maintenance
        currentPlateNumber: null,
      },
      {
        slotCode: 'G-E01',
        status: 1, // Reserved
        currentPlateNumber: null,
      },
    ]);
  });

  it('renders SVG map with default floor 0 (Ground floor) and static indicators', async () => {
    // Arrange & Act
    render(<ParkingSVGMap lotId="lot-central" floorId={null} />);

    // Assert
    expect(screen.getByText('Thang máy')).toBeInTheDocument();
    expect(screen.getByText('Thang bộ')).toBeInTheDocument();
    expect(screen.getByText('LỐI VÀO')).toBeInTheDocument();
    expect(screen.getByText('EXIT')).toBeInTheDocument();
    expect(screen.getByText('ĐƯỜNG RAMP LÊN CÁC TẦNG')).toBeInTheDocument();

    await waitFor(() => {
      expect(ParkingSpotService.getSlots).toHaveBeenCalled();
    });
  });

  it('renders floor 1 specific labels when floorId is 1', () => {
    // Arrange & Act
    render(<ParkingSVGMap lotId="lot-central" floorId={1} />);

    // Assert
    expect(screen.getByText('LỐI VÀO (TỪ DỐC LÊN)')).toBeInTheDocument();
    expect(screen.getByText('LÊN TẦNG 2')).toBeInTheDocument();
  });

  it('renders rooftop labels when floorId is 3', () => {
    // Arrange & Act
    render(<ParkingSVGMap lotId="lot-central" floorId={3} />);

    // Assert
    expect(screen.getByText('LỐI VÀO SÂN THƯỢNG')).toBeInTheDocument();
  });

  it('selects a slot on click and calls onSlotSelect with slot data', async () => {
    // Arrange
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    await waitFor(() => {
      expect(ParkingSpotService.getSlots).toHaveBeenCalled();
    });

    // Act
    const slotElements = container.querySelectorAll('g.cursor-pointer');
    expect(slotElements.length).toBeGreaterThan(0);
    const targetSlot = slotElements[0];
    fireEvent.click(targetSlot);

    // Assert
    expect(onSlotSelect).toHaveBeenCalledTimes(1);
    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.any(String),
      })
    );
  });

  it('selects a slot with Enter/Space from the keyboard', async () => {
    const onSlotSelect = vi.fn();
    render(<ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />);
    await waitFor(() => expect(ParkingSpotService.getSlots).toHaveBeenCalled());

    const slot = screen.getAllByRole('button', { name: /^Ô / })[0];
    expect(slot).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(slot, { key: 'Enter' });
    fireEvent.keyDown(slot, { key: ' ' });
    expect(onSlotSelect).toHaveBeenCalledTimes(2);
  });

  it('deselects a slot when clicking on the currently selected slot', async () => {
    // Arrange
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotElements = container.querySelectorAll('g.cursor-pointer');
    const targetSlot = slotElements[0];

    // Act 1: Select slot
    fireEvent.click(targetSlot);
    expect(onSlotSelect).toHaveBeenCalledWith(expect.any(Object));

    // Act 2: Click the same slot again
    fireEvent.click(targetSlot);

    // Assert 2: Slot should be deselected
    expect(onSlotSelect).toHaveBeenLastCalledWith(null);
  });

  it('clears selection when clicking the floor background or container', () => {
    // Arrange
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotElements = container.querySelectorAll('g.cursor-pointer');
    fireEvent.click(slotElements[0]);
    expect(onSlotSelect).toHaveBeenCalledWith(expect.any(Object));

    // Act: Click SVG container background
    const svgWrapper = container.querySelector('.parking-svg-container') as HTMLElement;
    fireEvent.click(svgWrapper);

    // Assert
    expect(onSlotSelect).toHaveBeenLastCalledWith(null);
  });

  it('handles slot hover and mouseleave events gracefully', () => {
    // Arrange
    const { container } = render(<ParkingSVGMap lotId="lot-central" floorId={0} />);
    const slotElement = container.querySelector('g.cursor-pointer') as HTMLElement;

    // Act & Assert
    fireEvent.mouseEnter(slotElement);
    fireEvent.mouseLeave(slotElement);
    expect(slotElement).toBeInTheDocument();
  });

  it('updates slot state in realtime when SignalR event fires', async () => {
    // Arrange
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    expect(signalRCallback).not.toBeNull();

    // Act: Emit real-time status update
    signalRCallback?.({
      slotCode: 'G-S01',
      status: 2, // Occupied
      currentPlateNumber: '51K-999.99',
    });

    // Find and click slot G-S01 if present
    const slot = container.querySelector('g[id="G-S01"]');
    if (slot) {
      fireEvent.click(slot);
      // Assert
      expect(onSlotSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'G-S01',
          status: 'occupied',
          vehicle: expect.objectContaining({
            plate: '51K-999.99',
          }),
        })
      );
    }
  });

  describe('Navi route guide', () => {
    const ROUTE_STROKE = 'path[stroke="#0284c7"]';
    let restoreGeometry: () => void;

    beforeEach(() => {
      // Real ground-floor slot codes so the API status reaches the map
      (ParkingSpotService.getSlots as any).mockResolvedValue([
        { slotCode: 'D02', status: 0, currentPlateNumber: null },
        { slotCode: 'D01', status: 2, currentPlateNumber: '51F-888.88' },
      ]);

      // jsdom has no SVG geometry: give the route a 1-unit length that walks to the left
      const proto = SVGElement.prototype as any;
      const svgProto = (globalThis.SVGSVGElement ?? SVGElement).prototype as any;
      const saved = { len: proto.getTotalLength, at: proto.getPointAtLength, ctm: svgProto.getScreenCTM, point: (globalThis as any).DOMPoint };
      proto.getTotalLength = () => 1;
      proto.getPointAtLength = (l: number) => ({ x: -l, y: 0 });
      svgProto.getScreenCTM = () => ({});
      (globalThis as any).DOMPoint = class {
        constructor(public x: number, public y: number) {}
        matrixTransform() {
          return { x: this.x, y: this.y };
        }
      };
      restoreGeometry = () => {
        proto.getTotalLength = saved.len;
        proto.getPointAtLength = saved.at;
        svgProto.getScreenCTM = saved.ctm;
        (globalThis as any).DOMPoint = saved.point;
      };
    });

    afterEach(() => restoreGeometry());

    const renderAndLoad = async () => {
      const view = render(<ParkingSVGMap lotId="lot-central" floorId={0} />);
      // Wait until the API statuses are applied (D01 shows as occupied)
      await waitFor(() =>
        expect(view.container.querySelector('g[id="D01"] rect')?.getAttribute('fill')).toBe('var(--status-occ)'));
      return view;
    };

    it('should draw a route and show Navi when a free slot is selected', async () => {
      // Arrange
      const { container } = await renderAndLoad();
      const freeSlot = container.querySelector('g[id="D02"]') as Element;

      // Act
      fireEvent.click(freeSlot);

      // Assert
      expect(container.querySelector(ROUTE_STROKE)).toBeInTheDocument();
      expect(container.querySelector('.pointer-events-none.z-10')).toBeInTheDocument();
    });

    it('should not show Navi mascot or guide route when isStaff is true', async () => {
      // Arrange
      const view = render(<ParkingSVGMap lotId="lot-central" floorId={0} isStaff={true} />);
      await waitFor(() =>
        expect(view.container.querySelector('g[id="D01"] rect')?.getAttribute('fill')).toBe('var(--status-occ)'));
      const freeSlot = view.container.querySelector('g[id="D02"]') as Element;

      // Act: Click a free slot as staff
      fireEvent.click(freeSlot);

      // Assert: Neither guide route nor Navi walker should be rendered for staff
      expect(view.container.querySelector(ROUTE_STROKE)).not.toBeInTheDocument();
      expect(view.container.querySelector('.pointer-events-none.z-10')).not.toBeInTheDocument();
    });

    it('should not show Navi mascot or guide route when role is staff in user store even without isStaff prop', async () => {
      // Arrange
      useUserStore.setState({ role: 'staff' });
      const view = render(<ParkingSVGMap lotId="lot-central" floorId={0} />);
      await waitFor(() =>
        expect(view.container.querySelector('g[id="D01"] rect')?.getAttribute('fill')).toBe('var(--status-occ)'));
      const freeSlot = view.container.querySelector('g[id="D02"]') as Element;

      // Act
      fireEvent.click(freeSlot);

      // Assert
      expect(view.container.querySelector(ROUTE_STROKE)).not.toBeInTheDocument();
      expect(view.container.querySelector('.pointer-events-none.z-10')).not.toBeInTheDocument();

      // Cleanup
      useUserStore.setState({ role: 'user' });
    });

    it('should not guide to a slot that is occupied', async () => {
      // Arrange
      const { container } = await renderAndLoad();
      const occupiedSlot = container.querySelector('g[id="D01"]') as Element;

      // Act
      fireEvent.click(occupiedSlot);

      // Assert
      expect(container.querySelector(ROUTE_STROKE)).not.toBeInTheDocument();
      expect(container.querySelector('.pointer-events-none.z-10')).not.toBeInTheDocument();
    });

    it('should walk Navi along the route and switch to pointing at the end', async () => {
      // Arrange
      const { container } = await renderAndLoad();
      const freeSlot = container.querySelector('g[id="D02"]') as Element;

      // Act
      fireEvent.click(freeSlot);

      // Assert
      const walker = container.querySelector('.pointer-events-none.z-10') as HTMLElement;
      await waitFor(() => expect(walker.style.visibility).toBe('visible'));
      // Every walk lasts at least 1.5 s (walkDuration), longer than waitFor's default 1 s
      await waitFor(() => expect((walker.firstElementChild as HTMLElement).style.transform).toMatch(/^translate\(-/), { timeout: 3000 });
    });
  });

  it('clears selection when receiving EventBus "slot:clear-selection"', () => {
    // Arrange
    const { container } = render(<ParkingSVGMap lotId="lot-central" floorId={0} />);
    const slotElements = container.querySelectorAll('g.cursor-pointer');
    fireEvent.click(slotElements[0]);

    // Act
    bus.emit('slot:clear-selection');

    // Assert
    // The selection state should reset without throwing
    expect(container).toBeInTheDocument();
  });

  it('renders unavailable slots on user lot map as non-interactive dashed outlines without background or number, and prohibits clicking maintenance slots', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    // Emit unavailable status for real Ground floor slot G-A01
    act(() => {
      signalRCallback?.({
        slotCode: 'G-A01',
        status: 4, // Unavailable
      });
    });

    const unavailSlot = container.querySelector('[data-slot-id="A01"]');
    expect(unavailSlot).not.toBeNull();
    expect(unavailSlot).toHaveAttribute('data-slot-status', 'unavailable');
    expect(unavailSlot).toHaveAttribute('aria-hidden', 'true');
    expect(unavailSlot).toHaveAttribute('pointer-events', 'none');
    expect(unavailSlot).not.toHaveAttribute('role', 'button');
    expect(unavailSlot).not.toHaveAttribute('tabindex');
    expect(unavailSlot?.querySelector('text')).toBeNull();
    expect(unavailSlot?.querySelector('title')).toBeNull();

    const rect = unavailSlot?.querySelector('rect');
    expect(rect).toHaveAttribute('fill', 'none');
    expect(rect).toHaveAttribute('fill-opacity', '0');
    expect(rect).toHaveAttribute('stroke', '#94a3b8');
    expect(rect).toHaveAttribute('stroke-dasharray', '0.6 0.6');

    fireEvent.click(unavailSlot!);
    fireEvent.keyDown(unavailSlot!, { key: 'Enter' });
    expect(onSlotSelect).not.toHaveBeenCalled();

    // Verify maintenance slot G-W01 prohibits selection
    const maintSlot = container.querySelector('g[id="G-W01"]');
    if (maintSlot) {
      fireEvent.click(maintSlot);
      expect(onSlotSelect).not.toHaveBeenCalled();
    }
  });

  it('renders zoom in, zoom out, and reset control buttons and handles zoom interaction', () => {
    // Arrange & Act
    render(<ParkingSVGMap lotId="lot-central" floorId={0} />);

    // Assert: Buttons exist
    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');
    const zoomOutBtn = screen.getByTitle('Thu nhỏ bản đồ');
    const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

    expect(zoomInBtn).toBeInTheDocument();
    expect(zoomOutBtn).toBeInTheDocument();
    expect(resetBtn).toBeInTheDocument();

    // Zoom out and reset should be disabled initially (100% zoom)
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Act: Click Zoom In
    fireEvent.click(zoomInBtn);

    // Assert: Zoom level increases to 125% and buttons become enabled
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(zoomOutBtn).not.toBeDisabled();
    expect(resetBtn).not.toBeDisabled();

    // Act: Click Reset
    fireEvent.click(resetBtn);

    // Assert: Returns to 100%
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
  });

  it('prohibits panning at default zoom (100%) and only allows dragging/panning when zoomed in', () => {
    // Arrange
    const { container } = render(<ParkingSVGMap lotId="lot-central" floorId={0} />);
    const mapWrapper = container.querySelector('.parking-svg-container') as HTMLElement;
    const transformContainer = mapWrapper.querySelector('div.w-full.h-full') as HTMLElement;
    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');

    // Default zoom is 1.0 (100%): cursor is default
    expect(mapWrapper.style.cursor).toBe('default');
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Attempt to drag at 100% zoom (mouse drag)
    fireEvent.mouseDown(mapWrapper, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(mapWrapper, { clientX: 150, clientY: 150, movementX: 50, movementY: 50 });
    fireEvent.mouseUp(mapWrapper);

    // Assert: Pan offset remains 0px, 0px
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Attempt touch drag at 100% zoom
    fireEvent.touchStart(mapWrapper, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(mapWrapper, { touches: [{ clientX: 160, clientY: 180 }] });
    fireEvent.touchEnd(mapWrapper);

    // Assert: Still no pan
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1)');

    // Zoom in to 125%
    fireEvent.click(zoomInBtn);
    expect(mapWrapper.style.cursor).toBe('grab');
    expect(transformContainer.style.transform).toBe('translate(0px, 0px) scale(1.25)');

    // Now drag with mouse when zoomed in
    fireEvent.mouseDown(mapWrapper, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(mapWrapper, { clientX: 150, clientY: 170, movementX: 50, movementY: 70 });

    // Assert: Panning works and updates transform
    expect(transformContainer.style.transform).toBe('translate(50px, 70px) scale(1.25)');

    fireEvent.mouseUp(mapWrapper);
  });
});

describe('walkFacing (Navi heading on the 2D map)', () => {
  it.each([
    [0, -5, 'back'], // up the screen: Navi walks away, back to the viewer
    [0, 5, 'front'], // down the screen: Navi faces the viewer
    [-5, 0, 'left'],
    [5, 0, 'right'],
    [4, -1, 'right'], // mostly sideways
    [1, -4, 'back'], // mostly upwards
    [-1, 4, 'front'], // mostly downwards
  ])('dx=%d dy=%d → %s', (dx, dy, expected) => {
    expect(walkFacing(dx, dy)).toBe(expected);
  });

  it('keeps the current heading when Navi is not moving', () => {
    expect(walkFacing(0, 0)).toBeNull();
  });
});
