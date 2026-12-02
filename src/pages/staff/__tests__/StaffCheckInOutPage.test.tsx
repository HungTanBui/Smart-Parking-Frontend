import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage, { StaffCheckInOutPageProps } from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { checkinService } from '@/services/api/checkin.service';
import { bookingService } from '@/services/api/booking.service';
import { ApiError } from '@/services/api/apiClient';
import { toast } from 'sonner';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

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
      status: 'valid',
      autoAccepted: true,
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
    const ticketSpy = vi.spyOn(checkinService, 'getSessionTicket').mockResolvedValue(walkInTicket('sess-auto-55', '30H-777.88'));

    const { container } = renderPage();
    const inputs = container.querySelectorAll('input[type="file"]');
    const checkinInput = inputs[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:in');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'sim-in.jpg', { type: 'image/jpeg' })] },
    });

    // US-5.5: the walk-in gets a ticket as soon as the session is created; separate panel is removed.
    expect(await screen.findByRole('article', { name: 'Vé gửi xe SES-20261122-A1B2C3' })).toBeDefined();
    expect(ticketSpy).toHaveBeenCalledWith('sess-auto-55');
    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    expect(screen.queryByRole('button', { name: /Vé xe vãng lai/ })).toBeNull();

    const completeBtn = await screen.findByRole('button', { name: /Hoàn tất & Đón xe tiếp theo/i });
    expect(completeBtn).not.toBeDisabled();
    expect(screen.queryByText(/Đã ở trong bãi/i)).toBeNull();

    fireEvent.click(completeBtn);
    expect(confirmSpy).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined()
    );
  });

  it('shows the IoT gate simulator by default on the staff page', () => {
    vi.unstubAllEnvs();
    renderPage();
    expect(screen.getByRole('button', { name: /Giả lập Camera Xe Vào \/ Ra/i })).toBeDefined();
  });

  it('shows decision-only acceptance labels without fabricating 0% or error, and shows manual barrier status', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '51H-111.22',
      confidence: 0,
      status: 'valid',
      autoAccepted: true,
      barrierOpened: false,
      barrierMessage: 'Vận hành thủ công – nhân viên xác nhận mở cổng',
    });
    const toastSuccess = vi.spyOn(toast, 'success');
    const toastInfo = vi.spyOn(toast, 'info');
    const { container } = renderPage();
    const checkinInput = container.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:decision-only');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'gate.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('Tự động chấp nhận')).toBeDefined();
    expect(screen.getByText('Vận hành thủ công – nhân viên xác nhận mở cổng')).toBeDefined();
    expect(screen.queryByText('Đã mở barrier')).toBeNull();
    expect(screen.queryByText('0%')).toBeNull();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastInfo).toHaveBeenCalledWith(
      'Vận hành thủ công – nhân viên xác nhận mở cổng',
      expect.objectContaining({ description: expect.stringContaining('51H-111.22') })
    );
  });

  it('shows "Cần duyệt tay" when Vision omits score and rejects auto-accept', async () => {
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '51H-333.44',
      confidence: 0,
      status: 'needs_review',
      autoAccepted: false,
      barrierOpened: undefined,
      barrierMessage: undefined,
    });
    const { container } = renderPage();
    const checkinInput = container.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:manual-review');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'blur.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('Cần duyệt tay')).toBeDefined();
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('suppresses walk-in fee receipt and warns when check-out fee is pending Booking reconciliation', async () => {
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValueOnce({
      success: true,
      message: 'Đã cho xe 51K-882.99 ra bãi. Đang đối soát phí đặt trước/vé tháng (Booking Service tạm gián đoạn).',
      session: {
        id: 'ses-pending',
        entryLicensePlate: '51K-882.99',
        assignedSlotCode: 'A01',
        entryConfidence: 95,
        entryFullImageUrl: '',
        entryCroppedPlateUrl: '',
        checkInDate: '23-11-2026',
        checkInTime: '08:00:00',
        checkOutDate: '23-11-2026',
        checkOutTime: '10:30:00',
        totalDuration: '2 giờ 30 phút',
        totalFee: 0,
        status: 'Completed',
        feePendingReconciliation: true,
        slotReleased: true,
      },
    });
    const warnSpy = vi.spyOn(toast, 'warning');
    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Đang đối soát phí'));
    });
    expect(screen.queryByText(/Phiếu thu phí đỗ xe/i)).toBeNull();
  });

  it('shows the SPACEIN payment method after scanning and before entering the exit code', async () => {
    const confirm = vi.spyOn(checkinService, 'confirmCheckOut');
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkout, sessionId: 'wallet-preview', ticketType: 'Vãng lai', autoPayEligible: true,
    });
    const { container } = renderPage();
    URL.createObjectURL = vi.fn(() => 'blob:checkout-preview');
    fireEvent.change(container.querySelectorAll('input[type="file"]')[1], {
      target: { files: [new File(['x'], 'out.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('Thanh toán bằng SPACEIN')).toBeInTheDocument();
    expect(screen.queryByText('Đã thanh toán bằng SPACEIN')).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('shows confirmed wallet payment under the final checkout fee', async () => {
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValueOnce({
      success: true,
      message: 'Đã cho xe ra bãi.',
      session: {
        id: 'ses-wallet', entryLicensePlate: '51K-882.99', assignedSlotCode: 'A01', entryConfidence: 95,
        entryFullImageUrl: '', entryCroppedPlateUrl: '', checkInDate: '', checkInTime: '', checkOutDate: '',
        checkOutTime: '', totalDuration: '1 giờ', totalFee: 30_000, status: 'Completed', checkoutPaymentStatus: 'Wallet',
      },
    });
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: MOCK_SCENARIOS.success.checkout });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));

    expect(await screen.findByText('Đã thanh toán bằng SPACEIN')).toBeInTheDocument();
    expect(screen.getByLabelText('Phí gửi xe checkout')).toHaveValue('30.000 ₫');
  });

  it('warns staff when Parking service failed to release slot synchronously at check-out', async () => {
    vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValueOnce({
      success: true,
      message: 'Đã cho xe 51K-882.99 ra bãi • 30.000 ₫ (Đang chờ đồng bộ giải phóng ô đỗ).',
      session: {
        id: 'ses-unreleased',
        entryLicensePlate: '51K-882.99',
        assignedSlotCode: 'A01',
        entryConfidence: 95,
        entryFullImageUrl: '',
        entryCroppedPlateUrl: '',
        checkInDate: '23-11-2026',
        checkInTime: '08:00:00',
        checkOutDate: '23-11-2026',
        checkOutTime: '09:00:00',
        totalDuration: '1 giờ 0 phút',
        totalFee: 30000,
        status: 'Completed',
        feePendingReconciliation: false,
        slotReleased: false,
      },
    });
    const warnSpy = vi.spyOn(toast, 'warning');
    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Đang chờ đồng bộ giải phóng ô đỗ'));
    });
  });
});

describe('StaffCheckInOutPage walk-in ticket (US-5.5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('issues a ticket after a manual walk-in check-in, but not for a booked car', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue(null);
    vi.spyOn(checkinService, 'lookupBookingForCheckIn').mockResolvedValue(null as never);
    const confirm = vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({
      success: true,
      message: 'Đã cho xe vào',
      session: { id: 'sess-9', entryLicensePlate: '51K-882.99' } as never,
    });
    const ticketSpy = vi.spyOn(checkinService, 'getSessionTicket').mockResolvedValue(walkInTicket('sess-9', '51K-882.99'));
    const { unmount } = renderPage({ initialCheckInState: 'success', initialCheckInData: MOCK_SCENARIOS.success.checkin });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-in/i }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(await screen.findByRole('article', { name: /Vé gửi xe/ })).toBeDefined();
    expect(ticketSpy).toHaveBeenCalledWith('sess-9');
    unmount();

    ticketSpy.mockClear();
    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: { ...MOCK_SCENARIOS.success.checkin, reservationId: 'res-1', ticketType: 'Đặt trước' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-in/i }));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
    expect(ticketSpy).not.toHaveBeenCalled();
  });

  it('finds a car by ticket number directly inside the exit lane and checks it out', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionByTicket').mockResolvedValue({
      id: 'sess-9',
      sessionCode: 'SES-20261122-A1B2C3',
      entryLicensePlate: '51K-882.99',
      assignedSlotCode: 'B-A07',
      checkInDate: '22-11-2026',
      checkInTime: '08:30:00',
      totalDuration: '1 giờ',
      ticketType: 'Vãng lai',
    } as never);
    const checkOut = vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({ success: true, message: 'Đã cho xe ra' });
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    expect(screen.queryByRole('button', { name: /Vé xe vãng lai/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tìm xe theo số vé' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tìm' })).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('6 ký tự cuối của vé gửi xe / mã vé tháng'), { target: { value: 'a1b2c3' } });

    await waitFor(() => expect(checkinService.lookupActiveSessionByTicket).toHaveBeenCalledWith('a1b2c3', 'lot-b'));
    await waitFor(() => expect(screen.getAllByDisplayValue('51K-882.99').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByRole('button', { name: /Xác nhận Check-out/i })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    await waitFor(() => expect(checkOut).toHaveBeenCalledWith(expect.objectContaining({ exitTicketCode: 'SES-20261122-A1B2C3' })));
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('allows direct manual check-in by typing plate and slot without uploading an entry image', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue(null);
    vi.spyOn(checkinService, 'lookupBookingForCheckIn').mockResolvedValue({
      hasActiveBooking: true,
      reservationId: 'res-manual-1',
      slotCode: 'A-05',
      ticketType: 'Đặt trước',
    });
    const confirmIn = vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({
      success: true,
      message: 'Đã cho xe vào',
      session: { id: 'sess-manual-in', entryLicensePlate: '51A-555.66' } as never,
    });
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    const plateInput = document.getElementById('plate-in-checkin') as HTMLInputElement;
    const slotInput = screen.getByLabelText('Slot checkin') as HTMLInputElement;
    expect(plateInput.disabled).toBe(false);
    expect(slotInput.disabled).toBe(false);

    fireEvent.change(plateInput, { target: { value: '51A-555.66' } });
    await waitFor(() => expect(checkinService.lookupBookingForCheckIn).toHaveBeenCalledWith('51A-555.66', 'lot-b'));
    await waitFor(() => expect(slotInput.value).toBe('A-05'));

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận Check-in/i });
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);
    await waitFor(() =>
      expect(confirmIn).toHaveBeenCalledWith(
        expect.objectContaining({ licensePlate: '51A-555.66', assignedSlot: 'A-05', lotId: 'lot-b' })
      )
    );
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('allows direct manual check-out by typing plate in exit lane without uploading an exit image', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue({
      id: 'sess-manual-out',
      sessionCode: 'SES-20261123-C99999',
      entryLicensePlate: '51H-123.45',
      assignedSlotCode: 'B-02',
      entryConfidence: 95,
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      checkInDate: '23-11-2026',
      checkInTime: '09:00:00',
      checkOutDate: '--',
      checkOutTime: '--:--:--',
      totalDuration: '1 giờ',
      totalFee: 0,
      status: 'Active',
      ticketType: 'Đặt trước',
    });
    const confirmOut = vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({
      success: true,
      message: 'Đã cho xe ra',
    });
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    const exitPlateInput = document.getElementById('plate-out-checkout') as HTMLInputElement;
    expect(exitPlateInput.disabled).toBe(false);
    fireEvent.change(exitPlateInput, { target: { value: '51H-123.45' } });

    await waitFor(() => expect(checkinService.lookupActiveSessionByPlate).toHaveBeenCalledWith('51H-123.45', 'lot-b'));
    await waitFor(() => expect(screen.getByLabelText('Loại vé checkout')).toHaveValue('Đặt trước'));
    expect((screen.getByLabelText('Ngày vào checkout') as HTMLInputElement).value).toBe('23-11-2026');
    expect((document.getElementById('plate-in-checkout') as HTMLInputElement).value).toBe('51H-123.45');
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    await waitFor(() =>
      expect(confirmOut).toHaveBeenCalledWith(
        expect.objectContaining({ sessionId: 'sess-manual-out', exitLicensePlate: '51H-123.45' })
      )
    );
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('needs the ticket of a walk-in at the exit, or uploads ID photos before lost-ticket check-out', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cccd-photo');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const callOrder: string[] = [];
    const uploadDocs = vi
      .spyOn(checkinService, 'uploadLostTicketDocuments')
      .mockImplementation(async () => {
        callOrder.push('upload');
        return { success: true, message: 'OK', documentIds: ['doc-cccd-1'] };
      });
    const checkOut = vi
      .spyOn(checkinService, 'confirmCheckOut')
      .mockResolvedValueOnce({ success: false, message: 'Số vé không khớp với xe này.', exitCodeProblem: true })
      .mockImplementationOnce(async () => {
        callOrder.push('checkout');
        return { success: true, message: 'Đã cho xe ra' };
      });
    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, sessionId: 'sess-walkin-1', ticketType: 'Vãng lai' },
    });
    const confirm = screen.getByRole('button', { name: /Xác nhận Check-out/i });

    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('6 ký tự cuối của vé gửi xe (SES-...)'), { target: { value: 'zzzzzz' } });
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(checkOut).toHaveBeenCalledWith(expect.objectContaining({ exitTicketCode: 'zzzzzz', lostTicketReason: undefined })));

    fireEvent.click(screen.getByRole('button', { name: 'Khách mất vé' }));
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Đã xem CCCD' } });
    const photo = new File(['img'], 'cccd.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText(/Ảnh CCCD \/ cà vẹt/), { target: { files: [photo] } });
    fireEvent.click(screen.getByRole('button', { name: 'Cho xe ra' }));

    await waitFor(() => expect(uploadDocs).toHaveBeenCalledWith('sess-walkin-1', [photo]));
    await waitFor(() =>
      expect(checkOut).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sessionId: 'sess-walkin-1',
          lostTicketReason: 'Đã xem CCCD',
          lostTicketDocumentIds: ['doc-cccd-1'],
          exitTicketCode: undefined,
        })
      )
    );
    expect(callOrder).toEqual(['upload', 'checkout']);
    expect(screen.queryByRole('dialog', { name: /^Khách mất vé/ })).not.toBeInTheDocument();
  });

  it('does not call check-out and shows the API error when uploading lost-ticket documents fails', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cccd-fail');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const uploadDocs = vi.spyOn(checkinService, 'uploadLostTicketDocuments').mockResolvedValue({
      success: false,
      message: 'Định dạng ảnh không hợp lệ.',
    });
    const checkOut = vi.spyOn(checkinService, 'confirmCheckOut');
    const toastError = vi.spyOn(toast, 'error');

    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, sessionId: 'sess-walkin-2', ticketType: 'Vãng lai' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Khách mất vé' }));
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Mất vé, đã kiểm tra CCCD' } });
    const photo = new File(['img'], 'cccd.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText(/Ảnh CCCD \/ cà vẹt/), { target: { files: [photo] } });
    fireEvent.click(screen.getByRole('button', { name: 'Cho xe ra' }));

    await waitFor(() => expect(uploadDocs).toHaveBeenCalledWith('sess-walkin-2', [photo]));
    expect(await screen.findByRole('alert')).toHaveTextContent('Định dạng ảnh không hợp lệ.');
    expect(toastError).toHaveBeenCalledWith('Định dạng ảnh không hợp lệ.');
    expect(checkOut).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /^Khách mất vé/ })).toBeInTheDocument();
  });

  it('hides the lost-ticket button at the exit for monthly pass cars', () => {
    renderPage({
      initialCheckOutState: 'success',
      initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, sessionId: 'sess-monthly-1', ticketType: 'Vé tháng' },
    });

    expect(screen.getByLabelText(/Mã vé tháng/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Khách mất vé' })).not.toBeInTheDocument();
  });

  it('does not ask a booked car for a code', () => {
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, ticketType: 'Đặt trước' } });

    expect(screen.queryByRole('button', { name: 'Khách mất vé' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận Check-out/i })).not.toBeDisabled();
  });

  it('warns via sonner, replaces status with early booking time, keeps ticket type Đặt trước, and asks confirmation when LPR detects TOO_EARLY', async () => {
    const earlyMsg = 'Đặt chỗ RES-EARLY bắt đầu lúc 18:00 23/11/2026; xe chỉ được vào sớm tối đa 15 phút.';
    vi.spyOn(checkinService, 'recognizeVehiclePlate').mockResolvedValue({
      ...MOCK_SCENARIOS.success.checkin,
      licensePlate: '51K-882.99',
      confidence: 96.5,
      assignedSlot: 'B-03',
      ticketType: undefined,
      reservationId: 'res-early-1',
      status: 'needs_review',
      autoAccepted: true,
      barrierOpened: false,
      barrierMessage: 'Xe chưa đến giờ booking – cần nhân viên xác nhận.',
      bookingWarningCode: 'TOO_EARLY',
      bookingMessage: earlyMsg,
    });
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      id: 'res-early-1',
      bookingCode: 'RES-EARLY',
      lotId: 'lot-b',
      lotName: 'Bãi B',
      slotCode: 'B-03',
      licensePlate: '51K-882.99',
      startDate: '2026-11-23',
      startTime: '18:00',
      endDate: '2026-11-23',
      endTime: '20:00',
      durationHours: 2,
      totalFee: 40000,
      status: 'confirmed',
      paymentStatus: 'paid',
      bookingType: 'hourly',
    });
    const confirmSpy = vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({
      success: true,
      message: 'Đã cho xe vào bãi',
      session: { id: 'sess-early-cam', entryLicensePlate: '51K-882.99' } as never,
    });
    const toastWarning = vi.spyOn(toast, 'warning');
    const { container } = renderPage();
    const checkinInput = container.querySelectorAll('input[type="file"]')[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:early-cam');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'early.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('Chưa đến giờ đã đặt: 18:00 23/11/2026')).toBeDefined();
    expect(screen.queryByText('Cần kiểm tra')).toBeNull();
    expect(screen.queryByText('Cảnh báo: Xe chưa đến giờ booking')).toBeNull();
    expect(screen.getByLabelText('Loại vé checkin')).toHaveValue('Đặt trước');
    expect(screen.queryByText('Booking (Đặt trước)')).toBeNull();

    const detailLinkBtn = screen.getByRole('button', { name: 'chi tiết' });
    expect(detailLinkBtn.className).toContain('bg-transparent');
    expect(detailLinkBtn.className).toContain('italic');
    fireEvent.click(detailLinkBtn);
    expect(await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-EARLY' })).toBeDefined();
    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    expect(toastWarning).toHaveBeenCalledWith(
      'Xe chưa đến giờ booking',
      expect.objectContaining({ description: earlyMsg })
    );

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-in/i }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: 'Xe chưa đến giờ booking' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Vẫn check-in' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
  });

  it('warns via sonner and keeps booked slot/ticket type when manual plate lookup returns TOO_EARLY', async () => {
    const earlyMsg = 'Đặt chỗ RES-EARLY2 bắt đầu lúc 19:00 23/11/2026; xe chỉ được vào sớm tối đa 15 phút.';
    vi.spyOn(checkinService, 'lookupBookingForCheckIn').mockResolvedValue({
      hasActiveBooking: false,
      reservationId: 'res-early-2',
      slotCode: 'B-05',
      ticketType: 'Đặt trước',
      bookingWarningCode: 'TOO_EARLY',
      bookingMessage: earlyMsg,
    });
    const confirmSpy = vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({
      success: true,
      message: 'Đã cho xe vào',
      session: { id: 'sess-early-manual', entryLicensePlate: '51K-777.88' } as never,
    });
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    const plateInput = document.getElementById('plate-in-checkin') as HTMLInputElement;
    fireEvent.change(plateInput, { target: { value: '51K-777.88' } });

    expect(await screen.findByText('Chưa đến giờ đã đặt: 19:00 23/11/2026')).toBeDefined();
    expect(screen.queryByText('Cảnh báo: Xe chưa đến giờ booking')).toBeNull();
    expect(screen.getByLabelText('Loại vé checkin')).toHaveValue('Đặt trước');
    expect(screen.getByLabelText('Slot checkin')).toHaveValue('B-05');

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-in/i }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: 'Xe chưa đến giờ booking' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Vẫn check-in' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('warns via sonner and shows early booking time when selecting a future booking from lookup panel', async () => {
    const futureStart = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    vi.spyOn(bookingService, 'lookupReservations').mockResolvedValue([
      {
        id: 'res-future-1',
        bookingCode: 'RES-FUTURE01',
        userId: 'u-1',
        lotId: 'lot-b',
        lotName: 'Bãi B',
        slotId: 'slot-1',
        slotCode: 'B-03',
        licensePlate: '51K-123.45',
        startDate: '2026-11-23',
        startTime: '20:00',
        endDate: '2026-11-23',
        endTime: '22:00',
        startTimeIso: futureStart,
        endTimeIso: futureEnd,
        durationHours: 2,
        totalFee: 40000,
        status: 'confirmed',
        paymentStatus: 'paid',
        bookingType: 'hourly',
        createdAt: new Date().toISOString(),
      },
    ]);
    const confirmSpy = vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({
      success: true,
      message: 'Đã cho xe vào',
      session: { id: 'sess-future-1', entryLicensePlate: '51K-123.45' } as never,
    });
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Tra cứu vé/i }));
    fireEvent.change(screen.getByLabelText('Mã vé hoặc biển số'), { target: { value: 'RES-FUTURE01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Dùng cho check-in' }));
    expect(await screen.findByText(/Chưa đến giờ đã đặt:\s*\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4}/)).toBeDefined();
    expect(screen.queryByText('Cảnh báo: Xe chưa đến giờ booking')).toBeNull();
    expect(screen.getByLabelText('Loại vé checkin')).toHaveValue('Đặt trước');

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-in/i }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: 'Xe chưa đến giờ booking' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Vẫn check-in' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    useParkingLotStore.setState({ activeLotId: null });
  });
});

function walkInTicket(sessionId: string, plate: string) {
  return {
    sessionId,
    ticketNumber: 'SES-20261122-A1B2C3',
    shortNumber: 'A1B2C3',
    parkingLotId: 'lot-b',
    parkingLotName: 'Bãi xe ngoài trời B',
    licensePlate: plate,
    slotCode: 'G-A01',
    entryTimeUtc: '2026-11-22T01:30:00Z',
    entryDate: '22-11-2026',
    entryTime: '08:30:00',
    ticketType: 'Vãng lai',
    status: 'Active',
    firstBlockMinutes: 90,
    firstBlockPriceVnd: 30000,
    hourlyPriceVnd: 10000,
    overnightFeeVnd: 50000,
  };
}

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
