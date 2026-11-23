// BugRepro A11Y-01..A11Y-06 (+ stepper part of A11Y-07) for BookingPage.
// Each describe is RED today and turns GREEN when the owner fixes the product code.
//   A11Y-01 (Level A, release blocker) payment options are div onClick, not keyboard operable
//           -> BookingPage.tsx:2042 / 2107 / 2146 (Tran Dinh Quoc Hung)
//   A11Y-02 name/email inputs have no accessible name -> BookingPage.tsx:1645-1671 (Tran Dinh Quoc Hung)
//   A11Y-03 vehicle cards are div onClick -> BookingPage.tsx:871 (Tran Dinh Quoc Hung)
//   A11Y-04 focus drops to <body> after step change; PIN input has no aria-invalid
//           -> BookingPage.tsx:654 (step change, Quoc Hung), 2223-2231 (PIN, caoducphat)
//   A11Y-05 regulations modal: no role=dialog, no initial focus, Esc ignored -> BookingPage.tsx:2301 (Hau)
//   A11Y-06 wallet top-up modal: no role=dialog, focus not moved in -> TopupModal.tsx / BookingPage.tsx:2372 (Quoc Hung)
//   A11Y-07 (stepper) current step lacks aria-current -> BookingPage.tsx:1525 (Tran Dinh Quoc Hung)
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { BookingPage } from '../../BookingPage';
import { useWalletStore } from '@/stores/useWalletStore';
import { useUserStore } from '@/stores/useUserStore';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { walletService } from '@/services/api/wallet.service';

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
      hourlyPrice: 20000,
      overnightFee: 50000,
      graceMinutes: 15,
      monthlyFee: 1600000,
      overnightStart: '22:00',
      overnightEnd: '06:00',
    }),
  },
}));

const vehicle = (id: string, plate: string, isPrimary: boolean) => ({
  id,
  vehicleCode: id,
  licensePlate: plate,
  normalizedPlate: plate.replace(/\W/g, ''),
  provinceCode: '51',
  provinceName: 'TP. HCM',
  vehicleType: 'Car',
  brand: 'Mercedes-Benz',
  model: 'C200',
  nickname: 'Xe',
  color: 'Trang',
  type: 'gas/oil',
  typeLabel: 'Xang / Dau',
  isPrimary,
  isShared: false,
  accessRole: 'Owner',
  autoPayment: true,
});

const wallet = (over: Record<string, unknown> = {}) => ({
  id: 'wal-01',
  userId: 'usr-01',
  balance: 5_000_000,
  withdrawableBalance: 5_000_000,
  points: 0,
  tier: 'Gold',
  cardNumber: '8899',
  status: 'active',
  hasPin: true,
  hideBalance: false,
  lowBalanceThreshold: 50000,
  limits: { perTransaction: 5_000_000, perDay: 50_000_000 },
  createdAt: new Date().toISOString(),
  ...over,
});

const renderBooking = (url = '/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <BookingPage />
    </MemoryRouter>
  );

const goToPayment = async (url?: string) => {
  renderBooking(url);
  await waitFor(() => expect(screen.getAllByText('51H-888.88').length).toBeGreaterThan(0));
  const next = screen.getByRole('button', { name: /^Tiếp tục$/i });
  next.focus();
  fireEvent.click(next);
  await screen.findByText(/Bạn muốn thanh toán thế nào\?/i);
};

// Emulates the browser default action of Space/Enter on native controls (jsdom does not).
const press = (el: HTMLElement, key: 'Enter' | ' ') => {
  const notPrevented = fireEvent.keyDown(el, { key });
  fireEvent.keyUp(el, { key });
  const isButton = el instanceof HTMLButtonElement;
  const isRadio = el instanceof HTMLInputElement && el.type === 'radio';
  if (notPrevented && (isButton || (isRadio && key === ' '))) fireEvent.click(el);
};
const tabbable = (el: HTMLElement) => el.tabIndex >= 0 && !el.hasAttribute('disabled');

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
    status: 200,
    success: true,
    vehicles: [vehicle('veh-1', '51H-888.88', true), vehicle('veh-2', '51K-999.99', false)] as never,
  });
  vi.spyOn(bookingService, 'createBooking').mockImplementation(
    async (dto) =>
      ({
        id: '11111111-2222-3333-4444-555555555555',
        bookingCode: 'BK-1',
        slotCode: 'A-01',
        licensePlate: '51H-888.88',
        totalFee: 80000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: new Date(Date.now() + 900_000).toISOString(),
        remainingSeconds: 900,
        ...(dto as object),
      }) as never
  );
  vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  } as never);
  vi.spyOn(walletService, 'getTopupPackages').mockResolvedValue([] as never);
  useUserStore.setState({
    isLoggedIn: true,
    role: 'user',
    userName: 'Nguyễn Văn A',
    fullName: 'Nguyễn Văn A',
    phoneNumber: '0988123456',
  });
  useWalletStore.setState({ wallet: wallet() as never, fetchWallet: vi.fn().mockResolvedValue(undefined) });
});

describe('[BugRepro][A11Y-01] payment options are keyboard operable (Level A)', () => {
  const optionControl = (testId: string): HTMLElement | null => {
    const opt = screen.getByTestId(testId);
    if (opt.matches('button,[role="radio"],[role="button"]')) return opt;
    return (
      within(opt).queryByRole('radio') ??
      within(opt)
        .queryAllByRole('button')
        .find((b) => !/Nạp/.test(b.textContent ?? '')) ??
      null
    );
  };
  const cases = [
    { id: 'payment-option-wallet', label: 'Wallet', after: /Thanh toán bằng Ví SPACEIN/i },
    { id: 'payment-option-vnpay', label: 'VNPay', after: /Thanh toán qua VNPay/i },
  ];
  for (const c of cases) {
    for (const key of ['Enter', ' '] as const) {
      it(`${c.label} option is reachable by Tab and selectable with ${key === ' ' ? 'Space' : 'Enter'}`, async () => {
        await goToPayment();
        const ctl = optionControl(c.id);
        expect(ctl, `A11Y-01: ${c.id} has no radio/button control (div onClick only)`).not.toBeNull();
        expect(tabbable(ctl!), `A11Y-01: ${c.id} control is not in the tab order`).toBe(true);
        ctl!.focus();
        expect(ctl).toHaveFocus();
        press(ctl!, key);
        expect(screen.getByRole('button', { name: c.after })).toBeInTheDocument();
      });
    }
  }
});

describe('[BugRepro][A11Y-02] verified profile contact card and link have accessible names', () => {
  it('exposes the profile contact heading, profile details, and profile update link', async () => {
    renderBooking();
    await waitFor(() => expect(screen.getAllByText('51H-888.88').length).toBeGreaterThan(0));
    expect(
      screen.getByRole('heading', { name: /Thông tin liên hệ từ hồ sơ tài khoản/i })
    ).toBeInTheDocument();
    const profileLink = screen.getByRole('link', { name: /Cập nhật hồ sơ/i });
    expect(profileLink).toHaveAttribute('href', '/profile');
    expect(tabbable(profileLink)).toBe(true);
  });
});

describe('[BugRepro][A11Y-03] vehicle cards are keyboard reachable', () => {
  it('every vehicle card exposes a tabbable radio/button control', async () => {
    renderBooking();
    await waitFor(() => expect(screen.getAllByText('51K-999.99').length).toBeGreaterThan(0));
    const ctl = screen
      .getAllByText('51K-999.99')
      .map((n) => n.closest<HTMLElement>('button,[role="radio"],[role="button"],[role="option"]'))
      .find(Boolean);
    expect(ctl, 'A11Y-03: vehicle card 51K-999.99 is a div onClick without role').toBeTruthy();
    expect(tabbable(ctl!)).toBe(true);
  });
});

describe('[BugRepro][A11Y-04] focus management and PIN error semantics', () => {
  it('keeps focus inside the page (not <body>) after moving to the payment step', async () => {
    await goToPayment();
    expect(document.activeElement, 'A11Y-04: focus fell to <body> after step change').not.toBe(document.body);
  });

  it('marks the wallet PIN input aria-invalid after a PIN-required payment is rejected', async () => {
    useWalletStore.setState({ wallet: wallet({ limits: { perTransaction: 1, perDay: 50_000_000 } }) as never });
    await goToPayment('/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&payment=wallet');
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán bằng Ví SPACEIN/i }));
    await waitFor(() => expect(bookingService.createBooking).toHaveBeenCalled());
    await act(async () => {});
    expect(
      screen.getByLabelText('Mã PIN Ví SPACEIN'),
      'A11Y-04: PIN input lacks aria-invalid after error'
    ).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('[BugRepro][A11Y-05] regulations modal is an accessible dialog', () => {
  const open = async () => {
    renderBooking();
    await waitFor(() => expect(screen.getAllByText('51H-888.88').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /Đọc tất cả/ }));
  };
  it('exposes role=dialog', async () => {
    await open();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('moves focus into the dialog on open', async () => {
    await open();
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
  it('closes on Escape', async () => {
    await open();
    const modalTitle = /Quy định bãi đỗ xe & Chính sách SPACEIN/;
    expect(screen.getByText(modalTitle)).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByText(modalTitle), 'A11Y-05: Esc does not close the modal').not.toBeInTheDocument();
  });
});

describe('[BugRepro][A11Y-06] wallet top-up modal is an accessible dialog', () => {
  const open = async () => {
    useWalletStore.setState({ wallet: wallet({ balance: 0 }) as never });
    await goToPayment('/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&payment=wallet');
    fireEvent.click(screen.getAllByRole('button', { name: /Nạp thêm/ })[0]);
  };
  it('exposes role=dialog', async () => {
    await open();
    await act(async () => {});
    expect(screen.queryByRole('dialog'), 'A11Y-06: top-up modal has no role=dialog').not.toBeNull();
  });
  it('moves focus into the dialog on open', async () => {
    await open();
    await act(async () => {});
    const dialog = screen.queryByRole('dialog');
    expect(dialog, 'A11Y-06: top-up modal has no role=dialog').not.toBeNull();
    expect(dialog!.contains(document.activeElement)).toBe(true);
  });
});

describe('[BugRepro][A11Y-07] stepper exposes the current step', () => {
  it('marks the active step with aria-current="step"', async () => {
    renderBooking();
    await waitFor(() => expect(screen.getAllByText('51H-888.88').length).toBeGreaterThan(0));
    expect(screen.getByTestId('stepper-step-1')).toHaveAttribute('aria-current', 'step');
  });
});
