import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import OutdoorParkingSVGMap from '../OutdoorParkingSVGMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: {
    getSlots: vi.fn(),
  },
  STATUS_ENUM_TO_STRING: {
    0: 'available',
    1: 'occupied',
    2: 'reserved',
    3: 'maintenance',
  },
}));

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
    expect(container.querySelector('[data-lot-surface="true"]')).toBeInTheDocument();

    // Check key slots
    expect(container.querySelector('[data-slot-id="A-W01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot-id="L-01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot-id="K-01"]')).toBeInTheDocument();

    // Total slots count
    expect(container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(232);

    // Gate and Zone markers
    expect(screen.getByText(/KHU SẠC XE ĐIỆN/)).toBeInTheDocument();
    expect(screen.getByText('ZONE L')).toBeInTheDocument();
    expect(screen.getByText('Lối vào')).toBeInTheDocument();
    expect(screen.getByText('Exit')).toBeInTheDocument();
  });

  it('passes the clicked slot with live layout data to onSlotSelect callback', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotNode = container.querySelector('[data-slot-id="A-W01"]')!;
    fireEvent.click(slotNode);

    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'A-W01',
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
        selectedSlotId="A-W01"
        onSlotSelect={onSlotSelect}
      />
    );

    const slotNode = container.querySelector('[data-slot-id="A-W01"]')!;
    fireEvent.click(slotNode);

    expect(onSlotSelect).toHaveBeenCalledWith(null);
  });

  it('supports keyboard accessibility via Enter and Space keys', () => {
    const onSlotSelect = vi.fn();
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} onSlotSelect={onSlotSelect} />
    );

    const slotNode = container.querySelector('[data-slot-id="B-W02"]')!;
    
    // Press Space
    fireEvent.keyDown(slotNode, { key: ' ' });
    expect(onSlotSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'B-W02' }));

    // Press Enter on another slot
    const slotNode2 = container.querySelector('[data-slot-id="C-W03"]')!;
    fireEvent.keyDown(slotNode2, { key: 'Enter' });
    expect(onSlotSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'C-W03' }));
  });

  it('applies yellow stroke highlight to the selected slot', () => {
    const { container } = render(
      <OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} selectedSlotId="A-W01" />
    );

    const rect = container.querySelector('[data-slot-id="A-W01"] rect');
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
        slotCode: 'A-W01',
        status: 1, // occupied
        currentPlateNumber: '51K-999.88',
      });
    });

    await waitFor(() => {
      const rect = container.querySelector('[data-slot-id="A-W01"] rect');
      expect(rect).toHaveAttribute('fill', 'var(--status-occ)');
    });

    // Clicking the slot now includes the live vehicle plate
    fireEvent.click(container.querySelector('[data-slot-id="A-W01"]')!);
    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'A-W01',
        status: 'occupied',
        vehicle: expect.objectContaining({ plate: '51K-999.88' }),
      })
    );
  });

  it('loads initial slot statuses from ParkingSpotService and handles errors gracefully', async () => {
    (ParkingSpotService.getSlots as any).mockResolvedValueOnce([
      { slotCode: 'A-W02', status: 2, currentPlateNumber: '51F-123.45' }, // reserved
    ]);

    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    await waitFor(() => {
      const rect = container.querySelector('[data-slot-id="A-W02"] rect');
      expect(rect).toHaveAttribute('fill', 'var(--status-res)');
    });
  });

  it('safely handles empty or rejected API response without crashing', async () => {
    (ParkingSpotService.getSlots as any).mockRejectedValueOnce(new Error('Network failure'));

    const { container } = render(<OutdoorParkingSVGMap lotId="lot-outdoor" floorId={0} />);

    // Should still render fallback default layout safely
    expect(container.querySelectorAll('[data-parking-slot="true"]')).toHaveLength(232);
  });
});
