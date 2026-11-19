import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AddVehicleModal from '../AddVehicleModal';
import EditNicknameModal from '../EditNicknameModal';
import { vehicleService } from '@/services/api/vehicle.service';

vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    addVehicleCertificate: vi.fn(),
  },
}));

// The system supports cars only (OR-LOT-10): the vehicle forms no longer offer a motorbike option
describe('Vehicle modals (cars only)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      if (typeof this.onload === 'function') {
        this.onload({ target: { result: 'data:image/jpeg;base64,mock' } } as any);
      }
    });
  });

  it('AddVehicleModal has no vehicle category / motorbike choice and offers only 3 engine types', () => {
    render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);

    expect(screen.queryByText(/Phân loại phương tiện/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Xe máy/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dòng xe/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Diesel/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Không xác định/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Động cơ xăng/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chạy điện hoàn toàn/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Để phân biệt các xe của bạn/i)).not.toBeInTheDocument();

    expect(screen.getByText('Biển số xe')).toBeInTheDocument();
    expect(screen.queryByText(/Nhập 3 phần biển số/i)).not.toBeInTheDocument();
    expect(screen.queryByText('(Ô tô)')).not.toBeInTheDocument();
    expect(screen.getByText('Ảnh cà vẹt')).toBeInTheDocument();
    expect(screen.getByText('Tự điền nhanh với tính năng nhận diện cà vẹt xe')).toBeInTheDocument();
    expect(screen.getByText('Ảnh xe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Xăng$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Điện$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cả 2 \(Hybrid\)$/i })).toBeInTheDocument();
  });

  it('allows adding a car with plate, engine type, brand, color, optional name and optional photo', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '51H-888.88' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cả 2 \(Hybrid\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'VinFast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trắng' }));
    fireEvent.change(screen.getByPlaceholderText(/Xe gia đình/i), {
      target: { value: 'Xe đi làm' },
    });

    const carPhoto = new File(['car photo'], 'my-car.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByTestId('vehicle-image-input'), {
      target: { files: [carPhoto] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Thêm xe/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          licensePlate: '51H-888.88',
          vehicleType: 'Car',
          engineType: 'hybrid',
          vehicleBrand: 'VinFast',
          vehicleColor: 'Trắng',
          customName: 'Xe đi làm',
          vehicleImage: carPhoto,
        })
      );
    });
  });

  it('EditNicknameModal matches AddVehicleModal format without motorbike, diesel, model, or vehicle code fields', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const vehicle = {
      id: 'v1',
      licensePlate: '51H-123.45',
      vehicleType: 'Car',
      type: 'gas/oil',
      brand: 'Toyota',
      color: 'Bạc',
      nickname: 'Xe nhà',
      autoPayment: true,
    } as never;
    render(<EditNicknameModal isOpen onClose={vi.fn()} onSave={onSave} vehicle={vehicle} />);

    expect(screen.getByText('Chỉnh sửa thông tin xe')).toBeInTheDocument();
    expect(screen.getByText('Biển số xe')).toBeInTheDocument();
    expect(screen.getByDisplayValue('51')).toBeInTheDocument();
    expect(screen.queryByText(/Phân loại phương tiện/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Xe máy/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mã xe/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dòng xe/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Diesel/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Không xác định/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Cả 2 \(Hybrid\)$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'VinFast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trắng' }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        'v1',
        expect.objectContaining({
          licensePlate: '51H-123.45',
          vehicleType: 'Car',
          engineType: 'hybrid',
          vehicleBrand: 'VinFast',
          vehicleColor: 'Trắng',
          customName: 'Xe nhà',
        })
      );
    });
  });

  it('scans registration certificate via OCR and fills vehicle fields cleanly', async () => {
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 200,
      success: true,
      data: {
        licensePlate: '51H-999.88',
        vehicleBrand: 'Toyota',
        vehicleModel: 'Camry',
        vehicleColor: 'Trắng',
        needsReview: [],
      },
    });

    const { container } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const file = new File(['mock content'], 'cavet.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(vehicleService.addVehicleCertificate).toHaveBeenCalledWith(file);
    });

    await waitFor(() => {
      expect(screen.getByText('Đã tự động điền thông tin từ ảnh thành công.')).toBeInTheDocument();
    });

    const brandInput = screen.getByPlaceholderText(/VinFast, Toyota, Mazda/i) as HTMLInputElement;
    const colorInput = screen.getByPlaceholderText(/Trắng, Đen, Xám/i) as HTMLInputElement;

    expect(brandInput.value).toBe('Toyota');
    expect(colorInput.value).toBe('Trắng');
  });

  it('displays warning tags for fields marked needsReview and clears them when user edits', async () => {
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 200,
      success: true,
      data: {
        licensePlate: '51K-123.45',
        vehicleBrand: 'Honda',
        vehicleModel: 'City',
        vehicleColor: 'Đỏ',
        needsReview: ['licensePlate', 'vehicleBrand'],
      },
    });

    const { container } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const file = new File(['mock content'], 'cavet.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Bạn vui lòng kiểm tra lại các mục đánh dấu/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Bạn kiểm tra lại biển số vừa tự điền/i)).toBeInTheDocument();
    expect(screen.getByText('Cần kiểm tra')).toBeInTheDocument();

    const brandInput = screen.getByPlaceholderText(/VinFast, Toyota, Mazda/i) as HTMLInputElement;
    fireEvent.change(brandInput, { target: { value: 'Honda Updated' } });

    expect(screen.queryByText('Cần kiểm tra')).not.toBeInTheDocument();
  });

  it('displays clear error message when OCR service reports unreadable or unavailable image', async () => {
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 400,
      success: false,
      error: 'Không đọc được thông tin từ ảnh cà-vẹt, vui lòng nhập tay.',
    });

    const { container } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const file = new File(['mock content'], 'blurry.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Không đọc được thông tin từ ảnh cà-vẹt, vui lòng nhập tay.')).toBeInTheDocument();
    });
  });
});
