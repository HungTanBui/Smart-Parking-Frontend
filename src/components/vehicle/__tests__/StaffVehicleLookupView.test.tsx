import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { toast } from 'sonner';
import type { StaffLotVehicle } from '@/domain/entities';

let seedVehicles: StaffLotVehicle[] | null = null;

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const patchedUseState: typeof actual.useState = ((init?: unknown) => {
    if (Array.isArray(init) && init.length === 0 && seedVehicles !== null) {
      const seeded = seedVehicles;
      seedVehicles = null;
      return actual.useState(seeded as never);
    }
    return actual.useState(init as never);
  }) as typeof actual.useState;

  return {
    ...actual,
    default: { ...actual, useState: patchedUseState },
    useState: patchedUseState,
  };
});

import StaffVehicleLookupView from '../StaffVehicleLookupView';

describe('StaffVehicleLookupView', () => {
  beforeEach(() => {
    seedVehicles = null;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders empty state when no vehicles are parked in the lot', () => {
    render(<StaffVehicleLookupView />);
    expect(screen.getByText('Chưa có dữ liệu phương tiện nào trong bãi.')).toBeInTheDocument();
  });

  it('filters vehicles by plate and lot, reports overstays, and triggers manual barrier opening', () => {
    seedVehicles = [
      {
        id: 'sv-1',
        licensePlate: '51H-123.45',
        vehicleType: 'Ô tô',
        lotName: 'Bãi Trung Tâm A',
        spotCode: 'A-01',
        checkinTime: '08:30',
        duration: '2h',
        currentFee: 40000,
        paymentStatus: 'paid_autopay',
        lprConfidence: 98,
        isOverstayed: false,
      },
      {
        id: 'sv-2',
        licensePlate: '30A-999.99',
        vehicleType: 'Ô tô',
        lotName: 'Bãi Ngoài Trời B',
        spotCode: 'B-09',
        checkinTime: 'Hôm qua 07:00',
        duration: '26h',
        currentFee: 350000,
        paymentStatus: 'unpaid',
        lprConfidence: 94,
        isOverstayed: true,
      },
    ];

    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    render(<StaffVehicleLookupView />);

    expect(screen.getByText('51H-123.45')).toBeInTheDocument();
    expect(screen.getByText('30A-999.99')).toBeInTheDocument();
    expect(screen.getByText('Đang đỗ')).toBeInTheDocument();
    expect(screen.getByText('Quá 24h')).toBeInTheDocument();

    // Overstay report button
    fireEvent.click(screen.getByRole('button', { name: 'Lập biên bản' }));
    expect(toast.warning).toHaveBeenCalledWith(
      'Đã lập biên bản xe đỗ quá hạn đối với biển số 30A-999.99.'
    );
    expect(toast.success).toHaveBeenCalledWith(
      'Đã lập biên bản xe đỗ quá hạn đối với biển số 30A-999.99.'
    );

    // Manual barrier open (cancel then confirm)
    fireEvent.click(screen.getAllByRole('button', { name: /Mở barie/i })[0]);
    expect(confirmSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByRole('button', { name: /Mở barie/i })[0]);
    expect(toast.success).toHaveBeenCalledWith('Đã gửi lệnh mở barie cho xe 51H-123.45!');

    // Filter by search query
    const searchInput = screen.getByPlaceholderText('Nhập biển số xe cần tra cứu...');
    fireEvent.change(searchInput, { target: { value: '30a' } });
    expect(screen.queryByText('51H-123.45')).not.toBeInTheDocument();
    expect(screen.getByText('30A-999.99')).toBeInTheDocument();

    // Reset search and filter by lot select
    fireEvent.change(searchInput, { target: { value: '' } });
    const lotSelect = screen.getByRole('combobox') as HTMLSelectElement;
    const optionA = document.createElement('option');
    optionA.value = 'Bãi Trung Tâm A';
    lotSelect.appendChild(optionA);
    fireEvent.change(lotSelect, { target: { value: 'Bãi Trung Tâm A' } });

    expect(screen.getByText('51H-123.45')).toBeInTheDocument();
    expect(screen.queryByText('30A-999.99')).not.toBeInTheDocument();
  });
});
