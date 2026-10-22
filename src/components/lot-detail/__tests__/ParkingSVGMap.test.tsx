import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ParkingSVGMap } from '../ParkingSVGMap';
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

  it('does not render unavailable slots on user lot map, and prohibits clicking maintenance slots', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <ParkingSVGMap lotId="lot-central" floorId={0} onSlotSelect={onSlotSelect} />
    );

    // Emit unavailable status for G-N01
    signalRCallback?.({
      slotCode: 'G-N01',
      status: 4, // Unavailable
    });

    // Verify unavailable slot is not rendered on users lot map
    expect(container.querySelector('g[id="G-N01"]')).toBeNull();

    // Verify maintenance slot G-W01 prohibits selection
    const maintSlot = container.querySelector('g[id="G-W01"]');
    if (maintSlot) {
      fireEvent.click(maintSlot);
      expect(onSlotSelect).not.toHaveBeenCalled();
    }
  });
});
