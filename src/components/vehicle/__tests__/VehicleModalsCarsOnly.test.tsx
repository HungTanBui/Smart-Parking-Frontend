import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import AddVehicleModal from '../AddVehicleModal';
import EditNicknameModal from '../EditNicknameModal';

// The system supports cars only (OR-LOT-10): the vehicle forms no longer offer a motorbike option
describe('Vehicle modals (cars only)', () => {
  it('AddVehicleModal has no vehicle category / motorbike choice', () => {
    render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);

    expect(screen.queryByText(/Phân loại phương tiện/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Xe máy/)).not.toBeInTheDocument();
    expect(screen.getByText(/biển số ô tô/)).toBeInTheDocument();
  });

  it('EditNicknameModal has no vehicle category / motorbike choice', () => {
    const vehicle = { id: 'v1', licensePlate: '51H-123.45', vehicleType: 'Car', nickname: 'Xe nhà' } as never;
    render(<EditNicknameModal isOpen onClose={vi.fn()} onSave={vi.fn()} vehicle={vehicle} />);

    expect(screen.getByText('Biển số đăng ký xe')).toBeInTheDocument();
    expect(screen.queryByText(/Phân loại phương tiện/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Xe máy/)).not.toBeInTheDocument();
  });
});
