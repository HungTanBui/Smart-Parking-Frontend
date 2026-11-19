import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

import BookingPage, { markLotTermsAccepted } from '../BookingPage';
import BookingsPage from '../BookingsPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
    onFloorCapacityChanged: vi.fn(() => () => {}),
  },
}));

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: {
    getFacilityInfo: vi.fn().mockResolvedValue(null),
    getSlots: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: {
    getCurrentPricing: vi.fn().mockResolvedValue({
      hourlyPrice: 10000,
      overnightFee: 50000,
      graceMinutes: 15,
      roundingMinutes: 15,
      firstBlockMinutes: 90,
      firstBlockPrice: 30000,
      extendedBlockMinutes: 720,
      extendedBlockPrice: 75000,
      monthlyFee: 1600000,
      overnightStart: '22:00',
      overnightEnd: '06:00',
    }),
  },
}));

const mockVehicles = [
  {
    id: 'veh-test-01',
    vehicleCode: 'veh-01',
    licensePlate: '51H-888.88',
    normalizedPlate: '51H88888',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'Mercedes-Benz',
    model: 'C200',
    nickname: 'Mercedes-Benz C200',
    color: 'Trắng',
    type: 'gas/oil',
    typeLabel: 'Xăng / Dầu',
    isPrimary: true,
    isShared: false,
    accessRole: 'Owner',
    autoPayment: true,
  },
  {
    id: 'veh-test-02',
    vehicleCode: 'veh-02',
    licensePlate: '51K-999.99',
    normalizedPlate: '51K99999',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'VinFast',
    model: 'VF8',
    nickname: 'VinFast VF8',
    color: 'Xanh',
    type: 'ev',
    typeLabel: 'Điện (EV)',
    isPrimary: false,
    isShared: false,
    accessRole: 'Owner',
    autoPayment: true,
  },
];

let mockVehiclesResponse = {
  status: 200,
  success: true,
  vehicles: mockVehicles as any,
};

let mockBookings: any[] = [];

describe('BookingPage (Traveloka 2-Step Flow: Xem lại & Thanh toán)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    usePendingBookingStore.getState().clearPendingBooking();
    mockBookings = [];
    mockVehiclesResponse = {
      status: 200,
      success: true,
      vehicles: [...mockVehicles] as any,
    };
    vi.spyOn(vehicleService, 'getMyVehicles').mockImplementation(async () => mockVehiclesResponse);
    vi.spyOn(bookingService, 'getBookingById').mockImplementation(async (id: string) => {
      return mockBookings.find((b) => b.id === id) || null;
    });

    vi.spyOn(bookingService, 'createBooking').mockImplementation(async (dto: any) => {
      const booking = {
        id: `bk-${Date.now()}`,
        bookingCode: 'BK-123456',
        lotId: dto.lotId || 'bai-xe-nguyen-hue',
        lotName: dto.lotName || 'Bãi xe nhiều tầng A',
        lotAddress: dto.lotAddress || '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh',
        floorNumber: dto.floorNumber ?? 0,
        floorName: dto.floorName || 'Tầng G',
        slotCode: dto.slotCode || 'A-01',
        slotType: dto.slotType || 'standard',
        vehicleId: dto.vehicleId || 'veh-01',
        licensePlate: dto.licensePlate || '51H-888.88',
        vehicleModel: dto.vehicleModel || 'Mercedes AMG',
        bookingType: dto.bookingType || 'hourly',
        startDate: dto.startDate || dto.date || '2026-11-05',
        endDate: dto.endDate || dto.date || '2026-11-05',
        startTime: dto.startTime || '09:00',
        endTime: dto.endTime || '12:00',
        totalFee: 75000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentMethod: 'VietQR',
        paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        remainingSeconds: 900,
        createdAt: new Date().toISOString(),
        payment: {
          bankName: 'Ngân hàng TMCP Quân đội (MB)',
          accountName: 'SPACEIN PARKING SYSTEM',
          accountNumber: '090912345678',
          amount: 75000,
          transferContent: 'SPACEIN BK-123456',
          qrUrl: 'https://img.vietqr.io/image/MBBANK-090912345678-compact2.png',
        },
      } as any;
      mockBookings.unshift(booking);
      return booking;
    });

    vi.spyOn(bookingService, 'confirmPayment').mockImplementation(async (id: string) => {
      const found = mockBookings.find((b) => b.id === id);
      if (found) {
        found.status = 'confirmed';
        found.paymentStatus = 'paid';
        return found;
      }
      return { ...mockBookings[0], status: 'confirmed', paymentStatus: 'paid' };
    });

    vi.spyOn(bookingService, 'cancelBooking').mockImplementation(async (id: string) => {
      const found = mockBookings.find((b) => b.id === id);
      if (found) {
        found.status = 'canceled';
        return found;
      }
      return { ...mockBookings[0], status: 'canceled' };
    });

    vi.spyOn(bookingService, 'getMyBookings').mockImplementation(async (filter: any = {}) => {
      let items = [...mockBookings];
      if (filter.status && filter.status !== 'all') {
        items = items.filter((b) => {
          if (filter.status === 'canceled' || filter.status === 'cancelled') {
            return b.status === 'canceled' || b.status === 'cancelled';
          }
          return b.status === filter.status;
        });
      }
      return {
        items,
        totalCount: items.length,
        page: filter.page || 1,
        pageSize: filter.pageSize || 10,
        totalPages: 1,
      };
    });

    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userId: null,
      email: '',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0988123456',
    });
    for (const lot of ['bai-xe-nguyen-hue', 'lot-outdoor', 'lot-underground', 'lot-diagonal']) {
      markLotTermsAccepted('Nguyễn Văn A', lot);
    }
  });

  it('uses the profile phone in local format and blocks payment when no phone is available', async () => {
    useUserStore.setState({ phoneNumber: '+84988123456' });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Điện thoại di động/)).toHaveValue('0988123456');
    expect(screen.queryByText('+84')).not.toBeInTheDocument();

    act(() => useUserStore.setState({ phoneNumber: '0901234567' }));
    expect(screen.getByLabelText(/Điện thoại di động/)).toHaveValue('0901234567');

    unmount();
    act(() => useUserStore.setState({ phoneNumber: null }));
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Điện thoại di động/)).toHaveValue('');
    expect(screen.getByText(/Vui lòng nhập số điện thoại/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.change(screen.getByLabelText(/Điện thoại di động/), {
      target: { value: '0988 123 456' },
    });
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
  });

  it('defaults the booking to the future and blocks a start time that has already passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 20, 26));

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    const startDate = (screen.getByLabelText('Ngày đặt chỗ - Thời gian bắt đầu') as HTMLInputElement).value;
    const startHour = screen.getAllByLabelText('Giờ')[0] as HTMLInputElement;
    const startMinute = screen.getAllByLabelText('Phút')[0] as HTMLInputElement;
    const defaultStart = new Date(`${startDate}T${startHour.value}:${startMinute.value}:00`);
    expect(defaultStart.getTime()).toBeGreaterThan(Date.now());

    fireEvent.change(startHour, { target: { value: '09' } });
    fireEvent.blur(startHour);

    await waitFor(() => {
      expect(screen.getByText(/Thời gian bắt đầu đã qua/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    });
  });

  it('does not show an unsupported reservation fee in the booking total', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Chi tiết giá')).toBeInTheDocument();
    expect(screen.queryByText(/Phí giữ chỗ & bảo lưu vị trí/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('resumes a pending booking via ?resume=id in the payment step without creating another booking', async () => {
    mockBookings = [{
      id: 'pending-booking-1',
      bookingCode: 'RES-20261113-123456',
      lotId: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      floorName: 'Tầng G',
      slotCode: 'A-01',
      slotType: 'standard',
      licensePlate: '51H-888.88',
      vehicleModel: 'Mercedes-Benz C200',
      startDate: '2026-11-13',
      endDate: '2026-11-13',
      startTime: '09:00',
      endTime: '12:00',
      totalFee: 120000,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      remainingSeconds: 600,
    }];

    render(
      <MemoryRouter initialEntries={['/booking?resume=pending-booking-1']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
    expect(screen.getByText(/Mã đặt chỗ:/i)).toBeInTheDocument();
    expect(screen.getByText('RES-20261113-123456')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bookingService.createBooking).not.toHaveBeenCalled();
  });

  it('renders Traveloka Header with Rating, 2-Step Stepper (Xem lại ── Thanh toán), and Sidebar with [Đổi] button', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-05&floor=1&floorName=T%E1%BA%A7ng%201']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Booking header and two-step navigation
    expect(screen.getAllByText(/SPACE/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('stepper-step-1')).toBeInTheDocument();
    expect(screen.getByTestId('stepper-step-2')).toBeInTheDocument();

    // Selected slot and lot details in the right sidebar
    expect(screen.getByText('Ô đỗ được chọn')).toBeInTheDocument();
    expect(screen.getAllByText(/332 Tô Hiến Thành/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('A-05').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Tầng 1').length).toBeGreaterThanOrEqual(1);

    // Button [Đổi] placed immediately next to slot-name (Image requirement)
    const doiBtn = screen.getByRole('button', { name: /^\[Đổi\]$/i });
    expect(doiBtn).toBeInTheDocument();

    // Verify old random slot / pick lot buttons are removed
    expect(screen.queryByRole('button', { name: /Chọn ô ngẫu nhiên/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chọn ô khác/i })).not.toBeInTheDocument();

    // Right Sidebar Chi tiết giá (Image 2)
    expect(screen.getByText('Chi tiết giá')).toBeInTheDocument();
    expect(screen.getByTestId('booking-hourly-tariff-note')).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
    expect(screen.getByTestId('booking-hourly-tariff-note')).toHaveTextContent(
      /1 giờ 30 phút tiếp theo \(tính tròn 2 giờ\):\s*20\.000 VND/
    );
    expect(screen.queryByText('Giá đỗ xe')).not.toBeInTheDocument();
    expect(screen.getByText('Tổng cộng')).toBeInTheDocument();
    expect(screen.getAllByText('50.000 VND').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Phí giữ chỗ & bảo lưu vị trí/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeInTheDocument();

    // Step 1 Policy Card (Image 3)
    expect(screen.getByText('Chính sách Bãi đỗ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đọc tất cả/i })).toBeInTheDocument();
    expect(screen.getByText(/Lưu ý quan trọng/i)).toBeInTheDocument();
    expect(screen.getAllByText(/dưới 5 km\/h/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/tự động phân bổ tại barrier/i).length).toBeGreaterThanOrEqual(1);

    // Wait for vehicles to load
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('returns to the originating lot detail page', () => {
    mockNavigate.mockClear();
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Quay lại bãi xe/i }));

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-central');
  });

  it('returns to the originating lot 2D map when changing the selected slot', () => {
    mockNavigate.mockClear();
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&lotRouteId=lot-central&slotCode=A-01&floor=0']}>
        <BookingPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTestId('btn-change-slot'));

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-central?view=2d&slot=A-01&floor=0');
    expect(screen.queryByText(/Chọn ô đỗ khác tại/i)).not.toBeInTheDocument();
  });

  it('allows clicking [Đọc tất cả] to open full regulations modal', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    const docTatCaBtn = screen.getByRole('button', { name: /Đọc tất cả/i });
    fireEvent.click(docTatCaBtn);

    await waitFor(() => {
      expect(screen.getByText(/Quy định bãi đỗ xe & Chính sách SPACEIN/i)).toBeInTheDocument();
      expect(screen.getByText(/8 điều khoản bắt buộc/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Đã hiểu$/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Đã hiểu$/i }));

    await waitFor(() => {
      expect(screen.queryByText(/8 điều khoản bắt buộc/i)).not.toBeInTheDocument();
    });
  });

  it('requires accepting lot terms once per user and per parking lot on entering BookingPage', async () => {
    localStorage.clear();

    const firstRender = render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    const acceptBtn = await screen.findByTestId('accept-lot-regulations-btn');
    const dialog = screen.getByRole('dialog');
    expect(acceptBtn).toHaveTextContent(/Tôi đồng ý & Tiếp tục/i);
    expect(within(dialog).getByRole('button', { name: /Quay lại bãi xe/i })).toBeInTheDocument();

    // Verify modal cannot be dismissed without accepting (Escape / backdrop)
    fireEvent.keyDown(document, { key: 'Escape' });
    if (dialog.parentElement) {
      fireEvent.click(dialog.parentElement);
    }
    expect(screen.getByTestId('accept-lot-regulations-btn')).toBeInTheDocument();

    // Accept terms for bai-xe-nguyen-hue (lot-central)
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('accept-lot-regulations-btn')).not.toBeInTheDocument();
      expect(screen.getByText(/Đã đồng ý điều khoản/i)).toBeInTheDocument();
    });
    firstRender.unmount();

    // Re-entering the same lot as the same user does not auto-open the modal
    const sameLotRender = render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-02']}>
        <BookingPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/Đã đồng ý điều khoản/i)).toBeInTheDocument();
    });
    expect(screen.queryByTestId('accept-lot-regulations-btn')).not.toBeInTheDocument();
    sameLotRender.unmount();

    // Entering a different parking lot as the same user requires separate acceptance
    const otherLotRender = render(
      <MemoryRouter initialEntries={['/booking?lotId=lot-underground&slotCode=B1-01']}>
        <BookingPage />
      </MemoryRouter>
    );
    expect(await screen.findByTestId('accept-lot-regulations-btn')).toBeInTheDocument();
    otherLotRender.unmount();

    // Entering the already-accepted lot as another user requires that user's acceptance
    useUserStore.setState({ userId: 'other-user' });
    const otherUserRender = render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );
    expect(await screen.findByTestId('accept-lot-regulations-btn')).toBeInTheDocument();
    otherUserRender.unmount();
  });

  it('allows user to configure date & time directly in Step 1 (Xem lại) and splits vehicles into regular/EV', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Date/Time picker is editable right in Step 1
    expect(screen.getByText('Thời gian đặt chỗ')).toBeInTheDocument();
    expect(screen.getByText('Thời gian bắt đầu')).toBeInTheDocument();
    expect(screen.getByText('Thời gian kết thúc')).toBeInTheDocument();

    // Vehicles loaded and split into categories
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xe điện EV/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xe tiêu chuẩn/i })).toBeInTheDocument();
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('51K-999.99').length).toBeGreaterThanOrEqual(1);
    });

    // Switch vehicle
    fireEvent.click(screen.getAllByText('51K-999.99')[0]);

    // Adjust time using up button
    const incHourBtns = screen.getAllByRole('button', { name: /Tăng Giờ/i });
    fireEvent.click(incHourBtns[1]);

    expect(screen.getByText(/Thời lượng giữ chỗ dự kiến:/i)).toBeInTheDocument();
  });

  it('advances from Step 1 (Xem lại) to Step 2 (Thanh toán), shows countdown banner and allows going back to previous step', async () => {
    const createSpy = vi.mocked(bookingService.createBooking);
    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    } as any);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1: Wait for vehicle
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Agree to terms and click Tiếp tục
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    // Step 2: payment methods and booking summary
    await waitFor(() => {
      expect(screen.getByText(/Bạn muốn thanh toán thế nào\?/i)).toBeInTheDocument();
      expect(screen.getByText(/Tóm tắt đơn đặt chỗ/i)).toBeInTheDocument();
      expect(screen.getByText('VietQR')).toBeInTheDocument();
      expect(screen.getByTestId('payment-option-payos')).toBeInTheDocument();
      expect(screen.getByTestId('payment-option-wallet')).toBeInTheDocument();
      expect(screen.getByTestId('payment-option-vnpay')).toBeInTheDocument();
    });

    const priceDetailsButton = screen.getByRole('button', { name: /Mở chi tiết giá/i });
    expect(priceDetailsButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(priceDetailsButton);
    expect(priceDetailsButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('booking-hourly-tariff-note')).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
    expect(screen.getByTestId('booking-hourly-tariff-note')).toHaveTextContent(
      /1 giờ 30 phút tiếp theo \(tính tròn 2 giờ\):\s*20\.000 VND/
    );
    expect(screen.queryByText('Giá đỗ xe')).not.toBeInTheDocument();
    expect(screen.getAllByText('50.000 VND').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByTestId('stepper-step-1')).toBeInTheDocument();

    // Click submit VietQR button in right sidebar
    const proceedBtn = screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i });
    fireEvent.click(proceedBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      expect(payosSpy).toHaveBeenCalled();
    });
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ contactPhone: '0988123456' }),
      expect.any(String)
    );

    expect(screen.queryByText(/Thanh toán giữ chỗ qua cổng/i)).not.toBeInTheDocument();
  });

  it('allows going back to Step 1 via the review step in Step 2', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Bạn muốn thanh toán thế nào\?/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('stepper-step-1'));

    // Now back in Step 1
    await waitFor(() => {
      expect(screen.getByText('Thời gian đặt chỗ')).toBeInTheDocument();
    });
  });

  it('starts PayOS checkout directly from the selected payment method without opening another modal', async () => {
    const createSpy = vi.mocked(bookingService.createBooking);
    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    } as any);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=lot-outdoor&slotCode=I07']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Agree and advance to Step 2
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('payment-option-payos')).toBeInTheDocument();
    });

    // Select PayOS (VietQR) option
    fireEvent.click(screen.getByTestId('payment-option-payos'));

    const proceedPayosBtn = screen.getByRole('button', {
      name: /Thanh toán & Hiển thị mã QR/i,
    });
    fireEvent.click(proceedPayosBtn);

    await waitFor(() => {
      expect(payosSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 75000,
          orderReferenceId: expect.any(String),
          returnUrl: expect.stringContaining('/payment/payos-return'),
          cancelUrl: expect.stringContaining('/payment/payos-return?status=CANCELLED'),
        })
      );
    });
    expect(screen.queryByTestId('payos-redirect-button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Thanh toán giữ chỗ qua cổng/i)).not.toBeInTheDocument();

    fireEvent.click(proceedPayosBtn);
    await waitFor(() => {
      expect(payosSpy).toHaveBeenCalledTimes(2);
    });
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it.each(['PLATE_TIME_CONFLICT', 'ACTIVE_RESERVATION_EXISTS'])('cancels the conflicting booking before retrying checkout for %s', async (code) => {
    const conflictData = {
      reservationId: 'old-booking-1',
      reservationCode: 'RES-OLD',
      parkingLotName: 'Bãi xe cũ',
      slotCode: 'A-01',
      plateNumber: '51H-888.88',
      status: 'Confirmed',
      startTime: '2026-11-18T02:00:00Z',
      endTime: '2026-11-18T05:00:00Z',
      canCancel: true,
      refundPercent: 100,
      cancelNote: 'Huỷ bây giờ được hoàn 100% vào ví.',
    };
    const createSpy = vi.mocked(bookingService.createBooking).mockRejectedValueOnce(
      new ApiError('Xe đã có lượt đặt trùng giờ.', 409, undefined, code, undefined, conflictData)
    );
    const cancelSpy = vi.mocked(bookingService.cancelBooking);
    const cancelImplementation = cancelSpy.getMockImplementation()!;
    let finishCancel!: () => void;
    const cancellation = new Promise<void>((resolve) => { finishCancel = resolve; });
    cancelSpy.mockImplementationOnce(async (id) => {
      await cancellation;
      return cancelImplementation(id);
    });
    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    });

    render(
      <MemoryRouter initialEntries={['/booking?lotId=lot-outdoor&slotCode=I07']}>
        <BookingPage />
      </MemoryRouter>
    );
    await screen.findAllByText('51H-888.88');
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    fireEvent.click(screen.getByTestId('payment-option-payos'));
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

    expect(await screen.findByRole('dialog', { name: 'Xe đã có lượt đặt trùng giờ' })).toHaveTextContent('RES-OLD');
    expect(payosSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ vé cũ và đặt vé này' }));
    expect(cancelSpy).toHaveBeenCalledExactlyOnceWith('old-booking-1');
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Đang huỷ…' })).toBeDisabled();

    await act(async () => { finishCancel(); });

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
    expect(createSpy.mock.calls[1]).toEqual(createSpy.mock.calls[0]);
    expect(payosSpy).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Xe đã có lượt đặt trùng giờ' })).not.toBeInTheDocument();
  });

  it('starts VNPay checkout directly from the selected payment method', async () => {
    const vnpaySpy = vi.spyOn(paymentService, 'createVnpayPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết VNPay.',
    } as any);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=lot-outdoor&slotCode=I07']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    fireEvent.click(screen.getByTestId('payment-option-vnpay'));
    fireEvent.click(screen.getByRole('button', { name: /Tạo đặt chỗ & Thanh toán qua VNPay/i }));

    await waitFor(() => {
      expect(vnpaySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 75000,
          orderReferenceId: expect.any(String),
          returnUrl: expect.stringContaining('/payment/vnpay-return'),
        })
      );
    });
    expect(screen.queryByText(/Thanh toán giữ chỗ qua cổng/i)).not.toBeInTheDocument();
  });

  it('keeps the parking slot type and displayed fee when selecting an EV vehicle for a standard slot', async () => {
    const createSpy = vi.mocked(bookingService.createBooking);
    vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    } as any);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&slotType=standard']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51K-999.99').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getAllByText('51K-999.99')[0]);
    expect(screen.getByText('A-01')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    expect(screen.getByText(/\(1x\) Ô tiêu chuẩn A-01/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ slotType: 'standard' }),
        expect.any(String)
      );
    });
  });

  it('shows warning when user chooses regular vehicle type on EV zone', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotType=ev&slotCode=EV-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1: User has 51H-888.88 (gasoline) and 51K-999.99 (EV)
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Select regular vehicle (51H-888.88)
    const regularVehicleCard = screen.getAllByText('51H-888.88')[0].closest('div');
    if (regularVehicleCard) fireEvent.click(regularVehicleCard);

    // Warning is displayed and blocks user from moving to next step
    await waitFor(() => {
      expect(screen.getByTestId('ev-zone-warning')).toBeInTheDocument();
      expect(screen.getByText(/Cảnh báo: Ô đỗ thuộc khu vực sạc xe điện \(EV Zone\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    });

    // Switch to EV vehicle (51K-999.99)
    const evVehicleCard = screen.getAllByText('51K-999.99')[0].closest('div');
    if (evVehicleCard) fireEvent.click(evVehicleCard);

    // Agree and verify proceed button enabled
    await waitFor(() => {
      expect(screen.queryByTestId('ev-zone-warning')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
    });
  });

  it('allows choosing monthly subscription option and calculates 1 month reservation with monthly fee', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Thuê bao tháng \(1 tháng\)/i)).toBeInTheDocument();
    });

    // Switch to monthly subscription in Step 1
    fireEvent.click(screen.getByText(/Thuê bao tháng \(1 tháng\)/i));

    // Verify 1 month duration text and fixed 30-day badge appear
    await waitFor(() => {
      expect(screen.getByText(/Bảo lưu cố định 30 ngày \(24\/7\)/i)).toBeInTheDocument();
      expect(screen.getAllByText(/1\.600\.000/i).length).toBeGreaterThanOrEqual(1);
    });

    // Advance to Step 2
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    // Step 2 shows monthly subscription summary in sidebar
    await waitFor(() => {
      expect(screen.getByText(/Tóm tắt đơn đặt chỗ/i)).toBeInTheDocument();
      expect(screen.getAllByText(/1 tháng \(30 ngày\)/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('remembers end time when switching back and forth between monthly subscription and hourly booking', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // In Step 1, initially on hourly booking with start 09:00 and end 12:00
    await waitFor(() => {
      expect(screen.getByText('Thời gian kết thúc')).toBeInTheDocument();
    });

    // Verify no error initially
    expect(screen.queryByText(/không hợp lệ: nhỏ hơn giờ bắt đầu/i)).not.toBeInTheDocument();

    // Switch to monthly subscription
    fireEvent.click(screen.getByText(/Thuê bao tháng \(1 tháng\)/i));
    await waitFor(() => {
      expect(screen.getByText(/Thời gian kết thúc thuê bao \(1 tháng\):/i)).toBeInTheDocument();
    });

    // Switch back to hourly booking
    fireEvent.click(screen.getByText(/Theo giờ \/ Rời bãi dự kiến/i));
    await waitFor(() => {
      expect(screen.getByText('Thời gian kết thúc')).toBeInTheDocument();
    });

    // Verify end time was remembered (12:00) and did not match start time (09:00), causing no validation error
    expect(screen.queryByText(/không hợp lệ: nhỏ hơn giờ bắt đầu/i)).not.toBeInTheDocument();

    // Verify estimated duration is still ~3 hours
    expect(screen.getAllByText(/3 giờ/i).length).toBeGreaterThanOrEqual(1);
  });

  it('starts the selected payment method without opening a second payment modal', async () => {
    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    } as any);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1 -> Step 2
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

    // Step 2 -> Submit PayOS / VietQR
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

    await waitFor(() => {
      expect(payosSpy).toHaveBeenCalled();
    });
    expect(screen.queryByText(/Thanh toán giữ chỗ qua cổng/i)).not.toBeInTheDocument();
  });

  it('displays cancelled bookings with status Đã hủy and hides payment buttons on BookingsPage', async () => {
    const booking = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-99',
      vehicleId: 'veh-test-01',
      licensePlate: '51H-888.88',
      contactPhone: '0988123456',
      date: '2026-11-04',
      startTime: '09:00',
      endTime: '12:00',
    });

    await bookingService.cancelBooking(booking.id);

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <Routes>
          <Route path="/bookings" element={<BookingsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(booking.bookingCode)).toBeInTheDocument();
      expect(screen.getAllByText('Đã hủy').length).toBeGreaterThanOrEqual(2);
    });

    expect(screen.queryByRole('button', { name: /Thanh toán VNPay/i })).not.toBeInTheDocument();
  });

  it('redirects /booking?tab=history to /bookings for backward compatibility', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?tab=history']}>
        <Routes>
          <Route path="/booking" element={<BookingPage />} />
          <Route path="/bookings" element={<div data-testid="bookings-redirected">Bookings Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('bookings-redirected')).toBeInTheDocument();
  });

  it('redirects direct access to /booking without lotId or resume back to /find', async () => {
    render(
      <MemoryRouter initialEntries={['/booking']}>
        <Routes>
          <Route path="/booking" element={<BookingPage />} />
          <Route path="/find" element={<div data-testid="find-redirected">Find Parking</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('find-redirected')).toBeInTheDocument();
  });

  it('shows random slot assignment instead of a fake A-01 when slotCode is omitted', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Bãi xe nhiều tầng A/i).length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Ô ngẫu nhiên')).toBeInTheDocument();
    expect(screen.getByText('Hệ thống tự phân ô phù hợp khi xác nhận')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^\[Chọn ô\]$/i })).toBeInTheDocument();
    expect(screen.queryByText('A-01')).not.toBeInTheDocument();
  });

  it('shows exit confirmation dialog when leaving Step 2 with an active held reservation', async () => {
    mockBookings = [{
      id: 'pending-hold-1',
      bookingCode: 'RES-HOLD-01',
      lotId: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      floorName: 'Tầng G',
      slotCode: 'A-01',
      slotType: 'standard',
      licensePlate: '51H-888.88',
      vehicleModel: 'Mercedes-Benz C200',
      startDate: '2026-11-13',
      endDate: '2026-11-13',
      startTime: '09:00',
      endTime: '12:00',
      totalFee: 120000,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      remainingSeconds: 600,
    }];

    render(
      <MemoryRouter initialEntries={['/booking?resume=pending-hold-1']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Quay lại bãi xe/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Đơn đặt chỗ đang được giữ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ở lại thanh toán/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thoát, xem đơn của tôi/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy đơn đặt chỗ/i })).toBeInTheDocument();
  });

  it('initializes schedule from URL query params and preserves them when clicking [Đổi]', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    const targetDate = `${yyyy}-${mm}-${dd}`;

    vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([]);
    mockNavigate.mockClear();

    render(
      <MemoryRouter
        initialEntries={[
          `/booking?lotId=bai-xe-nguyen-hue&lotRouteId=lot-central&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=10:00&endDate=${targetDate}&endTime=12:00`,
        ]}
      >
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getAllByText(/Từ 10:00/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Trước 12:00/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTestId('btn-change-slot'));
    expect(mockNavigate).toHaveBeenCalledWith(
      `/lots/lot-central?view=2d&slot=A-01&floor=0&startDate=${targetDate}&startTime=10%3A00&endDate=${targetDate}&endTime=12%3A00`
    );
  });

  it('shows booked schedules, conflict warning, and allows switching to a free replacement slot', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    const targetDate = `${yyyy}-${mm}-${dd}`;

    const bookedStartIso = new Date(`${targetDate}T09:30:00`).toISOString();
    const bookedEndIso = new Date(`${targetDate}T11:30:00`).toISOString();

    vi.spyOn(bookingService, 'getSlotSchedules').mockResolvedValue([
      {
        slotCode: 'A-01',
        normalizedSlotCode: 'A01',
        startTime: bookedStartIso,
        endTime: bookedEndIso,
        startDate: targetDate,
        startTimeLocal: '09:30',
        endDate: targetDate,
        endTimeLocal: '11:30',
      },
    ]);
    vi.spyOn(bookingService, 'getAvailability').mockResolvedValue([
      {
        id: 'slot-a02',
        slotCode: 'A-02',
        floorNumber: 0,
        zoneName: 'Zone A',
        slotType: 'standard',
      },
    ]);

    render(
      <MemoryRouter
        initialEntries={[
          `/booking?lotId=bai-xe-nguyen-hue&lotRouteId=lot-central&slotCode=A-01&floor=0&startDate=${targetDate}&startTime=10:00&endDate=${targetDate}&endTime=12:00`,
        ]}
      >
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('booking-slot-schedule-box')).toBeInTheDocument();
    });

    expect(screen.getByText('09:30 – 11:30')).toBeInTheDocument();
    expect(screen.getByText(/Khung giờ bạn chọn bị trùng với lịch đã đặt/i)).toBeInTheDocument();

    // Proceed button is blocked while slot conflicts
    const continueBtn = screen.getByRole('button', { name: /^Tiếp tục$/i });
    expect(continueBtn).toBeDisabled();

    // Wait for alternative slot chip to load and click it
    const altChip = await screen.findByRole('button', { name: /A-02 \(Zone A\)/i });
    fireEvent.click(altChip);

    await waitFor(() => {
      expect(screen.getByText('Chưa có lịch đặt trùng trong ngày')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).not.toBeDisabled();
    });
  });
});
