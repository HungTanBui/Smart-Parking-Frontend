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

  it('handles underground multi-floor facility info, floor tab switching, slot deselection, and empty floor fallback', async () => {
    const onSelect = vi.fn();
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue({
      id: 'lot-underground',
      code: 'lot-underground',
      name: 'Bãi ngầm B1-B3',
      floors: [
        { floorNumber: 0, name: 'B1', totalSlots: 20, availableSlots: 5 },
        { floorNumber: 1, name: 'B2', totalSlots: 20, availableSlots: 5 },
        { floorNumber: 2, name: 'B3', totalSlots: 20, availableSlots: 0 },
      ],
    } as Awaited<ReturnType<typeof ParkingSpotService.getFacilityInfo>>);

    vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([
      { id: 'slot-occ', slotCode: 'B1-A02', status: 2 }, // occupied physical slot
      { id: 'slot-maint', slotCode: 'B1-A03', status: 3 }, // maintenance physical slot
    ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>);

    const { rerender } = render(
      <FixedSubscriptionSlotMap
        lotId="lot-underground"
        availableSlots={[
          // Bookable slot not present in physicalSlots exercises fallback override loop
          { id: 'slot-b1-a01', slotCode: 'B1-A01', floorNumber: 0, zoneName: 'A', slotType: 'Standard' },
        ]}
        selectedSlotId="slot-b1-a01"
        loading={false}
        onSelect={onSelect}
      />
    );

    expect(await screen.findByRole('tab', { name: 'Tầng B3' })).toBeInTheDocument();
    const selectedSlotBtn = await screen.findByRole('button', { name: /Ô A01, còn trống/i });

    // Clicking the already-selected slot on the map deselects it
    fireEvent.click(selectedSlotBtn);
    expect(onSelect).toHaveBeenCalledWith('');

    // Clicking 'Bỏ chọn' button in footer also deselects
    onSelect.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(onSelect).toHaveBeenCalledWith('');

    // Switch to floor B3 (floorNumber = 2) which has 0 bookable slots
    fireEvent.click(screen.getByRole('tab', { name: 'Tầng B3' }));
    expect(await screen.findByText('Tầng này chưa có ô khả dụng cho kỳ vé đã chọn.')).toBeInTheDocument();
    // Selected slot footer still shows its own floor label while viewing another floor
    expect(screen.getByText(/Ô A01 · Tầng B1/)).toBeInTheDocument();

    // Rerender building lot when getFacilityInfo & FixedSubscriptionSlotMap's getSlots reject, deriving floors from availableSlots then empty default
    vi.mocked(ParkingSpotService.getFacilityInfo).mockImplementation(async (id) => {
      if (id === 'lot-building-fallback') throw new Error('offline');
      return null;
    });
    vi.mocked(ParkingSpotService.getSlots).mockImplementation(async (floor, id) => {
      if (id === 'lot-building-fallback' && floor !== null) throw new Error('offline');
      return [] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>;
    });

    rerender(
      <FixedSubscriptionSlotMap
        lotId="lot-building-fallback"
        lotName="Bãi cao tầng X"
        availableSlots={[
          { id: 's-f0', slotCode: 'G-A01', floorNumber: 0, zoneName: 'A', slotType: 'Standard' },
          { id: 's-f2', slotCode: '2-A01', floorNumber: 2, zoneName: 'A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={true}
        onSelect={onSelect}
      />
    );

    expect(await screen.findByRole('tab', { name: 'Tầng G' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tầng 2' })).toBeInTheDocument();
    expect(screen.getByText('Đang kiểm tra chỗ trống…')).toBeInTheDocument();

    // Empty availableSlots + no facilityInfo falls back to default 4 building floors (G, 1, 2, 3)
    rerender(
      <FixedSubscriptionSlotMap
        lotId="lot-building-empty"
        lotName="Bãi cao tầng Y"
        availableSlots={[]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );
    expect(await screen.findByRole('tab', { name: 'Tầng 3' })).toBeInTheDocument();

    // Expand dialog -> test non-Escape key, backdrop click, X close button, and Thu gọn button
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng sơ đồ 2D' }));
    const dialog = await screen.findByRole('dialog', { name: 'Chọn ô đỗ cố định trên sơ đồ 2D' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Backdrop click closes dialog
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Re-open and close via X button ('Đóng sơ đồ mở rộng')
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng sơ đồ 2D' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng sơ đồ mở rộng' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Re-open and close via 'Thu gọn sơ đồ 2D'
    fireEvent.click(screen.getByRole('button', { name: 'Mở rộng sơ đồ 2D' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn sơ đồ 2D' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('selects and clears slots on outdoor single-floor map, falls back to floor label, and ignores late responses after unmount', async () => {
    const onSelect = vi.fn();
    vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValue(null);
    vi.mocked(ParkingSpotService.getSlots).mockResolvedValue([
      { id: 'slot-1', slotCode: 'A01', status: 0 },
      { id: 'slot-2', slotCode: 'A02', status: 0 },
    ] as Awaited<ReturnType<typeof ParkingSpotService.getSlots>>);

    const { rerender, unmount } = render(
      <FixedSubscriptionSlotMap
        lotId="lot-outdoor"
        lotCode="lot-outdoor"
        lotName="Bãi xe ngoài trời B"
        availableSlots={[
          { id: 'slot-1', slotCode: 'A01', floorNumber: 1, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId="slot-1"
        loading={false}
        onSelect={onSelect}
      />
    );

    // Outdoor lot with selectedSlot on floorNumber=1 exercises formatFloorTabLabel fallback ("Ngoài trời")
    expect(await screen.findByText(/Ô A01 · Ngoài trời/)).toBeInTheDocument();

    // Clicking the already-selected slot on OutdoorParkingSVGMap emits onSlotSelect(null) -> clears selection
    const availBtn = await screen.findByRole('button', { name: /Ô A01, còn trống/ });
    fireEvent.click(availBtn);
    expect(onSelect).toHaveBeenCalledWith('');

    // Rerender without selection and click available slot A01 on single-floor outdoor map -> selects slot-1
    onSelect.mockClear();
    rerender(
      <FixedSubscriptionSlotMap
        lotId="lot-outdoor"
        lotCode="lot-outdoor"
        lotName="Bãi xe ngoài trời B"
        availableSlots={[
          { id: 'slot-1', slotCode: 'A01', floorNumber: 1, zoneName: 'Zone A', slotType: 'Standard' },
        ]}
        selectedSlotId=""
        loading={false}
        onSelect={onSelect}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: /Ô A01, còn trống/ }));
    expect(onSelect).toHaveBeenCalledWith('slot-1');

    // Clicking an unavailable slot on single-floor outdoor map shows unavailable notice
    onSelect.mockClear();
    const busyBtn = await screen.findByRole('button', { name: /Ô A02, đã đặt trước/ });
    fireEvent.click(busyBtn);
    expect(onSelect).not.toHaveBeenCalled();
    expect(await screen.findByText(/Ô A02 hiện không khả dụng/i)).toBeInTheDocument();
    unmount();

    // Unmount while getFacilityInfo and getSlots are still pending (both resolve and reject)
    let resolveFac!: (v: any) => void;
    let resolveSlots!: (v: any) => void;
    vi.mocked(ParkingSpotService.getFacilityInfo).mockReturnValueOnce(new Promise((r) => { resolveFac = r; }));
    vi.mocked(ParkingSpotService.getSlots).mockReturnValueOnce(new Promise((r) => { resolveSlots = r; }));
    const v1 = render(
      <FixedSubscriptionSlotMap
        lotId="lot-outdoor"
        lotCode="lot-outdoor"
        availableSlots={[]}
        selectedSlotId=""
        loading={false}
        onSelect={vi.fn()}
      />
    );
    v1.unmount();
    resolveFac({ id: 'lot-outdoor', code: 'lot-outdoor', name: 'B', floors: [] });
    resolveSlots(null);

    let rejectFac!: (e: Error) => void;
    let rejectSlots!: (e: Error) => void;
    vi.mocked(ParkingSpotService.getFacilityInfo).mockReturnValueOnce(new Promise((_, r) => { rejectFac = r; }));
    vi.mocked(ParkingSpotService.getSlots).mockImplementationOnce(() => new Promise((_, r) => { rejectSlots = r; }));
    const v2 = render(
      <FixedSubscriptionSlotMap
        lotId="lot-outdoor"
        lotCode="lot-outdoor"
        availableSlots={[]}
        selectedSlotId=""
        loading={false}
        onSelect={vi.fn()}
      />
    );
    v2.unmount();
    rejectFac(new Error('cancelled'));
    rejectSlots(new Error('cancelled'));
  });
});
