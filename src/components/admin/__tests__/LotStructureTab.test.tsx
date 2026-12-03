import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import type { LotFloor, LotSlot, LotZone } from '@/domain/entities/parking-lot-management.entity';

vi.mock('@/services/api/parking-lot.service', () => ({
  parkingLotAdminService: {
    getFloors: vi.fn(),
    getZones: vi.fn(),
    getZoneSlots: vi.fn(),
    createFloor: vi.fn(),
    updateFloor: vi.fn(),
    deleteFloor: vi.fn(),
    createZone: vi.fn(),
    updateZone: vi.fn(),
    deleteZone: vi.fn(),
    bulkCreateSlots: vi.fn(),
    updateSlot: vi.fn(),
    deleteSlot: vi.fn(),
  },
}));

import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import LotStructureTab from '../LotStructureTab';

const service = vi.mocked(parkingLotAdminService);

// Floors, zones and slots load one after another: give the whole chain time when the suite runs in parallel
const waitForSlots = (testId = 'slot-G-A01') => screen.findByTestId(testId, {}, { timeout: 5000 });

const floor: LotFloor = { id: 'f0', parkingLotId: 'L', floorNumber: 0, name: 'Tầng trệt', shortName: 'G', slotPrefix: 'G', elevation: 0, isRooftop: false, zoneCount: 1, slotCount: 2 };
const zone: LotZone = { id: 'zA', parkingLotId: 'L', floorId: 'f0', zoneCode: 'A', zoneName: 'Khu A', description: null, slotCount: 2 };
const slot = (code: string, status: LotSlot['status']): LotSlot => ({
  id: `s-${code}`, parkingLotId: 'L', floorId: 'f0', zoneId: 'zA', zoneCode: 'A', slotCode: code, slotNumber: 1,
  status, slotType: 'Standard', isNearElevator: false, positionX: 0, positionY: 0, positionZ: 0, rotationY: 0,
  lastStatusChangedAt: '2026-10-19T08:00:00Z',
});

describe('LotStructureTab', () => {
  beforeEach(() => {
    service.getFloors.mockResolvedValue([floor]);
    service.getZones.mockResolvedValue([zone]);
    service.getZoneSlots.mockResolvedValue([slot('G-A01', 'Available'), slot('G-A02', 'Occupied')]);
  });

  it('shows floors → zones → slots with the map status colors', async () => {
    render(<><Toaster /><LotStructureTab lotId="L" canManage onChanged={vi.fn()} /></>);

    expect(await screen.findByText('Tầng trệt')).toBeInTheDocument();
    expect(await screen.findByText('Khu A')).toBeInTheDocument();
    const occupied = await waitForSlots('slot-G-A02');
    expect(occupied).toHaveTextContent('Đang đỗ');
    expect(occupied.style.borderLeft).toContain('var(--status-occ)');
    expect(screen.getByTestId('slot-G-A01').style.borderLeft).toContain('var(--status-avail)');
  });

  it('bulk creates slots and tells the parent to refresh totals', async () => {
    const onChanged = vi.fn();
    service.bulkCreateSlots.mockResolvedValue({ slots: [slot('G-A03', 'Available'), slot('G-A12', 'Available')], totalCapacity: 12 });
    render(<><Toaster /><LotStructureTab lotId="L" canManage onChanged={onChanged} /></>);

    await waitForSlots();
    fireEvent.click(screen.getByRole('button', { name: /Tạo ô hàng loạt/ }));
    fireEvent.change(screen.getByLabelText('Số lượng ô', { exact: false }), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Loại ô'), { target: { value: 'EV' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ô' }));

    await waitFor(() => expect(service.bulkCreateSlots).toHaveBeenCalledWith('L', 'zA', { count: 10, startNumber: null, slotType: 'EV' }));
    expect(await screen.findByText(/Đã tạo 2 ô \(G-A03 → G-A12\). Tổng chỗ của bãi: 12./)).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it('shows the 409 message when deleting an occupied slot', async () => {
    service.deleteSlot.mockRejectedValue(new ApiError('Không thể xóa ô đang có xe đỗ hoặc đã được đặt trước.', 409));
    render(<><Toaster /><LotStructureTab lotId="L" canManage onChanged={vi.fn()} /></>);

    await waitForSlots();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ô G-A02' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ô' }));

    expect(await screen.findByText('Không thể xóa ô đang có xe đỗ hoặc đã được đặt trước.')).toBeInTheDocument();
    // The slots are reloaded so a status changed elsewhere is shown
    await waitFor(() => expect(service.getZoneSlots).toHaveBeenCalledTimes(2));
  });

  it('manager sees the structure without any write button', async () => {
    render(<><Toaster /><LotStructureTab lotId="L" canManage={false} onChanged={vi.fn()} /></>);

    await waitForSlots();
    expect(screen.queryByRole('button', { name: /Thêm tầng|Thêm khu|Tạo ô hàng loạt/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sửa |^Xóa / })).not.toBeInTheDocument();
  });

  it('creates, edits, selects, and deletes floors, zones, and slots (including near-elevator badge)', async () => {
    const floor2: LotFloor = {
      id: 'f1', parkingLotId: 'L', floorNumber: 1, name: 'Tầng 1', shortName: 'F1', slotPrefix: '1',
      elevation: 4, isRooftop: false, zoneCount: 1, slotCount: 1,
    };
    const zoneB: LotZone = {
      id: 'zB', parkingLotId: 'L', floorId: 'f0', zoneCode: 'B', zoneName: 'Khu B', description: 'Gần lối ra', slotCount: 0,
    };
    const elevatorSlot: LotSlot = { ...slot('G-A01', 'Available'), isNearElevator: true };

    service.getFloors.mockResolvedValue([floor, floor2]);
    service.getZones.mockResolvedValue([zone, zoneB]);
    service.getZoneSlots.mockResolvedValue([elevatorSlot]);

    service.createFloor.mockResolvedValue({ ...floor2, id: 'f2', name: 'Tầng 2', slotPrefix: '2' });
    service.updateFloor.mockResolvedValue({ ...floor, name: 'Tầng trệt mới' });
    service.deleteFloor.mockResolvedValue(undefined);

    service.createZone.mockResolvedValue({ ...zoneB, id: 'zC', zoneCode: 'C', zoneName: 'Khu C' });
    service.updateZone.mockResolvedValue({ ...zone, zoneName: 'Khu A VIP' });
    service.deleteZone.mockResolvedValue(undefined);

    service.updateSlot.mockResolvedValue({ ...elevatorSlot, slotType: 'EV' });
    service.deleteSlot.mockResolvedValue(undefined);

    const onChanged = vi.fn();
    render(<><Toaster /><LotStructureTab lotId="L" canManage onChanged={onChanged} /></>);

    await waitForSlots('slot-G-A01');
    expect(screen.getByLabelText('Gần thang máy')).toBeInTheDocument();
    expect(screen.getByText(/Gần lối ra/)).toBeInTheDocument();

    // Select Zone B (0 slots -> empty slots message)
    service.getZoneSlots.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByText('Khu B'));
    expect(await screen.findByText('Khu chưa có ô nào.')).toBeInTheDocument();

    // Select Floor 1 (0 zones on f1 -> empty zones message)
    service.getZones.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByText('Tầng 1'));
    expect(await screen.findByText('Tầng chưa có khu nào.')).toBeInTheDocument();

    // Switch back to Tầng trệt
    service.getZones.mockResolvedValue([zone, zoneB]);
    service.getZoneSlots.mockResolvedValue([elevatorSlot]);
    fireEvent.click(screen.getByText('Tầng trệt'));
    await waitForSlots('slot-G-A01');

    // Create floor
    fireEvent.click(screen.getByRole('button', { name: /Thêm tầng/ }));
    fireEvent.change(screen.getByLabelText(/Số tầng/), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Tên tầng/), { target: { value: 'Tầng 2' } });
    fireEvent.click(screen.getByRole('dialog').querySelector('button[type="submit"]')!);
    await waitFor(() => expect(service.createFloor).toHaveBeenCalled());

    // Edit floor
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Tầng trệt' }));
    fireEvent.change(screen.getByLabelText(/Tên tầng/), { target: { value: 'Tầng trệt mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(service.updateFloor).toHaveBeenCalled());

    // Delete floor
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Tầng trệt' }));
    fireEvent.click(withinDialogButton('Xóa tầng'));
    await waitFor(() => expect(service.deleteFloor).toHaveBeenCalledWith('L', 'f0'));

    // Create zone
    fireEvent.click(screen.getByRole('button', { name: /Thêm khu/ }));
    fireEvent.change(screen.getByLabelText(/Mã khu/), { target: { value: 'C' } });
    fireEvent.change(screen.getByLabelText(/Tên khu/), { target: { value: 'Khu C' } });
    fireEvent.click(screen.getByRole('dialog').querySelector('button[type="submit"]')!);
    await waitFor(() => expect(service.createZone).toHaveBeenCalled());

    // Edit zone
    fireEvent.click(screen.getByRole('button', { name: 'Sửa khu A' }));
    fireEvent.change(screen.getByLabelText(/Tên khu/), { target: { value: 'Khu A VIP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(service.updateZone).toHaveBeenCalled());

    // Delete zone
    fireEvent.click(screen.getByRole('button', { name: 'Xóa khu A' }));
    fireEvent.click(withinDialogButton('Xóa khu'));
    await waitFor(() => expect(service.deleteZone).toHaveBeenCalledWith('L', 'zA'));

    // Edit slot
    await waitForSlots('slot-G-A01');
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ô G-A01' }));
    fireEvent.change(screen.getByLabelText('Loại ô'), { target: { value: 'EV' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(service.updateSlot).toHaveBeenCalledWith('L', 's-G-A01', { slotType: 'EV', isNearElevator: true }));

    // Delete slot successfully
    await waitForSlots('slot-G-A01');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ô G-A01' }));
    fireEvent.click(withinDialogButton('Xóa ô'));
    await waitFor(() => expect(service.deleteSlot).toHaveBeenCalledWith('L', 's-G-A01'));
  });

  it('displays empty state when lot has no floors and renders floor/zone/slot fetch errors', async () => {
    service.getFloors.mockRejectedValueOnce(new Error('Lỗi tải tầng'));
    const { unmount } = render(<LotStructureTab lotId="L-err" canManage onChanged={vi.fn()} />);
    expect(await screen.findByText('Lỗi tải tầng')).toBeInTheDocument();
    expect(screen.getByText('Bãi chưa có tầng nào.')).toBeInTheDocument();
    expect(screen.getByText('Chọn hoặc thêm một tầng.')).toBeInTheDocument();
    expect(screen.getByText('Chọn hoặc thêm một khu.')).toBeInTheDocument();
    unmount();

    service.getFloors.mockResolvedValueOnce([floor]);
    service.getZones.mockRejectedValueOnce(new Error('Lỗi tải khu'));
    const second = render(<LotStructureTab lotId="L-zerr" canManage onChanged={vi.fn()} />);
    expect(await screen.findByText('Lỗi tải khu')).toBeInTheDocument();
    second.unmount();

    service.getFloors.mockResolvedValueOnce([floor]);
    service.getZones.mockResolvedValueOnce([zone]);
    service.getZoneSlots.mockRejectedValueOnce(new Error('Lỗi tải ô'));
    render(<LotStructureTab lotId="L-serr" canManage onChanged={vi.fn()} />);
    expect(await screen.findByText('Lỗi tải ô')).toBeInTheDocument();
  });

  it('shows red penalty warning banner only when penaltySlotCount is 0 and includes "Khu phạt" legend', async () => {
    const { rerender } = render(<LotStructureTab lotId="L" canManage penaltySlotCount={0} onChanged={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bãi chưa có khu vực phạt. Hãy đánh dấu một khu hoặc một dãy ô là khu vực phạt – bãi không mở cửa được khi chưa có.'
    );
    expect(screen.getByText('Khu phạt')).toBeInTheDocument();

    rerender(<LotStructureTab lotId="L" canManage penaltySlotCount={3} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('penalty-area-warning-banner')).not.toBeInTheDocument();

    rerender(<LotStructureTab lotId="L" canManage penaltySlotCount={undefined} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('penalty-area-warning-banner')).not.toBeInTheDocument();
  });
});

function withinDialogButton(name: string) {
  const dialog = screen.getByRole('dialog');
  return Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === name)!;
}
