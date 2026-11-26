import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EditNicknameModal } from '../EditNicknameModal';
import { vehicleService } from '@/services/api/vehicle.service';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    getVehicleImageBlobUrl: vi.fn(),
    uploadVehicleImage: vi.fn(),
    deleteVehicleImage: vi.fn(),
  },
}));

const sampleVehicle: Vehicle = {
  id: 'veh-1',
  licensePlate: '51H-123.45',
  normalizedPlate: '51H12345',
  provinceCode: '51',
  provinceName: 'TP. Hồ Chí Minh',
  brand: 'VinFast',
  model: 'VF 8',
  nickname: 'Xe nhà',
  color: 'Đen',
  type: 'ev',
  isPrimary: true,
  isShared: false,
  registrationDate: '01/10/2026',
  rfidTag: 'SP-1',
  hasImage: true,
  odoKm: 0,
  totalParks: 0,
  totalSpent: 0,
  insuranceTier: 'Chuẩn',
  ePassSynced: true,
  autoPayment: true,
  status: 'available',
  sharedUsers: [],
  parkingHistory: [],
  ownershipStatus: 'verified',
};

describe('EditNicknameModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(vehicleService.getVehicleImageBlobUrl).mockResolvedValue('blob:veh-1');
  });

  it('returns null when closed, vehicle is null, or vehicle is shared', () => {
    const { container, rerender } = render(
      <EditNicknameModal isOpen={false} onClose={vi.fn()} vehicle={sampleVehicle} onSave={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<EditNicknameModal isOpen onClose={vi.fn()} vehicle={null} onSave={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();

    rerender(
      <EditNicknameModal
        isOpen
        onClose={vi.fn()}
        vehicle={{ ...sampleVehicle, isShared: true }}
        onSave={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('loads vehicle details & image preview, validates required fields, and saves changes', async () => {
    let resolveSave!: () => void;
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        })
    );
    const onClose = vi.fn();

    const { container } = render(
      <EditNicknameModal isOpen onClose={onClose} vehicle={sampleVehicle} onSave={onSave} />
    );

    expect(await screen.findByAltText('VinFast')).toHaveAttribute('src', 'blob:veh-1');

    // Validation: invalid plate
    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '00H-123.45' },
    });
    fireEvent.submit(container.querySelector('form')!);
    // The same message shows twice: the live plate validator and the submit error banner.
    const provinceErrors = screen.getAllByText(/Mã tỉnh 00/);
    expect(provinceErrors).toHaveLength(2);
    provinceErrors.forEach((el) =>
      expect(el).toHaveTextContent('Mã tỉnh 00 không tồn tại trong danh mục Bộ Công An')
    );

    // Fix plate, clear brand
    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '51H-666.77' },
    });
    fireEvent.change(screen.getByLabelText(/Hãng xe/), { target: { value: '   ' } });
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText('Vui lòng nhập hoặc chọn hãng xe.')).toBeInTheDocument();

    // Set brand, clear color
    fireEvent.click(screen.getByRole('button', { name: 'Toyota' }));
    fireEvent.change(screen.getByLabelText(/Màu sắc xe/), { target: { value: '' } });
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText('Vui lòng nhập hoặc chọn màu sắc xe.')).toBeInTheDocument();

    // Valid submit
    fireEvent.click(screen.getByRole('button', { name: 'Trắng' }));
    fireEvent.change(screen.getByLabelText(/Tên xe/), { target: { value: 'Xe mới' } });
    // The engine button's accessible name is its aria-label "Cả 2 (Hybrid)".
    fireEvent.click(screen.getByRole('button', { name: /Hybrid/ }));
    fireEvent.click(screen.getByRole('switch', { name: 'Tự động trừ tiền qua ví' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(screen.getByText('Đang lưu...')).toBeInTheDocument();
    resolveSave();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith('veh-1', {
      customName: 'Xe mới',
      vehicleColor: 'Trắng',
      engineType: 'hybrid',
      autoPayment: false,
      vehicleBrand: 'Toyota',
      vehicleModel: 'VF 8',
      licensePlate: '51H-666.77',
      vehicleType: 'Car',
    });
  });

  it('handles image upload validation, success, failure, and deletion', async () => {
    const onImageUpdated = vi.fn();
    const updatedVehicle = { ...sampleVehicle, hasImage: true };
    vi.mocked(vehicleService.uploadVehicleImage).mockResolvedValueOnce({
      status: 200,
      success: true,
      vehicle: updatedVehicle,
    });
    vi.mocked(vehicleService.getVehicleImageBlobUrl).mockResolvedValueOnce('blob:uploaded');
    vi.mocked(vehicleService.deleteVehicleImage).mockResolvedValueOnce({
      status: 200,
      success: true,
      vehicle: { ...sampleVehicle, hasImage: false },
    });

    render(
      <EditNicknameModal
        isOpen
        onClose={vi.fn()}
        vehicle={{ ...sampleVehicle, hasImage: false }}
        onSave={vi.fn()}
        onImageUpdated={onImageUpdated}
      />
    );

    const fileInput = screen.getByTestId('edit-vehicle-image-input');

    const bigFile = new File(['a'], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(bigFile, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByText('Ảnh xe cần nhỏ hơn hoặc bằng 5MB.')).toBeInTheDocument();

    fireEvent.change(fileInput, {
      target: { files: [new File(['a'], 'a.gif', { type: 'image/gif' })] },
    });
    expect(screen.getByText('Vui lòng chọn ảnh xe định dạng JPG hoặc PNG.')).toBeInTheDocument();

    const validFile = new File(['a'], 'car.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => expect(onImageUpdated).toHaveBeenCalledWith(updatedVehicle));
    expect(await screen.findByText('Ảnh xe hiện tại')).toBeInTheDocument();

    // Delete image
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh xe' }));
    await waitFor(() =>
      expect(onImageUpdated).toHaveBeenCalledWith(expect.objectContaining({ hasImage: false }))
    );
    expect(screen.getByText('Thêm ảnh xe của bạn')).toBeInTheDocument();

    // Upload error from API
    vi.mocked(vehicleService.uploadVehicleImage).mockResolvedValueOnce({
      status: 500,
      success: false,
      error: 'Lỗi lưu trữ ảnh',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(await screen.findByText('Lỗi lưu trữ ảnh')).toBeInTheDocument();
  });

  it('displays error when onSave rejects', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Không lưu được'));
    render(<EditNicknameModal isOpen onClose={vi.fn()} vehicle={sampleVehicle} onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Không lưu được')).toBeInTheDocument();
  });
});
