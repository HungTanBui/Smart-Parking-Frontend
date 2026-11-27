import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DeleteVehicleModal from '../DeleteVehicleModal';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

const baseVehicle: Vehicle = {
  id: 'veh-del-1',
  licensePlate: '51H-123.45',
  normalizedPlate: '51H12345',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  brand: 'VinFast',
  model: 'VF 8',
  isPrimary: false,
  isShared: false,
  registrationDate: '01/11/2026',
  rfidTag: 'SP-01',
  odoKm: 1000,
  totalParks: 2,
  totalSpent: 50000,
  insuranceTier: 'Standard',
  ePassSynced: true,
  autoPayment: true,
  status: 'available',
  sharedUsers: [],
  parkingHistory: [],
  ownershipStatus: 'verified',
};

describe('DeleteVehicleModal', () => {
  it('returns null when closed or vehicle is null', () => {
    const { container, rerender } = render(
      <DeleteVehicleModal isOpen={false} onClose={vi.fn()} vehicle={baseVehicle} onConfirmDelete={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<DeleteVehicleModal isOpen onClose={vi.fn()} vehicle={null} onConfirmDelete={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('blocks deletion for parked, reserved, and shared vehicles (OR-USER-08)', () => {
    const onClose = vi.fn();
    const onNavigateToPayment = vi.fn();
    const parkedVehicle: Vehicle = {
      ...baseVehicle,
      status: 'parked',
      activeParking: {
        lotId: 'lot-1',
        lotName: 'Bãi Trung Tâm',
        slotCode: 'A-05',
        zone: 'A',
        floor: '1',
        entryTime: '08:00',
        durationFormatted: '1h',
        durationMinutes: 60,
        currentFee: 25000,
        gateLpr: 'G1',
        securityNote: '',
      },
    };

    const { rerender } = render(
      <DeleteVehicleModal
        isOpen
        onClose={onClose}
        vehicle={parkedVehicle}
        onConfirmDelete={vi.fn()}
        onNavigateToPayment={onNavigateToPayment}
      />
    );

    expect(screen.getByText('Không thể gỡ phương tiện')).toBeInTheDocument();
    expect(screen.getByText('Bãi Trung Tâm')).toBeInTheDocument();
    expect(screen.getByText('A-05')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đi tới thanh toán/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigateToPayment).toHaveBeenCalledWith(parkedVehicle);

    // Reserved + Shared without onNavigateToPayment
    const reservedShared: Vehicle = {
      ...baseVehicle,
      status: 'reserved',
      isShared: true,
      sharedBy: 'Nguyễn Chủ Xe',
      activeReservation: {
        reservationId: 'res-1',
        lotId: 'lot-2',
        lotName: 'Bãi Sân Bay',
        slotCode: 'B-02',
        scheduledTime: '14:00',
        holdExpiresAt: '14:15',
      },
    };
    rerender(
      <DeleteVehicleModal
        isOpen
        onClose={onClose}
        vehicle={reservedShared}
        onConfirmDelete={vi.fn()}
      />
    );

    expect(screen.getByText('Bãi Sân Bay')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Chủ Xe')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đi tới thanh toán/i })).not.toBeInTheDocument();
  });

  it('confirms deletion for available owned vehicle and handles error/reset states', async () => {
    let resolveDelete!: () => void;
    const onConfirmDelete = vi
      .fn()
      .mockRejectedValueOnce(new Error('Không thể kết nối máy chủ'))
      .mockRejectedValueOnce({})
      .mockImplementationOnce(
        () =>
          new Promise<void>((res) => {
            resolveDelete = res;
          })
      );
    const onClose = vi.fn();

    const { rerender } = render(
      <DeleteVehicleModal
        isOpen
        onClose={onClose}
        vehicle={baseVehicle}
        onConfirmDelete={onConfirmDelete}
      />
    );

    expect(screen.getByText('Xác nhận gỡ phương tiện')).toBeInTheDocument();

    // Error with message
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận xóa xe/i }));
    expect(await screen.findByText('Không thể kết nối máy chủ')).toBeInTheDocument();

    // Error fallback message
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận xóa xe/i }));
    expect(await screen.findByText('Lỗi khi gỡ phương tiện khỏi tài khoản.')).toBeInTheDocument();

    // Re-opening resets error
    rerender(
      <DeleteVehicleModal
        isOpen={false}
        onClose={onClose}
        vehicle={baseVehicle}
        onConfirmDelete={onConfirmDelete}
      />
    );
    rerender(
      <DeleteVehicleModal
        isOpen
        onClose={onClose}
        vehicle={baseVehicle}
        onConfirmDelete={onConfirmDelete}
      />
    );
    expect(screen.queryByText('Lỗi khi gỡ phương tiện khỏi tài khoản.')).not.toBeInTheDocument();

    // Pending & success
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận xóa xe/i }));
    expect(screen.getByText('Đang gỡ...')).toBeInTheDocument();
    resolveDelete();

    await waitFor(() => {
      expect(onConfirmDelete).toHaveBeenCalledWith('veh-del-1');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
