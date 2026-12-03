import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BookingVehiclePicker, isEvVehicle } from '../BookingVehiclePicker';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

const makeVehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: 'veh-1',
  licensePlate: '51H-123.45',
  normalizedPlate: '51H12345',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  brand: 'Toyota',
  model: 'Vios',
  color: 'Trắng',
  type: 'gas/oil',
  isPrimary: true,
  isShared: false,
  registrationDate: '01/01/2026',
  rfidTag: 'RFID-1',
  odoKm: 1000,
  totalParks: 2,
  totalSpent: 100000,
  insuranceTier: 'Standard',
  ePassSynced: false,
  autoPayment: false,
  status: 'available',
  sharedUsers: [],
  parkingHistory: [],
  ownershipStatus: 'verified',
  ...overrides,
});

describe('BookingVehiclePicker', () => {
  it('renders loading state and invokes onAddVehicle from header button', () => {
    const onAddVehicle = vi.fn();
    render(
      <BookingVehiclePicker
        vehicles={[]}
        selectedVehicleId=""
        isLoadingVehicles={true}
        onSelect={vi.fn()}
        onAddVehicle={onAddVehicle}
      >
        <div data-testid="picker-child">Child slot</div>
      </BookingVehiclePicker>
    );

    expect(screen.getByText('Đang tải danh sách phương tiện...')).toBeInTheDocument();
    expect(screen.getByTestId('picker-child')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thêm xe mới/i }));
    expect(onAddVehicle).toHaveBeenCalledTimes(1);
  });

  it('renders empty state when user has no registered vehicles and triggers onAddVehicle', () => {
    const onAddVehicle = vi.fn();
    render(
      <BookingVehiclePicker
        vehicles={[]}
        selectedVehicleId=""
        isLoadingVehicles={false}
        onSelect={vi.fn()}
        onAddVehicle={onAddVehicle}
      />
    );

    expect(screen.getByText('Chưa có xe nào được đăng ký trong tài khoản')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký xe ngay/i }));
    expect(onAddVehicle).toHaveBeenCalledTimes(1);
  });

  it('renders standard gas vehicles without EV tabs, supports click/keyboard selection, and respects selectionDisabled', () => {
    const onSelect = vi.fn();
    const gasCar = makeVehicle({ id: 'gas-1', licensePlate: '51A-111.11', color: '' });

    const { rerender } = render(
      <BookingVehiclePicker
        vehicles={[gasCar]}
        selectedVehicleId=""
        isLoadingVehicles={false}
        onSelect={onSelect}
        onAddVehicle={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /Tất cả/i })).not.toBeInTheDocument();
    expect(screen.getByText('Toyota Vios')).toBeInTheDocument();
    expect(screen.queryByText(/Tiêu chuẩn/i)).not.toBeInTheDocument();

    const card = screen.getByRole('button', { name: /51A-111\.11/i });
    fireEvent.click(card);
    expect(onSelect).toHaveBeenCalledWith('gas-1');

    fireEvent.keyDown(card, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(card, { key: ' ' });
    expect(onSelect).toHaveBeenCalledTimes(3);

    // Other keys do nothing
    fireEvent.keyDown(card, { key: 'Tab' });
    expect(onSelect).toHaveBeenCalledTimes(3);

    // Rerender with selectionDisabled=true and selectedVehicleId='gas-1'
    rerender(
      <BookingVehiclePicker
        vehicles={[gasCar]}
        selectedVehicleId="gas-1"
        isLoadingVehicles={false}
        selectionDisabled={true}
        onSelect={onSelect}
        onAddVehicle={vi.fn()}
      />
    );

    const disabledCard = screen.getByRole('button', { name: /51A-111\.11/i });
    expect(disabledCard).toHaveAttribute('aria-pressed', 'true');
    expect(disabledCard).toHaveAttribute('aria-disabled', 'true');
    expect(disabledCard).toHaveAttribute('tabindex', '-1');

    fireEvent.click(disabledCard);
    fireEvent.keyDown(disabledCard, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('renders EV/Hybrid/VF/Gas categories and switches across all, regular, and ev filter tabs', () => {
    const evCar = makeVehicle({ id: 'ev-1', licensePlate: '51E-000.01', brand: 'Tesla', model: 'Model 3', type: 'ev' });
    const vfCar = makeVehicle({ id: 'vf-1', licensePlate: '51F-000.02', brand: 'VinFast', model: 'VF 8', type: 'gas/oil' });
    const hybridCar = makeVehicle({ id: 'hyb-1', licensePlate: '51H-000.03', brand: 'Toyota', model: 'Corolla Cross', type: 'hybrid' });
    const gasCar = makeVehicle({ id: 'gas-2', licensePlate: '51G-000.04', brand: 'Honda', model: 'Civic', type: 'gas/oil' });

    expect(isEvVehicle(evCar)).toBe(true);
    expect(isEvVehicle(vfCar)).toBe(true);
    expect(isEvVehicle(hybridCar)).toBe(true);
    expect(isEvVehicle(gasCar)).toBe(false);

    const { rerender } = render(
      <BookingVehiclePicker
        vehicles={[evCar, vfCar, hybridCar, gasCar]}
        selectedVehicleId="ev-1"
        isLoadingVehicles={false}
        onSelect={vi.fn()}
        onAddVehicle={vi.fn()}
      />
    );

    // Separate Xe điện, Hybrid, and Xe xăng headings appear under 'all' without EV/Tiêu chuẩn text or blue heading color
    const evHeading = screen.getByText('Xe điện', { selector: '.uppercase > span' });
    expect(evHeading.parentElement).toHaveClass('text-[var(--text-muted)]');
    expect(screen.getByText('Hybrid', { selector: '.uppercase > span' })).toBeInTheDocument();
    expect(screen.getByText('Xe xăng', { selector: '.uppercase > span' })).toBeInTheDocument();
    expect(screen.getAllByText('Xe điện')).toHaveLength(3); // 1 group heading + 2 cards
    expect(screen.queryByText(/Tiêu chuẩn/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bEV\b/)).not.toBeInTheDocument();

    // Filter to 'Xe xăng' (shows only pure gas vehicles)
    fireEvent.click(screen.getByRole('button', { name: /Xe xăng \(1\)/i }));
    expect(screen.getByText('51G-000.04')).toBeInTheDocument();
    expect(screen.queryByText('51H-000.03')).not.toBeInTheDocument();
    expect(screen.queryByText('51E-000.01')).not.toBeInTheDocument();

    // Filter to 'Xe điện' (includes EV + VF, excludes Hybrid and Gas)
    fireEvent.click(screen.getByRole('button', { name: /Xe điện \(2\)/i }));
    expect(screen.getByText('51E-000.01')).toBeInTheDocument();
    expect(screen.getByText('51F-000.02')).toBeInTheDocument();
    expect(screen.queryByText('51H-000.03')).not.toBeInTheDocument();
    expect(screen.queryByText('51G-000.04')).not.toBeInTheDocument();

    // Filter to 'Hybrid' (includes only Hybrid)
    fireEvent.click(screen.getByRole('button', { name: /Hybrid \(1\)/i }));
    expect(screen.getByText('51H-000.03')).toBeInTheDocument();
    expect(screen.queryByText('51E-000.01')).not.toBeInTheDocument();
    expect(screen.queryByText('51G-000.04')).not.toBeInTheDocument();

    // Switch back to 'all' with EV-only list (no Hybrid or Xe xăng sections)
    fireEvent.click(screen.getByRole('button', { name: /Tất cả \(4\)/i }));
    rerender(
      <BookingVehiclePicker
        vehicles={[evCar]}
        selectedVehicleId="ev-1"
        isLoadingVehicles={false}
        onSelect={vi.fn()}
        onAddVehicle={vi.fn()}
      />
    );
    expect(screen.getByText('Xe điện', { selector: '.uppercase > span' })).toBeInTheDocument();
    expect(screen.queryByText('Hybrid', { selector: '.uppercase > span' })).not.toBeInTheDocument();
    expect(screen.queryByText('Xe xăng', { selector: '.uppercase > span' })).not.toBeInTheDocument();
  });
});
