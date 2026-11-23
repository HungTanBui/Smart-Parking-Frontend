import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage, { StaffCheckInOutPageProps } from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { checkinService } from '@/services/api/checkin.service';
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
    const ticketSpy = vi.spyOn(checkinService, 'getSessionTicket').mockResolvedValue(walkInTicket('sess-auto-55', '30H-777.88'));

    const { container } = renderPage();
    const inputs = container.querySelectorAll('input[type="file"]');
    const checkinInput = inputs[0] as HTMLInputElement;
    URL.createObjectURL = vi.fn(() => 'blob:in');
    fireEvent.change(checkinInput, {
      target: { files: [new File(['x'], 'sim-in.jpg', { type: 'image/jpeg' })] },
    });

    // US-5.5: the walk-in gets a ticket as soon as the session is created.
    expect(await screen.findByRole('article', { name: 'Vé gửi xe SES-20261122-A1B2C3' })).toBeDefined();
    expect(ticketSpy).toHaveBeenCalledWith('sess-auto-55');
    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    expect(screen.getByRole('button', { name: /Vé xe vãng lai \(1\)/ })).toBeDefined();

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

  it('finds a car by ticket number and puts it on the exit lane ready to confirm', async () => {
    vi.spyOn(checkinService, 'lookupActiveSessionByTicket').mockResolvedValue({
      id: 'sess-9',
      sessionCode: 'SES-20261122-A1B2C3',
      entryLicensePlate: '51K-882.99',
      assignedSlotCode: 'B-A07',
      checkInDate: '22-11-2026',
      checkInTime: '08:30:00',
    } as never);
    const byPlate = vi.spyOn(checkinService, 'lookupActiveSessionByPlate').mockResolvedValue({
      id: 'sess-9',
      entryLicensePlate: '51K-882.99',
      assignedSlotCode: 'B-A07',
      checkInDate: '22-11-2026',
      checkInTime: '08:30:00',
      totalDuration: '1 giờ',
      ticketType: 'Vãng lai',
    } as never);
    const checkOut = vi.spyOn(checkinService, 'confirmCheckOut').mockResolvedValue({ success: true, message: 'Đã cho xe ra' });
    Element.prototype.scrollIntoView = vi.fn();
    useParkingLotStore.setState({ activeLotId: 'lot-b' });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Vé xe vãng lai/ }));
    fireEvent.change(screen.getByLabelText('Số vé'), { target: { value: 'a1b2c3' } });
    fireEvent.submit(screen.getByRole('search', { name: 'Tìm xe theo số vé' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Đưa sang làn ra' }));

    await waitFor(() => expect(byPlate).toHaveBeenCalledWith('51K-882.99', 'lot-b'));
    expect(checkinService.lookupActiveSessionByTicket).toHaveBeenCalledWith('a1b2c3', 'lot-b');
    await waitFor(() => expect(screen.getByRole('button', { name: /Xác nhận Check-out/i })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Check-out/i }));
    await waitFor(() => expect(checkOut).toHaveBeenCalledWith(expect.objectContaining({ exitTicketCode: 'SES-20261122-A1B2C3' })));
    useParkingLotStore.setState({ activeLotId: null });
  });

  it('needs the ticket of a walk-in at the exit, or a lost-ticket reason', async () => {
    const checkOut = vi
      .spyOn(checkinService, 'confirmCheckOut')
      .mockResolvedValueOnce({ success: false, message: 'Số vé không khớp với xe này.', exitCodeProblem: true })
      .mockResolvedValueOnce({ success: true, message: 'Đã cho xe ra' });
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, ticketType: 'Vãng lai' } });
    const confirm = screen.getByRole('button', { name: /Xác nhận Check-out/i });

    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('6 ký tự cuối của vé gửi xe (SES-...)'), { target: { value: 'zzzzzz' } });
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(checkOut).toHaveBeenCalledWith(expect.objectContaining({ exitTicketCode: 'zzzzzz', lostTicketReason: undefined })));

    fireEvent.click(screen.getByRole('button', { name: 'Khách mất vé' }));
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Đã xem CCCD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cho xe ra' }));
    await waitFor(() => expect(checkOut).toHaveBeenLastCalledWith(expect.objectContaining({ lostTicketReason: 'Đã xem CCCD', exitTicketCode: undefined })));
    expect(screen.queryByRole('dialog', { name: 'Khách mất vé' })).not.toBeInTheDocument();
  });

  it('does not ask a booked car for a code', () => {
    renderPage({ initialCheckOutState: 'success', initialCheckOutData: { ...MOCK_SCENARIOS.success.checkout, ticketType: 'Đặt trước' } });

    expect(screen.queryByRole('button', { name: 'Khách mất vé' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận Check-out/i })).not.toBeDisabled();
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
