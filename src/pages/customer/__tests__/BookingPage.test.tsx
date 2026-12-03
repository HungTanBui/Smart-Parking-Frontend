import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useWalletStore } from '@/stores/useWalletStore';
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

import BookingPage from '../BookingPage';
import BookingsPage from '../BookingsPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import type { CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';
import { toast } from 'sonner';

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
    // Policy API offline by default: the page shows the SPACEIN fallback and never blocks.
    vi.spyOn(parkingPolicyService, 'getLotPolicy').mockRejectedValue(new Error('policy API offline'));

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
        totalFee: 50000,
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
          amount: 50000,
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
  });

  it('uses the profile phone in local format, links to /profile, and does not block booking when phone is missing', async () => {
    useUserStore.setState({ phoneNumber: '+84988123456' });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    const card = screen.getByTestId('verified-profile-contact-card');
    expect(within(card).getByText('0988123456')).toBeInTheDocument();
    expect(within(card).queryByText(/\+84/)).not.toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Cập nhật hồ sơ/i })).toHaveAttribute('href', '/profile');

    act(() => useUserStore.setState({ phoneNumber: '0901234567' }));
    expect(within(card).getByText('0901234567')).toBeInTheDocument();

    unmount();
    act(() => useUserStore.setState({ phoneNumber: null }));
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByTestId('missing-profile-contact-notice')).toBeInTheDocument();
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
      expect(screen.getAllByText(/Thời gian bắt đầu đã qua/i).length).toBeGreaterThanOrEqual(1);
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
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 10, 0));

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
      expect(screen.getByRole('button', { name: /Xe điện \(1\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xe xăng \(1\)/i })).toBeInTheDocument();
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
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 10, 0));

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

    expect(screen.queryByText(/Mã đặt chỗ sẽ được cấp khi bắt đầu thanh toán/i)).not.toBeInTheDocument();
    expect(document.getElementById('booking-payment-price-details')).not.toHaveClass('hidden');
    expect(screen.getByText('Chi tiết thanh toán')).toBeInTheDocument();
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
          amount: 50000,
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

  it('applies an eligible account voucher and passes the discounted amount to payment checkout', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 10, 0));

    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: false,
      message: 'Không thể tạo liên kết PayOS.',
    } as any);
    // A voucher the account really holds (sample codes are no longer offered – real data only, Khôi 28/11)
    useWalletStore.setState({
      vouchers: [{
        id: 'v1', code: 'SPACEIN20K', title: 'Giảm 20.000 ₫', description: '', discountAmount: 20000, minOrderAmount: 40000,
        pointsCost: 200, status: 'available', expiresAt: '2026-12-31T00:00:00Z', createdAt: '2026-11-01T00:00:00Z',
      }],
      fetchVouchers: async () => undefined,
    } as never);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('booking-voucher-section')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Chọn voucher/i }));
    const dialog = screen.getByRole('dialog', { name: /Chọn voucher ưu đãi/i });
    const applyBtns = within(dialog).getAllByRole('button', { name: /^Áp dụng$/i });
    fireEvent.click(applyBtns[1]); // First item in dialog after form submit is SPACEIN20K

    await waitFor(() => {
      expect(screen.getAllByText('30.000 VND').length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));
    await waitFor(() => {
      expect(payosSpy).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 30000 })
      );
    });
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
          amount: 50000,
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
    // The slot line lives in the Step 2 summary; Step 1 only shows the slot code.
    expect(await screen.findByText(/\(1x\) Ô tiêu chuẩn A-01/)).toBeInTheDocument();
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

  it('omits the monthly pass promotional banner to keep hourly checkout focused', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotId=slot-selected']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Thời gian kết thúc')).toBeInTheDocument();
    expect(screen.queryByTestId('monthly-subscription-promo-banner')).not.toBeInTheDocument();
  });

  it('sets the end time with one tap and blocks hourly stays longer than 7 days', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByRole('group', { name: /Chọn nhanh thời gian gửi xe/ })).toBeInTheDocument());

    const startDate = (screen.getByLabelText('Ngày đặt chỗ - Thời gian bắt đầu') as HTMLInputElement).value;
    const startHour = (screen.getAllByLabelText('Giờ')[0] as HTMLInputElement).value;
    const startMinute = (screen.getAllByLabelText('Phút')[0] as HTMLInputElement).value;
    const endHour = () => (screen.getAllByLabelText('Giờ')[1] as HTMLInputElement).value;
    const endMinute = () => (screen.getAllByLabelText('Phút')[1] as HTMLInputElement).value;

    fireEvent.click(screen.getByRole('button', { name: '+1 tuần' }));
    expect(screen.getByRole('button', { name: '+1 tuần' })).toHaveAttribute('aria-pressed', 'true');
    expect([endHour(), endMinute()]).toEqual([startHour, startMinute]);
    expect(screen.queryByText(/tối đa 7 ngày/)).not.toBeInTheDocument();

    // One day past the week: the end-date field moves a day further.
    const endDateInput = screen.getByLabelText('Ngày đặt chỗ - Thời gian kết thúc') as HTMLInputElement;
    const tooLate = new Date(`${startDate}T00:00:00`);
    tooLate.setDate(tooLate.getDate() + 8);
    const tooLateStr = `${tooLate.getFullYear()}-${String(tooLate.getMonth() + 1).padStart(2, '0')}-${String(tooLate.getDate()).padStart(2, '0')}`;
    fireEvent.change(endDateInput, { target: { value: tooLateStr } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/tối đa 7 ngày/);
    expect(within(alert).queryByRole('button', { name: /ngày sau/ })).not.toBeInTheDocument();
    expect(within(alert).queryByRole('button', { name: /giờ bắt đầu \+1h/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '+2 giờ' }));
    await waitFor(() => expect(screen.queryByText(/tối đa 7 ngày/)).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: '+2 giờ' })).toHaveAttribute('aria-pressed', 'true');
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

  describe('lot parking policy consent', () => {
    const lotPolicy = (overrides: Partial<CustomerLotPolicy> = {}): CustomerLotPolicy => ({
      policyVersionId: 'policy-v2',
      lotId: 'lot-guid-1',
      isDefault: false,
      versionNumber: 2,
      title: 'Nội quy bãi A',
      clauses: [
        { title: 'Giờ mở cửa', body: 'Mở cửa **6:00 – 22:00**.' },
        { title: 'Hàng cấm', body: 'Không mang chất cháy nổ.' },
        { title: 'Phí', body: 'Theo bảng giá.' },
      ],
      publishedAt: '2026-11-15T03:00:00Z',
      accepted: false,
      acceptedAt: null,
      ...overrides,
    });

    const CONSENT_LABEL = 'Tôi đã đọc và đồng ý chính sách bãi đỗ';
    const CONSENT_HINT = 'Vui lòng đồng ý chính sách bãi đỗ để tiếp tục';

    const renderBooking = async () => {
      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&lotName=B%C3%A3i%20A']}>
          <BookingPage />
        </MemoryRouter>
      );
      await waitFor(() => {
        expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
      });
    };

    it('blocks Tiếp tục until the customer ticks the policy, then records consent and opens step 2', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());
      const acceptSpy = vi
        .spyOn(parkingPolicyService, 'acceptLotPolicy')
        .mockResolvedValue({ policyVersionId: 'policy-v2', accepted: true, acceptedAt: '2026-11-17T02:00:00Z' });

      await renderBooking();

      const checkbox = await screen.findByLabelText(CONSENT_LABEL);
      expect(checkbox).not.toBeChecked();
      expect(screen.getByText('Phiên bản 2')).toBeInTheDocument();
      expect(screen.getByText(CONSENT_HINT)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
      expect(screen.getByTestId('stepper-step-2')).toBeDisabled();
      // The important-notes box shows the first clauses of the lot's own policy
      expect(screen.getByText('6:00 – 22:00').tagName).toBe('STRONG');

      fireEvent.click(checkbox);
      expect(screen.queryByText(CONSENT_HINT)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(acceptSpy).toHaveBeenCalledWith('bai-xe-nguyen-hue', 'policy-v2');
    });

    // Review 22/11: the mobile bar used to open step 2 without recording consent on the server.
    it('records consent from the mobile Tiếp tục button too', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());
      const acceptSpy = vi
        .spyOn(parkingPolicyService, 'acceptLotPolicy')
        .mockResolvedValue({ policyVersionId: 'policy-v2', accepted: true, acceptedAt: '2026-11-17T02:00:00Z' });

      await renderBooking();

      fireEvent.click(await screen.findByLabelText(CONSENT_LABEL));
      await waitFor(() => expect(screen.getByTestId('mobile-checkout-next-btn')).toBeEnabled());
      fireEvent.click(screen.getByTestId('mobile-checkout-next-btn'));

      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(acceptSpy).toHaveBeenCalledWith('bai-xe-nguyen-hue', 'policy-v2');
    });

    it('ticks the box from the policy dialog and titles it with the lot name', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());

      await renderBooking();
      await screen.findByLabelText(CONSENT_LABEL);
      fireEvent.click(screen.getByRole('button', { name: /Đọc tất cả/i }));

      expect(screen.getByText('Quy định bãi đỗ xe – Bãi A')).toBeInTheDocument();
      expect(screen.getByText(/3 điều khoản bắt buộc/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^Đồng ý$/i }));

      expect(screen.queryByText(/3 điều khoản bắt buộc/i)).not.toBeInTheDocument();
      expect(screen.getByLabelText(CONSENT_LABEL)).toBeChecked();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
    });

    it('opens the policy dialog from "Đọc chính sách" in the consent frame without ticking the box', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());

      await renderBooking();
      const checkbox = await screen.findByLabelText(CONSENT_LABEL);
      expect(checkbox).toHaveAccessibleDescription('Bắt buộc trước khi đặt chỗ lần đầu tại bãi này. Đọc chính sách');
      fireEvent.click(screen.getByRole('button', { name: 'Đọc chính sách' }));

      expect(screen.getByRole('dialog', { name: 'Quy định bãi đỗ xe – Bãi A' })).toBeInTheDocument();
      expect(screen.getByLabelText(CONSENT_LABEL)).not.toBeChecked();
      expect(screen.getByText(CONSENT_HINT)).toBeInTheDocument();
    });

    it('hides the checkbox once the policy was accepted and shows the date in Vietnam time', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(
        lotPolicy({ accepted: true, acceptedAt: '2026-11-16T18:30:00Z' })
      );
      const acceptSpy = vi.spyOn(parkingPolicyService, 'acceptLotPolicy');

      await renderBooking();

      expect(await screen.findByText('Bạn đã đồng ý chính sách này ngày 17/11/2026')).toBeInTheDocument();
      expect(screen.queryByLabelText(CONSENT_LABEL)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(acceptSpy).not.toHaveBeenCalled();
    });

    it('stays on step 1, reloads the policy and unticks the box on POLICY_VERSION_OUTDATED', async () => {
      const getSpy = vi
        .spyOn(parkingPolicyService, 'getLotPolicy')
        .mockResolvedValueOnce(lotPolicy())
        .mockResolvedValue(lotPolicy({ policyVersionId: 'policy-v3', versionNumber: 3 }));
      vi.spyOn(parkingPolicyService, 'acceptLotPolicy').mockRejectedValue(
        new ApiError(
          'Chính sách bãi đỗ vừa được cập nhật. Vui lòng đọc lại và đồng ý phiên bản mới.',
          400,
          undefined,
          'POLICY_VERSION_OUTDATED'
        )
      );
      const toastSpy = vi.spyOn(toast, 'error');

      await renderBooking();
      fireEvent.click(await screen.findByLabelText(CONSENT_LABEL));
      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

      await waitFor(() => {
        expect(toastSpy).toHaveBeenCalledWith('Chính sách bãi đỗ vừa được cập nhật. Vui lòng đọc lại và đồng ý phiên bản mới.');
        expect(getSpy).toHaveBeenCalledTimes(2);
      });
      expect(screen.getByLabelText(CONSENT_LABEL)).not.toBeChecked();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
      expect(screen.queryByText('Bạn muốn thanh toán thế nào?')).not.toBeInTheDocument();
    });

    it('does not block the customer when the policy cannot be loaded (SPACEIN fallback)', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockRejectedValue(new Error('offline'));
      const acceptSpy = vi.spyOn(parkingPolicyService, 'acceptLotPolicy');

      await renderBooking();

      expect(screen.queryByLabelText(CONSENT_LABEL)).not.toBeInTheDocument();
      expect(screen.getAllByText(/dưới 5 km\/h/i).length).toBeGreaterThanOrEqual(1);
      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(acceptSpy).not.toHaveBeenCalled();
    });

    it('locks Tiếp tục and the step 2 stepper while the policy is still loading', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockReturnValue(new Promise<CustomerLotPolicy>(() => {}));

      await renderBooking();

      expect(screen.getByText('Đang tải chính sách…')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
      expect(screen.getByTestId('stepper-step-2')).toBeDisabled();
      fireEvent.click(screen.getByTestId('stepper-step-2'));
      expect(screen.queryByText('Bạn muốn thanh toán thế nào?')).not.toBeInTheDocument();
    });

    it('stays on step 1 with a toast when recording consent fails for another reason', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());
      vi.spyOn(parkingPolicyService, 'acceptLotPolicy').mockRejectedValue(new ApiError('Lỗi máy chủ (500)', 500));
      const toastSpy = vi.spyOn(toast, 'error');

      await renderBooking();
      fireEvent.click(await screen.findByLabelText(CONSENT_LABEL));
      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));

      await waitFor(() => expect(toastSpy).toHaveBeenCalledWith('Lỗi máy chủ (500)'));
      expect(screen.queryByText('Bạn muốn thanh toán thế nào?')).not.toBeInTheDocument();
      // The tick is kept so the customer can simply retry
      expect(screen.getByLabelText(CONSENT_LABEL)).toBeChecked();
    });

    it('records consent too when moving on with the step 2 stepper', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());
      const acceptSpy = vi
        .spyOn(parkingPolicyService, 'acceptLotPolicy')
        .mockResolvedValue({ policyVersionId: 'policy-v2', accepted: true, acceptedAt: '2026-11-17T02:00:00Z' });

      await renderBooking();
      fireEvent.click(await screen.findByLabelText(CONSENT_LABEL));
      fireEvent.click(screen.getByTestId('stepper-step-2'));

      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(acceptSpy).toHaveBeenCalledWith('bai-xe-nguyen-hue', 'policy-v2');
    });

    it('closes the policy dialog with Esc and focuses its main button when it opens', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());

      await renderBooking();
      await screen.findByLabelText(CONSENT_LABEL);
      fireEvent.click(screen.getByRole('button', { name: /Đọc tất cả/i }));

      const dialog = screen.getByRole('dialog', { name: 'Quy định bãi đỗ xe – Bãi A' });
      expect(within(dialog).getByRole('button', { name: /^Đồng ý$/i })).toHaveFocus();
      // The shared AccessibleDialog listens on the dialog itself (where focus is), not on the document.
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Quy định bãi đỗ xe – Bãi A' })).not.toBeInTheDocument();
      expect(screen.getByLabelText(CONSENT_LABEL)).not.toBeChecked();
    });

    it('still resumes a pending booking in step 2 at a lot whose policy is not accepted yet', async () => {
      vi.spyOn(parkingPolicyService, 'getLotPolicy').mockResolvedValue(lotPolicy());
      const acceptSpy = vi.spyOn(parkingPolicyService, 'acceptLotPolicy');
      mockBookings = [{
        id: 'pending-booking-2',
        bookingCode: 'RES-20261117-000001',
        lotId: 'bai-xe-nguyen-hue',
        lotName: 'Bãi A',
        floorName: 'Tầng G',
        slotCode: 'A-01',
        slotType: 'standard',
        licensePlate: '51H-888.88',
        vehicleModel: 'Mercedes-Benz C200',
        startDate: '2026-11-17',
        endDate: '2026-11-17',
        startTime: '09:00',
        endTime: '12:00',
        totalFee: 120000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        remainingSeconds: 600,
      }];

      render(
        <MemoryRouter initialEntries={['/booking?resume=pending-booking-2']}>
          <BookingPage />
        </MemoryRouter>
      );

      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      expect(screen.getByText('RES-20261117-000001')).toBeInTheDocument();
      expect(acceptSpy).not.toHaveBeenCalled();
      expect(bookingService.createBooking).not.toHaveBeenCalled();
    });

    it('returns to step 1 and asks again when creating the booking fails with POLICY_NOT_ACCEPTED', async () => {
      const getSpy = vi
        .spyOn(parkingPolicyService, 'getLotPolicy')
        .mockResolvedValueOnce(lotPolicy({ accepted: true, acceptedAt: '2026-11-16T18:30:00Z' }))
        .mockResolvedValue(lotPolicy());
      vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({ success: false, message: 'x' } as any);
      vi.mocked(bookingService.createBooking).mockRejectedValueOnce(
        new ApiError('Vui lòng đọc và đồng ý chính sách bãi đỗ trước khi đặt chỗ.', 400, undefined, 'POLICY_NOT_ACCEPTED')
      );
      const toastSpy = vi.spyOn(toast, 'error');

      await renderBooking();
      await screen.findByText(/Bạn đã đồng ý chính sách này/);
      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

      await waitFor(() => {
        expect(toastSpy).toHaveBeenCalledWith('Vui lòng đọc và đồng ý chính sách bãi đỗ trước khi đặt chỗ.');
      });
      expect(await screen.findByLabelText(CONSENT_LABEL)).not.toBeChecked();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
      expect(getSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('Hybrid Vehicle Dual Privileges (EV + Standard Slots)', () => {
    const hybridVehicle = {
      id: 'veh-hybrid-01',
      vehicleCode: 'veh-hyb',
      licensePlate: '51G-777.77',
      normalizedPlate: '51G77777',
      provinceCode: '51',
      provinceName: 'TP. Hồ Chí Minh',
      vehicleType: 'Car',
      brand: 'Toyota',
      model: 'Corolla Cross',
      nickname: 'Toyota Corolla Cross',
      color: 'Bạc',
      type: 'hybrid' as const,
      typeLabel: 'Hybrid',
      isPrimary: false,
      isShared: false,
      accessRole: 'Owner',
      autoPayment: true,
    };

    beforeEach(() => {
      mockVehiclesResponse = {
        status: 200,
        success: true,
        vehicles: [...mockVehicles, hybridVehicle] as any,
      };
    });

    it('allows Hybrid vehicle on EV charging slot without warning and passes vehicleEngineType=hybrid', async () => {
      const createSpy = vi.mocked(bookingService.createBooking);
      vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
        success: false,
        message: 'Không thể tạo liên kết PayOS.',
      } as any);

      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotType=ev&slotCode=EV-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('51G-777.77')).toBeInTheDocument();
      });

      // Gas-only default vehicle triggers warning; Hybrid clears it
      expect(screen.getByTestId('ev-zone-warning')).toBeInTheDocument();
      fireEvent.click(screen.getByText('51G-777.77'));

      await waitFor(() => {
        expect(screen.queryByTestId('ev-zone-warning')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeEnabled();
      });

      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            slotType: 'ev',
            licensePlate: '51G-777.77',
            isEvVehicle: true,
            vehicleEngineType: 'hybrid',
          }),
          expect.any(String)
        );
      });
    });

    it('separates Gas, Electric, and Hybrid into dedicated groups and filter tabs without duplicating in All tab', async () => {
      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotType=standard&slotCode=A-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Tất cả \(3\)/i })).toBeInTheDocument();
      });

      expect(screen.getByRole('button', { name: /Xe xăng \(1\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xe điện \(1\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Hybrid \(1\)/i })).toBeInTheDocument();

      // In 'All', each vehicle appears only once
      expect(screen.getAllByText('51G-777.77')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: /Xe xăng \(1\)/i }));
      expect(screen.getByText('51H-888.88')).toBeInTheDocument();
      expect(screen.queryByText('51G-777.77')).not.toBeInTheDocument();
      expect(screen.queryByText('51K-999.99')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Xe điện \(1\)/i }));
      expect(screen.getByText('51K-999.99')).toBeInTheDocument();
      expect(screen.queryByText('51G-777.77')).not.toBeInTheDocument();
      expect(screen.queryByText('51H-888.88')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Hybrid \(1\)/i }));
      expect(screen.getByText('51G-777.77')).toBeInTheDocument();
      expect(screen.queryByText('51K-999.99')).not.toBeInTheDocument();
      expect(screen.queryByText('51H-888.88')).not.toBeInTheDocument();
    });
  });

  describe('account-scoped drafts and logout reset', () => {
    it('isolates drafts between accounts, purges legacy unowned drafts, and resets open form on logout', async () => {
      sessionStorage.setItem(
        'spacein_booking_draft_bai-xe-nguyen-hue_a-01',
        JSON.stringify({
          contactLastName: 'LEGACY',
          contactFirstName: 'USER',
          contactEmail: 'legacy@example.com',
          contactPhone: '0900000000',
          savedAt: Date.now(),
        })
      );

      act(() => {
        useUserStore.setState({
          isLoggedIn: true,
          role: 'user',
          userId: 'user-a',
          email: 'a@example.com',
          fullName: 'Nguyen Van A',
          userName: 'Nguyen Van A',
          phoneNumber: '0911111111',
        });
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      const card = screen.getByTestId('verified-profile-contact-card');
      expect(within(card).getByText('a@example.com')).toBeInTheDocument();
      expect(within(card).getByText('Nguyen Van A')).toBeInTheDocument();
      expect(sessionStorage.getItem('spacein_booking_draft_bai-xe-nguyen-hue_a-01')).toBeNull();

      // Logging out while mounted immediately clears verified profile contact display and all drafts.
      act(() => {
        useUserStore.getState().logout({ remote: false });
      });

      expect(within(card).queryByText('a@example.com')).not.toBeInTheDocument();
      expect(within(card).queryByText('Nguyen Van A')).not.toBeInTheDocument();

      // Account B opening the same lot and slot sees only Account B's verified profile, never Account A's info.
      unmount();
      act(() => {
        useUserStore.setState({
          isLoggedIn: true,
          role: 'user',
          userId: 'user-b',
          email: 'b@example.com',
          fullName: 'Le Thi B',
          userName: 'Le Thi B',
          phoneNumber: '0922222222',
        });
      });

      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      const cardB = screen.getByTestId('verified-profile-contact-card');
      expect(within(cardB).getByText('b@example.com')).toBeInTheDocument();
      expect(within(cardB).getByText('Le Thi B')).toBeInTheDocument();
      expect(within(cardB).queryByText('a@example.com')).not.toBeInTheDocument();
    });
  });

  describe('Wave 3 Item 11 (monthly pricing fail-closed, promo honesty & facility address)', () => {
    it('fails closed on monthly pricing error and removes fabricated 1.6M/40% promo numbers', async () => {
      vi.mocked(ParkingLotService.getCurrentPricing).mockRejectedValueOnce(new Error('Pricing down'));

      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&tab=monthly']}>
          <BookingPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getAllByText(/Chưa có báo giá/i).length).toBeGreaterThanOrEqual(1);
      });
      expect(screen.queryByText(/2\.880\.000/)).not.toBeInTheDocument();
      expect(screen.queryByText(/1\.280\.000/)).not.toBeInTheDocument();
      expect(screen.queryByText(/1\.600\.000/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeDisabled();
    });

    it('renders facility address from API when URL omits lotAddress and keeps checkout free of promo clutter', async () => {
      vi.mocked(ParkingLotService.getCurrentPricing).mockResolvedValueOnce({
        id: 'p-real',
        parkingLotId: '00000000-0000-0000-0000-000000000077',
        version: 1,
        effectiveFrom: '2026-11-01T00:00:00Z',
        hourlyPrice: 20000,
        overnightFee: 50000,
        graceMinutes: 15,
        roundingMinutes: 15,
        firstBlockMinutes: 90,
        firstBlockPrice: 50000,
        extendedBlockMinutes: 720,
        extendedBlockPrice: 75000,
        overnightStart: '22:00',
        overnightEnd: '06:00',
        monthlyFee: 2100000,
        maxDynamicMultiplier: 1.5,
      });
      vi.mocked(ParkingSpotService.getFacilityInfo).mockResolvedValueOnce({
        id: '00000000-0000-0000-0000-000000000077',
        name: 'Bãi xe Sandbox',
        code: 'SANDBOX-LOT',
        address: '99 Nguyễn Trãi, Thanh Xuân, Hà Nội',
        totalFloors: 1,
        totalCapacity: 50,
        availableSlots: 40,
        occupiedSlots: 5,
        reservedSlots: 5,
        maintenanceSlots: 0,
        width: 100,
        depth: 80,
        floorHeight: 3.5,
        floors: [],
      });

      render(
        <MemoryRouter initialEntries={['/booking?lotId=00000000-0000-0000-0000-000000000077&slotCode=A-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getAllByText('99 Nguyễn Trãi, Thanh Xuân, Hà Nội').length).toBeGreaterThanOrEqual(1);
      });
      expect(screen.queryByText(/332 Tô Hiến Thành/)).not.toBeInTheDocument();
      expect(screen.queryByTestId('monthly-subscription-promo-banner')).not.toBeInTheDocument();
    });
  });

  describe('Voucher breakdown visibility and resume flow', () => {
    it('always shows Step 2 price breakdown, removes placeholder code text, and renders borderless responsive back button', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 10, 12, 10, 0));
      // Checkout offers only vouchers the account holds, so the account needs SPACEIN20K
      useWalletStore.setState({
        vouchers: [{
          id: 'v1', code: 'SPACEIN20K', title: 'Giảm 20.000 ₫', description: '', discountAmount: 20000, minOrderAmount: 40000,
          pointsCost: 200, status: 'available', expiresAt: '2026-12-31T00:00:00Z', createdAt: '2026-11-01T00:00:00Z',
        }],
        fetchVouchers: async () => undefined,
      } as never);

      render(
        <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
          <BookingPage />
        </MemoryRouter>
      );

      const backBtn = screen.getByRole('button', { name: /Quay lại bãi xe/i });
      expect(backBtn.className).not.toMatch(/\bbg-|\bborder\b/);
      expect(backBtn).toHaveClass('text-[var(--text-main)]', 'font-medium');
      expect(backBtn.parentElement).toHaveClass('items-center');
      expect(within(backBtn).getByText('Quay lại bãi xe')).toHaveClass('hidden', 'sm:inline');

      await waitFor(() => {
        expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
      });

      fireEvent.click(screen.getByRole('button', { name: /^Tiếp tục$/i }));
      await waitFor(() => {
        expect(screen.getByTestId('booking-voucher-section')).toBeInTheDocument();
      });

      const detailsEl = document.getElementById('booking-payment-price-details')!;
      expect(detailsEl).not.toHaveClass('hidden');
      expect(screen.queryByText(/Mã đặt chỗ sẽ được cấp khi bắt đầu thanh toán/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Chọn voucher/i }));
      const dialog = screen.getByRole('dialog', { name: /Chọn voucher ưu đãi/i });
      const applyBtns = within(dialog).getAllByRole('button', { name: /^Áp dụng$/i });
      fireEvent.click(applyBtns[1]); // SPACEIN20K

      await waitFor(() => {
        expect(detailsEl).not.toHaveClass('hidden');
        expect(within(detailsEl).getByTestId('booking-subtotal-amount')).toHaveTextContent(/Tổng tiền:\s*50\.000 VND/);
        expect(within(detailsEl).getByTestId('booking-voucher-discount-row')).toHaveTextContent('-20.000 VND');
        expect(screen.getByText('Tổng tiền sau giảm giá')).toBeInTheDocument();
        expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('30.000 VND');
      });

      const tariffEl = within(detailsEl).getByTestId('booking-hourly-tariff-note');
      const subtotalEl = within(detailsEl).getByTestId('booking-subtotal-amount');
      const discountEl = within(detailsEl).getByTestId('booking-voucher-discount-row');
      const finalTotalEl = screen.getByTestId('booking-payment-total-amount');
      expect(tariffEl.compareDocumentPosition(subtotalEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(subtotalEl.compareDocumentPosition(discountEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(discountEl.compareDocumentPosition(finalTotalEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('resumes a discounted pending booking without false price increase or voucher rejection', async () => {
      const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
        success: false,
        message: 'PayOS tắt (test).',
      } as any);

      mockBookings = [{
        id: 'pending-voucher-1',
        bookingCode: 'RES-20261128-30000',
        lotId: 'bai-xe-nguyen-hue',
        lotName: 'Bãi xe nhiều tầng A',
        floorName: 'Tầng G',
        slotCode: 'A-01',
        slotType: 'standard',
        licensePlate: '51H-888.88',
        vehicleModel: 'Mercedes-Benz C200',
        startDate: '2026-11-28',
        endDate: '2026-11-28',
        startTime: '09:00',
        endTime: '12:00',
        originalFee: 50000,
        baseAmount: 50000,
        overnightAmount: 0,
        peakSurcharge: 0,
        voucherCode: 'SPACEIN20K',
        discountAmount: 20000,
        totalFee: 30000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        remainingSeconds: 600,
      }];

      render(
        <MemoryRouter initialEntries={['/booking?resume=pending-voucher-1']}>
          <BookingPage />
        </MemoryRouter>
      );

      expect(await screen.findByText('Bạn muốn thanh toán thế nào?')).toBeInTheDocument();
      // The lot id arrives with the resumed booking, so lot pricing loads after the first paint
      await waitFor(() => {
        expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('30.000 VND');
      });

      const detailsEl = document.getElementById('booking-payment-price-details')!;
      expect(detailsEl).not.toHaveClass('hidden');
      expect(within(detailsEl).getByTestId('booking-hourly-tariff-note')).toHaveTextContent(/90 phút đầu:\s*30\.000 VND/);
      expect(within(detailsEl).getByTestId('booking-subtotal-amount')).toHaveTextContent(/Tổng tiền:\s*50\.000 VND/);
      expect(within(detailsEl).getByTestId('booking-voucher-discount-row')).toHaveTextContent(
        /Ưu đãi voucher \(SPACEIN20K\):\s*-20\.000 VND/
      );
      expect(screen.getByText('Tổng tiền sau giảm giá')).toBeInTheDocument();
      expect(screen.getByTestId('booking-payment-total-amount')).toHaveTextContent('30.000 VND');

      const voucherSection = screen.getByTestId('booking-voucher-section');
      expect(within(voucherSection).getByText('Đang áp dụng SPACEIN20K')).toBeInTheDocument();
      expect(within(voucherSection).queryByText(/Đơn từ 40\.000/i)).not.toBeInTheDocument();
      expect(within(voucherSection).queryByRole('button', { name: /Chọn voucher|Đổi voucher|Bỏ chọn/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Thanh toán & Hiển thị mã QR/i }));

      await waitFor(() => {
        expect(payosSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 30000 }));
      });
      expect(screen.queryByTestId('booking-price-updated-note')).not.toBeInTheDocument();
      expect(bookingService.createBooking).not.toHaveBeenCalled();
    });
  });
});
