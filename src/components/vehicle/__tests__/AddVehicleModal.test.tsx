import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AddVehicleModal } from '../AddVehicleModal';
import { vehicleService } from '@/services/api/vehicle.service';

vi.mock('@/services/api/vehicle.service', () => ({
  vehicleService: {
    addVehicleCertificate: vi.fn(),
  },
}));

describe('AddVehicleModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <AddVehicleModal isOpen={false} onClose={vi.fn()} onSubmit={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('validates max limit, license plate, brand, and color before submitting', () => {
    const onSubmit = vi.fn();
    const { rerender, container } = render(
      <AddVehicleModal isOpen onClose={vi.fn()} onSubmit={onSubmit} isMaxLimit />
    );

    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText('Bạn đã thêm tối đa 10 xe cho tài khoản này.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={onSubmit} isMaxLimit={false} />);
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText(/Độ dài biển số không hợp lệ/)).toBeInTheDocument();

    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '51H-123.45' },
    });
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText('Vui lòng nhập hoặc chọn hãng xe.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'VinFast' }));
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText('Vui lòng nhập hoặc chọn màu sắc xe.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('handles certificate OCR upload (auto-fill, needsReview, validation, and errors)', async () => {
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 200,
      success: true,
      data: {
        licensePlate: '51H12345',
        vehicleBrand: 'Toyota',
        vehicleColor: 'Trắng',
        needsReview: ['licensePlate', 'vehicleModel', 'vehicleBrand'],
      },
    });

    render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);
    const certInput = screen.getByTestId('vehicle-cert-input') as HTMLInputElement;

    // > 5MB
    const bigFile = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(bigFile, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(certInput, { target: { files: [bigFile] } });
    expect(screen.getByText('Ảnh tải lên cần nhỏ hơn hoặc bằng 5MB.')).toBeInTheDocument();

    // Bad MIME
    const pdfFile = new File(['x'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.change(certInput, { target: { files: [pdfFile] } });
    expect(screen.getByText('Vui lòng chọn ảnh định dạng JPG, PNG hoặc WebP.')).toBeInTheDocument();

    // Valid OCR
    const validCert = new File(['img'], 'cavet.png', { type: 'image/png' });
    fireEvent.change(certInput, { target: { files: [validCert] } });

    await waitFor(() => {
      expect(screen.getByText(/Đã tự động điền thông tin\. Bạn vui lòng kiểm tra lại/)).toBeInTheDocument();
    });
    expect(screen.getByText('Bạn kiểm tra lại biển số vừa tự điền nhé')).toBeInTheDocument();
    expect((screen.getByLabelText(/Hãng xe/) as HTMLInputElement).value).toBe('Toyota');
    expect((screen.getByLabelText(/Màu sắc xe/) as HTMLInputElement).value).toBe('Trắng');

    // Editing clears review warning
    fireEvent.change(screen.getByLabelText(/Hãng xe/), { target: { value: 'Mazda' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh cà vẹt' }));
    expect(screen.queryByText('cavet.png')).not.toBeInTheDocument();

    // OCR API error strips HTTP status code prefix
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 400,
      success: false,
      error: '(400): Ảnh mờ không đọc được',
    });
    fireEvent.change(certInput, { target: { files: [validCert] } });
    expect(await screen.findByText('Ảnh mờ không đọc được')).toBeInTheDocument();
  });

  it('validates vehicle photo upload and submits complete vehicle payload', async () => {
    let resolveSubmit!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        })
    );
    const onClose = vi.fn();

    render(<AddVehicleModal isOpen onClose={onClose} onSubmit={onSubmit} />);
    const imageInput = screen.getByTestId('vehicle-image-input');

    const badImg = new File(['x'], 'x.webp', { type: 'image/webp' });
    fireEvent.change(imageInput, { target: { files: [badImg] } });
    expect(screen.getByText('Vui lòng chọn ảnh xe định dạng JPG hoặc PNG.')).toBeInTheDocument();

    const goodImg = new File(['img'], 'xe.jpg', { type: 'image/jpeg' });
    fireEvent.change(imageInput, { target: { files: [goodImg] } });
    expect(screen.getByText('xe.jpg')).toBeInTheDocument();

    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '30A-555.66' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Điện' }));
    fireEvent.click(screen.getByRole('button', { name: 'VinFast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đen' }));
    fireEvent.change(screen.getByLabelText(/Tên xe/), { target: { value: 'Xe đi làm' } });
    expect(screen.queryByRole('switch', { name: 'Tự động trừ tiền qua ví' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe' }));
    expect(screen.getByText('Đang lưu...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();

    resolveSubmit();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        licensePlate: '30A-555.66',
        vehicleType: 'Car',
        engineType: 'ev',
        vehicleBrand: 'VinFast',
        vehicleColor: 'Đen',
        customName: 'Xe đi làm',
        autoPayment: false,
        vehicleImage: goodImg,
      })
    );
  });

  it('shows submission error when onSubmit rejects', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new Error('Biển số đã tồn tại trên hệ thống'))
      .mockRejectedValueOnce({});
    const onClose = vi.fn();
    const { container } = render(<AddVehicleModal isOpen onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '51H-123.45' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Honda' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bạc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe' }));

    expect(await screen.findByText('Biển số đã tồn tại trên hệ thống')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm xe' }));
    expect(await screen.findByText('Không thể thêm xe, vui lòng thử lại.')).toBeInTheDocument();

    // Backdrop click closes modal when idle
    fireEvent.click(container.firstElementChild!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles keyboard dropzones, >5MB vehicle photo, OCR fallback errors, color review clearing, and photo replacement/removal', async () => {
    render(<AddVehicleModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} />);

    const certInput = screen.getByTestId('vehicle-cert-input') as HTMLInputElement;
    const imageInput = screen.getByTestId('vehicle-image-input') as HTMLInputElement;
    const certClickSpy = vi.spyOn(certInput, 'click');
    const imageClickSpy = vi.spyOn(imageInput, 'click');

    // Empty file selections return early
    fireEvent.change(certInput, { target: { files: [] } });
    fireEvent.change(imageInput, { target: { files: [] } });

    // Keyboard & click triggers on both upload dropzones
    const certDropzone = screen.getByText('Ảnh cà vẹt').closest('[role="button"]')!;
    fireEvent.click(certDropzone);
    fireEvent.keyDown(certDropzone, { key: 'Enter' });
    fireEvent.keyDown(certDropzone, { key: ' ' });
    fireEvent.keyDown(certDropzone, { key: 'Escape' });
    expect(certClickSpy).toHaveBeenCalledTimes(3);

    const imageDropzone = screen.getByText('Ảnh xe').closest('[role="button"]')!;
    fireEvent.click(imageDropzone);
    fireEvent.keyDown(imageDropzone, { key: 'Enter' });
    fireEvent.keyDown(imageDropzone, { key: ' ' });
    fireEvent.keyDown(imageDropzone, { key: 'Escape' });
    expect(imageClickSpy).toHaveBeenCalledTimes(3);

    // > 5MB vehicle photo error
    const bigPhoto = new File(['x'], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(bigPhoto, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(imageInput, { target: { files: [bigPhoto] } });
    expect(screen.getByText('Ảnh xe cần nhỏ hơn hoặc bằng 5MB.')).toBeInTheDocument();

    // Valid vehicle photo -> test Đổi ảnh and Xóa ảnh xe buttons
    const goodPhoto = new File(['img'], 'front.png', { type: 'image/png' });
    fireEvent.change(imageInput, { target: { files: [goodPhoto] } });
    expect(screen.getByText('front.png')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
    expect(imageClickSpy).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh xe' }));
    expect(screen.queryByText('front.png')).not.toBeInTheDocument();

    // OCR error with only status prefix -> fallback message, plus Đổi ảnh on cert card
    const certFile = new File(['cert'], 'cert.webp', { type: 'image/webp' });
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 500,
      success: false,
      error: '(500):   ',
    });
    fireEvent.change(certInput, { target: { files: [certFile] } });
    expect(
      await screen.findByText('Không đọc được thông tin từ ảnh, bạn hãy nhập tay bên dưới nhé.')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
    expect(certClickSpy).toHaveBeenCalledTimes(4);

    // OCR throws Error with status prefix and empty message fallback
    vi.mocked(vehicleService.addVehicleCertificate)
      .mockRejectedValueOnce(new Error('(503): Dịch vụ OCR tạm ngưng'))
      .mockRejectedValueOnce({});
    fireEvent.change(certInput, { target: { files: [certFile] } });
    expect(await screen.findByText('Dịch vụ OCR tạm ngưng')).toBeInTheDocument();

    fireEvent.change(certInput, { target: { files: [certFile] } });
    expect(await screen.findByText('Không thể tải ảnh lên.')).toBeInTheDocument();

    // OCR returns partial data with needsReview on licensePlate & vehicleColor -> editing clears both
    vi.mocked(vehicleService.addVehicleCertificate).mockResolvedValueOnce({
      status: 200,
      success: true,
      data: {
        needsReview: ['licensePlate', 'vehicleColor'],
      } as any,
    });
    fireEvent.change(certInput, { target: { files: [certFile] } });
    expect(await screen.findByText('Cần kiểm tra')).toBeInTheDocument();

    fireEvent.paste(screen.getByPlaceholderText('51'), {
      clipboardData: { getData: () => '51H-222.33' },
    });
    expect(screen.queryByText('Bạn kiểm tra lại biển số vừa tự điền nhé')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đỏ' }));
    expect(screen.queryByText('Cần kiểm tra')).not.toBeInTheDocument();
  });
});
