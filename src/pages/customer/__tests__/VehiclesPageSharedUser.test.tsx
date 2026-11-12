import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import VehiclesPage from '@/pages/customer/VehiclesPage';
import { useUserStore } from '@/stores/useUserStore';
import { vehicleService } from '@/services/api/vehicle.service';
import { Vehicle } from '@/domain/entities/vehicle.entity';

vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    getMyVehicles: vi.fn(),
    getVehicleImageBlobUrl: vi.fn(),
    getVehicleShares: vi.fn(),
    uploadVehicleImage: vi.fn(),
    deleteVehicleImage: vi.fn(),
    editVehicle: vi.fn(),
  },
}));

vi.mock('@/services/api/booking.service', () => ({
  bookingService: {
    getMyBookings: vi.fn().mockResolvedValue({ items: [] }),
    getMyReservations: vi.fn().mockResolvedValue({ success: true, data: [] }),
  },
}));

const mockOwnedVehicle: Vehicle = {
  id: 'veh-owner-1',
  vehicleCode: 'veh-owned',
  licensePlate: '51H-111.11',
  normalizedPlate: '51H11111',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  vehicleType: 'Car',
  brand: 'VinFast',
  model: 'VF 8',
  isPrimary: true,
  isShared: false,
  accessRole: 'Owner',
  registrationDate: '10/11/2026',
  rfidTag: 'SP-1',
  odoKm: 1000,
  totalParks: 5,
  totalSpent: 100000,
  insuranceTier: 'Gold',
  ePassSynced: true,
  autoPayment: true,
  status: 'available',
  ownershipStatus: 'verified',
  hasImage: true,
  sharedUsers: [],
  parkingHistory: [],
};

const mockSharedVehicle: Vehicle = {
  id: 'veh-shared-2',
  vehicleCode: 'veh-shared',
  licensePlate: '51H-222.22',
  normalizedPlate: '51H22222',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  vehicleType: 'Car',
  brand: 'Toyota',
  model: 'Camry',
  isPrimary: false,
  isShared: true,
  accessRole: 'Shared',
  sharedBy: 'Anh Trai',
  registrationDate: '11/11/2026',
  rfidTag: 'SP-2',
  odoKm: 2000,
  totalParks: 2,
  totalSpent: 40000,
  insuranceTier: 'Standard',
  ePassSynced: false,
  autoPayment: false,
  status: 'available',
  ownershipStatus: 'verified',
  hasImage: true,
  sharedUsers: [],
  parkingHistory: [],
};

describe('VehiclesPage - Shared User Image Controls Restriction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useUserStore.getState().login({
      userId: 'usr-1',
      name: 'Nguyen Van Test',
      email: 'test@spacein.vn',
      role: 'user',
    });

    vi.mocked(vehicleService.getVehicleImageBlobUrl).mockResolvedValue('blob:http://localhost/test-image');
    vi.mocked(vehicleService.getVehicleShares).mockResolvedValue({ success: true, shares: [] });
  });

  it('renders photo change and delete buttons for owned vehicle with image', async () => {
    vi.mocked(vehicleService.getMyVehicles).mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [mockOwnedVehicle],
    });

    render(
      <BrowserRouter>
        <VehiclesPage />
      </BrowserRouter>
    );

    expect((await screen.findAllByText('51H-111.11')).length).toBeGreaterThan(0);
    expect(await screen.findByTitle('Thay đổi ảnh xe')).toBeInTheDocument();
    expect(screen.getByTitle('Xóa ảnh')).toBeInTheDocument();

    // Auto-Pay should be active and enabled for owner
    expect(screen.getByText('Đang bật (Auto-Pay)')).toBeInTheDocument();
    const ownerAutoPayBtn = screen.getByTitle('Nhấp để bật/tắt tự động thanh toán qua ví');
    expect(ownerAutoPayBtn).not.toBeDisabled();
  });

  it('hides photo change and delete buttons and disables auto-pay for shared vehicle', async () => {
    vi.mocked(vehicleService.getMyVehicles).mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [mockSharedVehicle],
    });

    render(
      <BrowserRouter>
        <VehiclesPage />
      </BrowserRouter>
    );

    // Switch to "Được chia sẻ" tab
    const sharedTab = await screen.findByRole('button', { name: /Được chia sẻ/ });
    fireEvent.click(sharedTab);

    expect((await screen.findAllByText('51H-222.22')).length).toBeGreaterThan(0);
    expect(screen.getByText('Được chia sẻ bởi Anh Trai')).toBeInTheDocument();

    // Verify "Đổi ảnh" and "Xóa ảnh" buttons are completely absent
    expect(screen.queryByTitle('Thay đổi ảnh xe')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Xóa ảnh')).not.toBeInTheDocument();
    expect(screen.queryByText('Đổi ảnh')).not.toBeInTheDocument();
    expect(screen.queryByText('+ Thêm ảnh xe')).not.toBeInTheDocument();

    // Verify Auto-Pay is turned OFF and action is prevented
    expect(screen.getByText('Tắt (Không áp dụng)')).toBeInTheDocument();
    expect(screen.getByText('Không áp dụng cho người dùng được chia sẻ')).toBeInTheDocument();
    const sharedAutoPayBtn = screen.getByTitle('Chỉ chủ sở hữu xe mới có quyền cấu hình Tự động thanh toán');
    expect(sharedAutoPayBtn).toBeDisabled();

    // Clicking disabled button must NOT trigger API call
    fireEvent.click(sharedAutoPayBtn);
    expect(vehicleService.editVehicle).not.toHaveBeenCalled();
  });
});
