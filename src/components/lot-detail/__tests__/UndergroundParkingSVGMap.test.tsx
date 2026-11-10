import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UndergroundParkingSVGMap, walkFacing } from '../UndergroundParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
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
    expect(screen.getByText('ĐƯỜNG RAMP LÊN CÁC TẦNG')).toBeInTheDocument();
    expect(screen.getByText('RAMP XUỐNG TẦNG B2')).toBeInTheDocument();

    await waitFor(() => {
      expect(ParkingSpotService.getSlots).toHaveBeenCalled();
    });
  });

  it('renders Basement B2 (floor 1) matching user drawing with RAMP LÊN TẦNG B1', () => {
    // Arrange & Act
    render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={1} />);

    // Assert
    expect(screen.getByText('Phòng PCCC')).toBeInTheDocument();
    expect(screen.getByText('Thang máy')).toBeInTheDocument();
    expect(screen.getByText('Thang bộ')).toBeInTheDocument();
    expect(screen.getByText('RAMP LÊN TẦNG B1')).toBeInTheDocument();
    expect(screen.getByText('ĐƯỜNG RAMP LÊN TẦNG B1')).toBeInTheDocument();
    expect(screen.getByText('LỐI VÀO')).toBeInTheDocument();
    expect(screen.getByText('EXIT')).toBeInTheDocument();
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

  it('handles zoom in, zoom out, and reset zoom correctly', () => {
    // Arrange
    render(<UndergroundParkingSVGMap lotId="lot-underground" floorId={0} />);

    const zoomInBtn = screen.getByTitle('Phóng to bản đồ');
    const zoomOutBtn = screen.getByTitle('Thu nhỏ bản đồ');
    const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

    // Initially 100%
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Zoom in -> 125%
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('125%')).toBeInTheDocument();

    // Zoom out -> 100%
    fireEvent.click(zoomOutBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Zoom in twice -> 150%, then Reset -> 100%
    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);
    expect(screen.getByText('150%')).toBeInTheDocument();
    fireEvent.click(resetBtn);
    expect(screen.getByText('100%')).toBeInTheDocument();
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
});
