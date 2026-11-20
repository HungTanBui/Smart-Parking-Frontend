import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage, { StaffCheckInOutPageProps } from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { checkinService } from '@/services/api/checkin.service';
import { ApiError } from '@/services/api/apiClient';
import { toast } from 'sonner';

const renderPage = (props?: StaffCheckInOutPageProps) =>
  render(
    <BrowserRouter>
      <StaffCheckInOutPage {...props} />
    </BrowserRouter>
  );

describe('StaffCheckInOutPage (SPACEIN Header + Full-Screen Dual Lane Car View)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders default empty state waiting for vehicles on both lanes with full dropzones', () => {
    renderPage();

    expect(screen.getByAltText('SPACEIN')).toBeDefined();
    expect(screen.getByLabelText('Làn Vào Check-in')).toBeDefined();
    expect(screen.getByLabelText('Làn Ra Check-out')).toBeDefined();
    expect(screen.getByText('LÀN VÀO')).toBeDefined();
    expect(screen.getByText('LÀN RA')).toBeDefined();
    expect(screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined();
    expect(screen.getByText(/Ảnh Làn Ra: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined();
    expect(screen.getAllByText('Chờ xe...').length).toBe(2);
  });

  it('renders recognized scenario when initial data is provided', () => {
    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: MOCK_SCENARIOS.success.checkin,
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    expect(screen.getByAltText('SPACEIN')).toBeDefined();
    expect(screen.getByLabelText('Làn Vào Check-in')).toBeDefined();
    expect(screen.getByLabelText('Làn Ra Check-out')).toBeDefined();
    expect(screen.getAllByDisplayValue('51K-882.99').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Biển Số Xe Vào/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Biển Số Xe Ra/i)).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Xác nhận Check-in/i })
    ).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Xác nhận Check-out/i })
    ).toBeDefined();
    expect(screen.getByText(/45\.000 ₫/i)).toBeDefined();
  });

  it('supports manual license plate editing and clearing image to Empty dropzone state', () => {
    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: MOCK_SCENARIOS.success.checkin,
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    // Manually edit license plate in Check-in lane
    const checkInPlateInput = document.getElementById(
      'plate-in-checkin'
    ) as HTMLInputElement;
    fireEvent.change(checkInPlateInput, { target: { value: '51K-999.99' } });
    expect(screen.getByDisplayValue('51K-999.99')).toBeDefined();

    // Click Xóa on Check-in lane to return to Empty dropzone state
    const clearButtons = screen.getAllByRole('button', { name: /Xóa/i });
    fireEvent.click(clearButtons[0]);
    expect(
      screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)
    ).toBeDefined();
  });

  it('asks for confirmation on PLATE_MISMATCH and resends with confirmPlateMismatch', async () => {
    const spy = vi
      .spyOn(checkinService, 'confirmCheckOut')
      .mockResolvedValueOnce({ success: false, message: 'mismatch', plateMismatch: true })
      .mockResolvedValueOnce({ success: true, message: 'Đã cho xe ra' });
    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    expect(await screen.findByText('Biển số ra khác biển số vào. Vẫn cho xe ra?')).toBeDefined();
    expect(spy.mock.calls[0][0]).not.toHaveProperty('totalFee');
    expect(spy.mock.calls[0][0].confirmPlateMismatch).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Vẫn cho xe ra/i }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1][0].confirmPlateMismatch).toBe(true);
  });

  it('shows an error state with manual entry (no sample plate) when recognition fails', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockRejectedValue(new Error('down'));
    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['x'], 'cam.jpg', { type: 'image/jpeg' });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(checkinService.recognizeVehiclePlate).toHaveBeenCalled());
    await waitFor(() => {
      const plate = document.getElementById('plate-in-checkin') as HTMLInputElement;
      expect(plate.value).toBe('');
    });
    expect(screen.queryByDisplayValue('51K-882.99')).toBeNull();
  });
  it('reports a lot-access refusal instead of a plate-reading error', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockRejectedValue(
      new ApiError('Vui lòng chọn bãi', 400, undefined, 'LOT_ID_REQUIRED')
    );
    const toastError = vi.spyOn(toast, 'error');
    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    fireEvent.change(input, { target: { files: [new File(['x'], 'cam.jpg', { type: 'image/jpeg' })] } });

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Chưa chọn bãi đỗ đang trực. Vui lòng chọn bãi trước khi soát vé.')
    );
    expect(screen.queryByText('Lỗi đọc biển')).toBeNull();
    expect(screen.getAllByText('Chờ xe...').length).toBe(2);
  });

  it('shows "Đã mở barrier" badge and toast when barrier auto-opens on check-in', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '30A-123.45',
      confidence: 74,
      status: 'valid',
      barrierOpened: true,
      barrierMessage: 'Đã mở barrier',
      barrierTrigger: 'BookingMatched',
    });
    const toastSuccess = vi.spyOn(toast, 'success');
    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    fireEvent.change(input, { target: { files: [new File(['x'], 'cam.jpg', { type: 'image/jpeg' })] } });

    expect(await screen.findByText('Đã mở barrier')).toBeDefined();
    expect(toastSuccess).toHaveBeenCalledWith('Đã mở barrier', {
      description: 'Xe 30A-123.45 được phép vào bãi.',
    });
  });

  it('shows Sonner error naming the other lot and blocks confirm when check-in plate is already parked elsewhere', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '51K-882.99',
      confidence: 96,
      status: 'needs_review',
      assignedSlot: '',
      isParkedInOtherLot: true,
      activeLotName: 'Bãi xe nhiều tầng A',
      errorMessage: 'Xe 51K-882.99 hiện đang đỗ ở bãi khác: Bãi xe nhiều tầng A (Ô A-03).',
    });
    const toastError = vi.spyOn(toast, 'error');
    const { container } = renderPage();
    const input = container.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    fireEvent.change(input, { target: { files: [new File(['x'], 'cam.jpg', { type: 'image/jpeg' })] } });

    expect(await screen.findByText('Đang ở Bãi xe nhiều tầng A')).toBeDefined();
    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining('Bãi xe nhiều tầng A'),
      expect.objectContaining({ duration: 6000 })
    );
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận Check-in/i }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
  });

  it('shows Sonner error naming the other lot when check-out plate is parked at another lot', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...EMPTY_CHECKOUT_MOCK(),
      licensePlate: '51K-882.99',
      confidence: 96,
      status: 'needs_review',
      isParkedInOtherLot: true,
      activeLotName: 'Bãi xe nhiều tầng A',
      errorMessage: 'Xe 51K-882.99 hiện đang đỗ ở bãi khác: Bãi xe nhiều tầng A (Ô A-03).',
    });
    const toastError = vi.spyOn(toast, 'error');
    const { container } = renderPage();
    const inputs = container.querySelectorAll('input[type="file"]');
    const checkoutInput = inputs[1] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:out');
    fireEvent.change(checkoutInput, { target: { files: [new File(['x'], 'out.jpg', { type: 'image/jpeg' })] } });

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.stringContaining('Bãi xe nhiều tầng A'),
        expect.objectContaining({ duration: 6000 })
      )
    );
  });

  it('handles US-5.5 auto-created walk-in session without 409 duplicate check-in or false already-in-lot lockup', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '30H-777.88',
      confidence: 96,
      status: 'auto_accepted',
      ticketType: 'Vãng lai',
      assignedSlot: 'G-A01',
      sessionId: 'sess-auto-55',
      barrierOpened: true,
      barrierMessage: 'Barrier tự động mở cho xe vãng lai',
      isParkedInOtherLot: false,
    });
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue({
      sessionId: 'sess-auto-55',
      entryLicensePlate: '30H-777.88',
      slotCode: 'G-A01',
      status: 'Active',
    } as any);
    const confirmSpy = vi.spyOn(checkinService, 'confirmCheckIn');

    const { container } = renderPage();
    const inputs = container.querySelectorAll('input[type="file"]');
    const checkinInput = inputs[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:in');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'sim-in.jpg', { type: 'image/jpeg' })] },
    });

    const completeBtn = await screen.findByRole('button', { name: /Hoàn tất & Đón xe tiếp theo/i });
    expect(completeBtn).not.toBeDisabled();
    expect(screen.queryByText(/Đã ở trong bãi/i)).toBeNull();

    fireEvent.click(completeBtn);
    expect(confirmSpy).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined()
    );
  });
});

function EMPTY_CHECKOUT_MOCK() {
  return {
    ...MOCK_SCENARIOS.success.checkout,
    sessionId: undefined,
    entryLicensePlate: '',
    entryFullImageUrl: '',
    entryCroppedPlateUrl: '',
    assignedSlot: '--',
    estimatedFee: 0,
  };
}
