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
      expect(screen.getByText('Đã trích xuất thông tin từ Cà-vẹt thành công.')).toBeInTheDocument();
    });

    const brandInput = screen.getByPlaceholderText(/VinFast, Mazda, Toyota/i) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(/VF 8, CX-5, Camry/i) as HTMLInputElement;
    const colorInput = screen.getByPlaceholderText(/Đen, Trắng, Đỏ Pha Lê/i) as HTMLInputElement;

    expect(brandInput.value).toBe('Toyota');
    expect(modelInput.value).toBe('Camry');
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
      expect(screen.getByText(/Vui lòng đối chiếu và xác nhận lại các trường được đánh dấu cần kiểm tra/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Biển số nhận diện tự động cần được bạn đối chiếu và xác nhận lại/i)).toBeInTheDocument();
    expect(screen.getByText('Cần kiểm tra')).toBeInTheDocument();

    const brandInput = screen.getByPlaceholderText(/VinFast, Mazda, Toyota/i) as HTMLInputElement;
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
