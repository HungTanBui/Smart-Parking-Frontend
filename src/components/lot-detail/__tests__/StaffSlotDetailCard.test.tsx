import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import StaffSlotDetailCard from '../StaffSlotDetailCard';
import { checkinService, ParkingSessionSummary } from '@/services/api/checkin.service';
import { SpotInfo } from '../SelectedSpotCard';

const mockOccupiedSession: ParkingSessionSummary = {
  id: 'ses-101',
  sessionCode: 'SS-20261028-001',
  entryLicensePlate: '27F-222.27',
  assignedSlotCode: 'A01',
  entryConfidence: 98,
  entryFullImageUrl: '/images/car-entry.jpg',
  entryCroppedPlateUrl: '/images/plate-entry.jpg',
  checkInDate: '28-10-2026',
  checkInTime: '10:00:08',
  checkOutDate: '--',
  checkOutTime: '--',
  totalDuration: '00h 45m',
  totalFee: 25000,
  status: 'Active',
};

describe('StaffSlotDetailCard Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders occupied slot details with license plate, timestamps, and images', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionBySlot').mockResolvedValue(mockOccupiedSession);

    const occupiedSpot: SpotInfo = {
      id: 'A01',
      floorName: 'Tầng G',
      zone: 'Khu A',
      status: 'occupied',
    };

    render(
      <StaffSlotDetailCard
        spot={occupiedSpot}
        lotId="lot-1"
        onClose={vi.fn()}
      />
    );

    // Initial slot code and occupied badge
    expect(screen.getByText('A01')).toBeDefined();
    expect(screen.getByText(/Đang đỗ xe/i)).toBeDefined();

    // After session lookup finishes
    await waitFor(() => {
      expect(screen.getByText('27F-222.27')).toBeDefined();
      expect(screen.getByText('10:00:08')).toBeDefined();
      expect(screen.getByText('00h 45m')).toBeDefined();
      expect(screen.getByText(/25\.000 đ/i)).toBeDefined();
    });

    expect(checkinService.lookupActiveSessionBySlot).toHaveBeenCalledWith('A01', 'lot-1');
  });

  it('renders reserved slot details with reservation info', () => {
    const reservedSpot: SpotInfo = {
      id: 'B02',
      floorName: 'Tầng 1',
      zone: 'Khu B',
      status: 'reserved',
    };

    render(
      <StaffSlotDetailCard
        spot={reservedSpot}
        lotId="lot-1"
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('B02')).toBeDefined();
    expect(screen.getByText(/Đã đặt trước/i)).toBeDefined();
    expect(screen.getByText(/Ô đỗ đã được đặt trước/i)).toBeDefined();
  });

  it('renders available slot state message', () => {
    const availableSpot: SpotInfo = {
      id: 'C03',
      floorName: 'Tầng 2',
      zone: 'Khu C',
      status: 'available',
    };

    render(
      <StaffSlotDetailCard
        spot={availableSpot}
        lotId="lot-1"
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('C03')).toBeDefined();
    expect(screen.getAllByText(/Còn trống/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Chỗ đỗ đang còn trống/i)).toBeDefined();
  });

  it('calls onClose when close button is clicked', () => {
    const handleClose = vi.fn();
    const spot: SpotInfo = {
      id: 'A01',
      status: 'available',
    };

    render(
      <StaffSlotDetailCard
        spot={spot}
        lotId="lot-1"
        onClose={handleClose}
      />
    );

    const closeBtn = screen.getByTitle(/Đóng chi tiết ô đỗ/i);
    fireEvent.click(closeBtn);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
