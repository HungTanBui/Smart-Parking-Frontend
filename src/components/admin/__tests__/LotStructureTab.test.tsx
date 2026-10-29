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
});
