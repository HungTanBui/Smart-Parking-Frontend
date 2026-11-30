import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StaffVehicleLookupView from '../StaffVehicleLookupView';

describe('StaffVehicleLookupView', () => {
  it('renders header banner and empty state when no vehicles are parked in the lot', () => {
    render(<StaffVehicleLookupView />);

    expect(
      screen.getByText('Chế Độ Nhân Viên Vận Hành: Tra Cứu & Kiểm Soát Xe Tại Bãi')
    ).toBeInTheDocument();
    expect(screen.getByText('Nhân viên Trực bãi')).toBeInTheDocument();
    expect(screen.getByText('Chưa có dữ liệu phương tiện nào trong bãi.')).toBeInTheDocument();
  });

  it('updates search input and lot filter while keeping the empty state', () => {
    render(<StaffVehicleLookupView />);

    const searchInput = screen.getByPlaceholderText('Nhập biển số xe cần tra cứu...') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: '51H-123' } });
    expect(searchInput.value).toBe('51H-123');

    const lotSelect = screen.getByRole('combobox') as HTMLSelectElement;
    expect(lotSelect.value).toBe('all');
    fireEvent.change(lotSelect, { target: { value: 'all' } });
    expect(lotSelect.value).toBe('all');

    expect(screen.getByText('Chưa có dữ liệu phương tiện nào trong bãi.')).toBeInTheDocument();
  });
});
