import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FixedSubscriptionSlotMap } from '../FixedSubscriptionSlotMap';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

vi.mock('@/services/api/parking-spot.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/parking-spot.service')>(
    '@/services/api/parking-spot.service'
  );
  return {
    ...actual,
    ParkingSpotService: {
      ...actual.ParkingSpotService,
      getFacilityInfo: vi.fn(),
      getSlots: vi.fn(),
    },
  };
});

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
  },
}));

describe('FixedSubscriptionSlotMap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(SignalRService.onSlotStatusChanged).mockReturnValue(() => {});
  });

  it('renders the building 2D map, blocks non-bookable slots, and selects bookable slots', async () => {
    const onSelect = vi.fn();
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue({
      id: 'lot-central',
      code: 'bai-xe-nguyen-hue',
      name: 'Bãi xe nhiều tầng A',
      floors: [
        { floorNumber: 0, name: 'Tầng G', totalSlots: 100, availableSlots: 50 },
        { floorNumber: 1, name: 'Tầng 1', totalSlots: 100, availableSlots: 50 },
      ],
    } as Awaited<ReturnType<typeof ParkingSpotService.getFacilityInfo>>);

    vi.mocked(ParkingSpotService.getSlots).mockImplementation(async (floor) => {
      if (floor === 0) {
        return [
          { id: 'slot-a01', slotCode: 'G-A01', status: 0 },
          { id: 'slot-a02', slotCode: 'G-A02', status: 0 },
        ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
      }
      return [
        { id: 'slot-g01', slotCode: '1-G01', status: 0 },
      ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
    });

    render(
      <FixedSubscriptionSlotMap
        lotId="lot-central"
        lotCode="bai-xe-nguyen-hue"
        lotName="Bãi xe nhiều tầng A"
        availableSlots={[
          { id: 'slot-a01', slotCode: 'G-A01', floorNumber: 0, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );

    const freeSlot = await screen.findByRole('button', { name: 'Ô A01, còn trống' });
    const busySlot = await screen.findByRole('button', { name: 'Ô A02, đã đặt trước' });

    fireEvent.click(busySlot);
    expect(onSelect).not.toHaveBeenCalled();
    expect(await screen.findByText(/Ô A02 hiện không khả dụng/i)).toBeInTheDocument();

    fireEvent.click(freeSlot);
    expect(onSelect).toHaveBeenCalledWith('slot-a01');
  });

  it('renders outdoor, underground, and diagonal 2D maps for each lot type', async () => {
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue(null);
    vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([
      { id: 'slot-1', slotCode: 'A01', status: 0 },
      { id: 'slot-2', slotCode: 'A02', status: 0 },
    ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>);

    const onSelect = vi.fn();
    const { rerender } = render(
      <FixedSubscriptionSlotMap
        lotId="lot-outdoor"
        lotCode="lot-outdoor"
        lotName="Bãi xe ngoài trời B"
        availableSlots={[
          { id: 'slot-1', slotCode: 'A01', floorNumber: 0, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );

    expect(await screen.findByRole('group', { name: 'Sơ đồ 2D bãi đỗ xe ngoài trời B' })).toBeInTheDocument();

    rerender(
      <FixedSubscriptionSlotMap
        lotId="lot-underground"
        lotCode="lot-underground"
        lotName="Bãi xe ngầm C"
        availableSlots={[
          { id: 'slot-1', slotCode: 'B1-A01', floorNumber: 0, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );

    expect(await screen.findByRole('group', { name: 'Sơ đồ 2D bãi đỗ xe ngầm C' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tầng B1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tầng B2' })).toBeInTheDocument();

    const undergroundBusySlot = await screen.findByRole('button', { name: 'Ô A02, đã đặt trước' });
    fireEvent.click(undergroundBusySlot);
    expect(onSelect).not.toHaveBeenCalled();
    expect(undergroundBusySlot).toHaveAttribute('aria-pressed', 'false');

    rerender(
      <FixedSubscriptionSlotMap
        lotId="lot-diagonal"
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        availableSlots={[
          { id: 'slot-1', slotCode: 'A01', floorNumber: 0, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );

    expect(await screen.findByRole('group', { name: 'Sơ đồ 2D bãi đỗ xe ngoài trời D' })).toBeInTheDocument();
  });

  it('toggles expanded fullscreen dialog mode and closes on Escape', async () => {
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue(null);
    vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([
      { id: 'slot-d01', slotCode: 'D01', status: 0 },
    ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>);

    render(
      <FixedSubscriptionSlotMap
        lotId="lot-diagonal"
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        availableSlots={[
          { id: 'slot-d01', slotCode: 'D01', floorNumber: 0, zoneName: 'Zone D', slotType: 'Standard' },
        ]}
        selectedSlotId="slot-d01"
        loading={false}
        onSelect={vi.fn()}
      />
    );

    await screen.findByRole('button', { name: /Ô D01, còn trống/ });
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng sơ đồ 2D' }));

    const dialog = await screen.findByRole('dialog', { name: 'Chọn ô đỗ cố định trên sơ đồ 2D' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
