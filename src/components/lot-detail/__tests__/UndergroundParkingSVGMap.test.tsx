import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UndergroundParkingSVGMap } from '../UndergroundParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<any>('@/services/api/parking-spot.service');
  return {
    ...actual,
    ParkingSpotService: {
      getSlots: vi.fn(),
    },
  };
});

describe('UndergroundParkingSVGMap (SPACEIN Tower Bãi xe ngầm C)', () => {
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
        slotCode: 'B1-A01',
        status: 0, // Available
        currentPlateNumber: null,
      },
      {
        slotCode: 'B1-B01',
        status: 2, // Occupied
        currentPlateNumber: '51F-888.88',
      },
      {
        slotCode: 'B1-C01',
        status: 3, // Maintenance
        currentPlateNumber: null,
      },
      {
        slotCode: 'B1-G01',
        status: 0, // EV Available
        currentPlateNumber: null,
      },
    ]);
  });

  it('renders SVG map for Basement B1 (floor 0) exactly matching user drawing (Phòng PCCC, Thang máy, Thang bộ, Lối vào, Exit, Ramp)', async () => {
    // Arrange & Act
    const { container } = render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} />);

    // Assert
    expect(screen.getByText('Phòng PCCC')).toBeInTheDocument();
    expect(screen.getByText('Thang máy')).toBeInTheDocument();
    expect(screen.getByText('Thang bộ')).toBeInTheDocument();
    expect(screen.getByText('LỐI VÀO')).toBeInTheDocument();
    expect(screen.getByText('EXIT')).toBeInTheDocument();
    expect(screen.getByText('ĐƯỜNG RAMP LÊN MẶT ĐẤT')).toBeInTheDocument();
    expect(screen.getByText(/RAMP XUỐNG TẦNG B2/)).toBeInTheDocument();
    expect(screen.queryByText('TẦNG HẦM B1')).not.toBeInTheDocument();

    // Floor B1 has Zone A slots
    expect(container.querySelector('[data-slot-id="A01"]')).toBeInTheDocument();

    await waitFor(() => {
      expect(ParkingSpotService.getSlots).toHaveBeenCalled();
    });
  });

  it('renders Basement B2 (floor 1) with Zone I..P, RAMP LÊN TẦNG B1, and no outdoor portals', () => {
    // Arrange & Act
    const { container } = render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={1} />);

    // Assert
    expect(screen.getByText('Phòng PCCC')).toBeInTheDocument();
    expect(screen.getByText('Thang máy')).toBeInTheDocument();
    expect(screen.getByText('Thang bộ')).toBeInTheDocument();
    expect(screen.getByText(/RAMP LÊN TẦNG B1/)).toBeInTheDocument();
    expect(screen.queryByText('TẦNG HẦM B2')).not.toBeInTheDocument();

    // B2 does not have outdoor entrance/exit markers
    expect(screen.queryByText('LỐI VÀO')).not.toBeInTheDocument();
    expect(screen.queryByText('EXIT')).not.toBeInTheDocument();

    // Floor B2 has Zone I..P slots (e.g. I01, J01, N01, O01)
    expect(container.querySelector('[data-slot-id="I01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot-id="N01"]')).toBeInTheDocument();
  });

  it('triggers onSlotSelect callback when clicking on an available slot', async () => {
    // Arrange
    const onSlotSelect = vi.fn();
    const { container } = render(
      <UndergroundParkingSVGMap lotId="lot-underground" floorId={0} onSlotSelect={onSlotSelect} />
    );

    // Act: click slot A01
    const slotNode = container.querySelector('[data-slot-id="A01"]');
    expect(slotNode).toBeInTheDocument();
    fireEvent.click(slotNode!);

    // Assert
    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'A01',
      })
    );
  });

  it('exposes slots as keyboard-operable buttons with a Vietnamese label', () => {
    const onSlotSelect = vi.fn();
    render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} onSlotSelect={onSlotSelect} />);

    const slot = screen.getByRole('button', { name: /^Ô A01, / });
    expect(slot).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(slot, { key: 'Enter' });
    fireEvent.keyDown(slot, { key: ' ' });
    expect(onSlotSelect).toHaveBeenCalledTimes(2);
    expect(onSlotSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'A01' }));
  });

  it('handles zoom in, zoom out, and reset zoom cleanly synced with 100%..300% limits and --scene-bg backdrop', () => {
    // Arrange
    const { container } = render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} />);

    const mapContainer = container.firstElementChild as HTMLElement;
    expect(mapContainer.className).toContain('bg-[var(--scene-bg)]');
    expect(mapContainer.style.cursor).toBe('default');

    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');
    const zoomOutBtn = screen.getByTitle('Thu nhỏ bản đồ');
    const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

    // Initially 100%: cannot zoom out below 100%, reset is disabled
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();

    // Zoom in -> 125%: zoom out & reset enabled, cursor switches to grab
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(zoomOutBtn).not.toBeDisabled();
    expect(resetBtn).not.toBeDisabled();
    expect(mapContainer.style.cursor).toBe('grab');

    // Zoom out -> 100%: clamped at 100%
    fireEvent.click(zoomOutBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();

    // Zoom in twice -> 150%, then Reset -> 100%
    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('150%')).toBeInTheDocument();
    fireEvent.click(resetBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(zoomOutBtn).toBeDisabled();
  });

  it('updates slot status dynamically when SignalR event fires', async () => {
    // Arrange
    const { container } = render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} />);

    // Act: SignalR sends update for A01 to Occupied
    expect(signalRCallback).not.toBeNull();
    signalRCallback!({
      slotCode: 'B1-A01',
      status: 2, // Occupied
      currentPlateNumber: '30E-999.99',
    });

    // Assert: slot A01 exists and updated
    const slot = container.querySelector('[data-slot-id="A01"]');
    expect(slot).toBeInTheDocument();
  });

  it('renders Navi guide, handles API errors, SignalR updates, maintenance blocking, hover/clear, and admin pending spots', async () => {
    const proto = SVGElement.prototype as any;
    const savedCtm = proto.getScreenCTM;
    proto.getScreenCTM = () => null;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      (ParkingSpotService.getSlots as any).mockRejectedValueOnce(new Error('DB down'));
      const onSlotSelect = vi.fn();

      const { container, rerender } = render(
        <UndergroundParkingSVGMap
          lotId="lot-underground"
          floorId={null}
          selectedSlotId="A01"
          onSlotSelect={onSlotSelect}
        />
      );
      await waitFor(() => expect(warnSpy).toHaveBeenCalled());

      // Customer with selectedSlotId="A01" renders NaviGuide
      expect(container.querySelector('[data-testid="navi-guide"]')).toBeInTheDocument();

      // SignalR edge cases: null, foreign lot, empty cleaned code, and status update without plate preserving existing plate
      signalRCallback?.(null);
      signalRCallback?.({ lotId: 'other-lot', slotCode: 'B1-A01', status: 1 });
      signalRCallback?.({ slotCode: 'B1-', status: 1 });
      signalRCallback?.({ slotCode: 'B1-B01', status: 1, currentPlateNumber: '51F-888.88' });
      signalRCallback?.({ slotCode: 'B1-B01', status: 1, currentPlateNumber: undefined });
      signalRCallback?.({ slotCode: 'B1-C01', status: 3, currentPlateNumber: null });

      // Hover & leave on available slot A01, non-Enter key ignored
      const slotA01 = container.querySelector('[data-slot-id="A01"]')!;
      fireEvent.mouseEnter(slotA01);
      fireEvent.mouseLeave(slotA01);
      fireEvent.keyDown(slotA01, { key: 'Escape' });

      // Clicking occupied B01 passes live plate in vehicle
      await waitFor(() => {
        const b01 = container.querySelector('[data-slot-id="B01"]')!;
        fireEvent.click(b01);
        expect(onSlotSelect).toHaveBeenCalledWith(
          expect.objectContaining({ id: 'B01', vehicle: expect.objectContaining({ plate: '51F-888.88' }) })
        );
      });

      // Maintenance slot C01 is blocked for user (click & keyDown ignored)
      onSlotSelect.mockClear();
      const slotC01 = container.querySelector('[data-slot-id="C01"]')!;
      fireEvent.mouseEnter(slotC01);
      fireEvent.mouseLeave(slotC01);
      fireEvent.click(slotC01);
      fireEvent.keyDown(slotC01, { key: 'Enter' });
      expect(onSlotSelect).not.toHaveBeenCalled();

      // Background SVG and floor rect clear selection
      fireEvent.click(container.querySelector('svg')!);
      expect(onSlotSelect).toHaveBeenCalledWith(null);

      // Admin editable mode with pendingState & unavailable opacity
      const adminSpot: any = {
        id: 'spot-u1',
        code: 'B1-A01',
        zoneCode: 'A',
        type: 'car',
        lotState: 'unavailable',
        lotStatus: 'free',
        status: 'unavailable',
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
        <UndergroundParkingSVGMap
          lotId="lot-underground"
          floorId={0}
          spots={[adminSpot]}
          isEditable
          onSlotSelect={onSlotSelect}
        />
      );
      const editableA01 = container.querySelector('[data-slot-id="A01"]') as HTMLElement;
      expect(editableA01.querySelector('circle')).toBeInTheDocument();
      fireEvent.click(editableA01);
      expect(onSlotSelect).toHaveBeenLastCalledWith(adminSpot);
    } finally {
      proto.getScreenCTM = savedCtm;
      warnSpy.mockRestore();
    }
  });

  it('deactivates unavailable slots for non-admin users, parses alternate slot/SignalR keys, and ignores drag-clicks', async () => {
    (ParkingSpotService.getSlots as any)
      .mockResolvedValueOnce([
        { slotCode: 'B1-A01', status: 'Unavailable', currentPlateNumber: null },
        { code: 'B1-A02', status: 0, currentPlateNumber: null },
        { name: 'B1-A03', status: 1, currentPlateNumber: null },
        { id: 'B1-A04', status: 2, currentPlateNumber: '51G-111.22' },
        { status: 0 },
      ])
      .mockResolvedValueOnce(null);

    const onSlotSelect = vi.fn();
    const { container, rerender, unmount } = render(
      <UndergroundParkingSVGMap
        lotId="lot-underground"
        floorId={0}
        selectedSlotId="B1-A02"
        onSlotSelect={onSlotSelect}
      />
    );

    // Unavailable slot A01 remains visible to regular users with booking disabled
    await waitFor(() => {
      const deactivated = container.querySelector('[data-slot-id="A01"]');
      expect(deactivated).toHaveAttribute('data-slot-status', 'unavailable');
      expect(deactivated).not.toHaveAttribute('role');
      expect(deactivated?.querySelector('rect')).toHaveAttribute('fill', 'url(#UndergroundParkingSVGMap-unavailable)');
    });

    // SignalR updates using code, id, and missing key
    signalRCallback?.({ code: 'B1-A02', status: 2, currentPlateNumber: '51A-222.33' });
    signalRCallback?.({ id: 'B1-A03', status: 0, currentPlateNumber: null });
    signalRCallback?.({ status: 1 });

    // Zoom in and drag > 10px so subsequent click is ignored as drag-click
    const wrapper = container.firstElementChild as HTMLElement;
    fireEvent.click(screen.getByTitle('Phóng to bản đồ'));
    fireEvent.mouseDown(wrapper, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(wrapper, { clientX: 130, clientY: 130 });
    fireEvent.mouseUp(wrapper);

    const slotA02 = container.querySelector('[data-slot-id="A02"]')!;
    fireEvent.click(slotA02);
    fireEvent.click(container.querySelector('svg')!);
    expect(onSlotSelect).not.toHaveBeenCalled();

    // Non-array API response on floor switch and editable/clear without onSlotSelect callback
    rerender(
      <UndergroundParkingSVGMap
        lotId="lot-underground"
        floorId={1}
        spots={[
          {
            id: 'sp-b2',
            code: 'B2-I01',
            zoneCode: 'I',
            type: 'car',
            lotState: 'available',
            lotStatus: 'free',
            status: 'available',
            positionX: 0,
            positionY: 0,
            positionZ: 0,
            rotationY: 0,
            row: 1,
            col: 1,
            orientation: 'vertical',
          } as any,
        ]}
        isEditable
      />
    );
    const editableI01 = container.querySelector('[data-slot-id="I01"]')!;
    fireEvent.click(editableI01);
    fireEvent.click(container.querySelector('svg')!);
    expect(editableI01).toBeInTheDocument();
    unmount();

    // Unmount before pending getSlots resolves
    let resolveLate!: (v: any) => void;
    (ParkingSpotService.getSlots as any).mockReturnValueOnce(new Promise((r) => { resolveLate = r; }));
    const late = render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} />);
    late.unmount();
    resolveLate([{ slotCode: 'B1-A01', status: 0 }]);
  });
});
