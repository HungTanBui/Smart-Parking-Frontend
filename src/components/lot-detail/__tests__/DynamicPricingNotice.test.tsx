import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import type { DynamicPricingStatus } from '@/domain/entities/pricing-policy.entity';

vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: { getDynamicPricing: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));

import { toast } from 'sonner';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { DYNAMIC_PRICING_POLL_MS } from '@/hooks/useDynamicPricing';
import DynamicPricingNotice from '../DynamicPricingNotice';
import DynamicPricingBadge from '../DynamicPricingBadge';

const getDynamicPricing = vi.mocked(ParkingLotService.getDynamicPricing);
const LOT = '21f3587f-f90e-46d3-af11-02f944603a92';
const OTHER_LOT = '6b0f7a51-2c55-4d0e-9a3e-0e2b1f7c9d11';

const status = (overrides: Partial<DynamicPricingStatus> = {}): DynamicPricingStatus => ({
  active: true,
  multiplier: 1.2,
  reason: 'PeakHour',
  peakStart: '07:00',
  peakEnd: '09:00',
  secondPeakStart: '17:00',
  secondPeakEnd: '19:00',
  peakWeekdaysOnly: true,
  occupancyRate: 40,
  occupancyThresholdPercent: 85,
  peakMultiplier: 1.2,
  occupancyMultiplier: 1.3,
  maxDynamicMultiplier: 1.5,
  ...overrides,
});

const normal = () => status({ active: false, multiplier: 1, reason: 'None' });

const nextPoll = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(DYNAMIC_PRICING_POLL_MS);
  });

describe('DynamicPricingNotice', () => {
  beforeEach(() => {
    getDynamicPricing.mockReset();
    vi.mocked(toast.info).mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows only the peak hours when they alone raise the price', async () => {
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingNotice lotId={LOT} />);

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Giờ cao điểm: \+20% cho thời gian gửi trong /);
    expect(screen.queryByText(/×1,2/)).not.toBeInTheDocument();

    const peak = screen.getByTestId('pricing-case-peak');
    expect(peak).toHaveTextContent('Đang trong giờ cao điểm');
    expect(peak).toHaveTextContent('07:00 – 09:00, 17:00 – 19:00 (thứ 2 – thứ 6)');
    expect(peak).toHaveTextContent('+20%');
    expect(screen.queryByTestId('pricing-case-full')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pricing-case-both')).not.toBeInTheDocument();
    expect(screen.queryByText(/đặt trước/)).not.toBeInTheDocument();
    expect(getDynamicPricing).toHaveBeenCalledWith(LOT);
  });

  it('shows only the nearly full lot with its occupancy and release point', async () => {
    getDynamicPricing.mockResolvedValue(status({ multiplier: 1.3, reason: 'HighOccupancy', occupancyRate: 91.2 }));

    render(<DynamicPricingNotice lotId={LOT} />);

    const full = await screen.findByTestId('pricing-case-full');
    expect(full).toHaveTextContent('91,2% chỗ đã có xe (trên 85%), về giá thường khi còn từ 80% trở xuống');
    expect(full).toHaveTextContent('+30% cả lượt');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('+30% cả lượt khi bãi gần đầy');
    expect(screen.queryByTestId('pricing-case-peak')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pricing-case-both')).not.toBeInTheDocument();
  });

  it('shows both triggers and the multiplier chosen when both apply', async () => {
    getDynamicPricing.mockResolvedValue(status({ multiplier: 1.3, reason: 'PeakHourAndHighOccupancy', occupancyRate: 90 }));

    render(<DynamicPricingNotice lotId={LOT} />);

    expect(await screen.findByTestId('pricing-case-peak')).toBeInTheDocument();
    expect(screen.getByTestId('pricing-case-full')).toBeInTheDocument();
    const both = screen.getByTestId('pricing-case-both');
    expect(both).toHaveTextContent('Mỗi phút lấy mức cao hơn, tối đa +50%');
    expect(both).toHaveTextContent('+30%');
  });

  it('shows one window on every day and the capped multiplier', async () => {
    getDynamicPricing.mockResolvedValue(
      status({
        multiplier: 1.25,
        secondPeakStart: null,
        secondPeakEnd: null,
        peakWeekdaysOnly: false,
        peakMultiplier: 1.5,
        maxDynamicMultiplier: 1.25,
      }),
    );

    render(<DynamicPricingNotice lotId={LOT} />);

    const peak = await screen.findByTestId('pricing-case-peak');
    expect(peak).toHaveTextContent('07:00 – 09:00 (mọi ngày)');
    expect(peak).toHaveTextContent('+25%');
  });

  it("shows today's windows of the weekly schedule and the multiplier of the window in force", async () => {
    // Saturday 2026-11-14 12:00 Vietnam time
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-11-14T05:00:00Z').getTime());
    getDynamicPricing.mockResolvedValue(
      status({
        multiplier: 1.4,
        peakWindows: [
          { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
          { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 },
        ],
        todayPeakWindows: [{ start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 }],
      }),
    );

    render(<DynamicPricingNotice lotId={LOT} />);

    const peak = await screen.findByTestId('pricing-case-peak');
    expect(peak).toHaveTextContent('10:00 – 22:00 hôm nay');
    expect(peak).not.toHaveTextContent('07:00');
    expect(peak).toHaveTextContent('+40%');
  });

  it('uses the shared multiplier for a window without its own one', async () => {
    // Monday 2026-11-09 08:00 Vietnam time
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-11-09T01:00:00Z').getTime());
    getDynamicPricing.mockResolvedValue(
      status({
        multiplier: 1.2,
        peakWindows: [{ start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null }],
        todayPeakWindows: [{ start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null }],
      }),
    );

    render(<DynamicPricingNotice lotId={LOT} />);

    const peak = await screen.findByTestId('pricing-case-peak');
    expect(peak).toHaveTextContent('07:00 – 09:00 hôm nay');
    expect(peak).toHaveTextContent('+20%');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Giờ cao điểm: +20% cho thời gian gửi trong 07:00–09:00'
    );
  });

  it('says that only the time inside the window is charged more', async () => {
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingNotice lotId={LOT} />);

    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(
      'Chỉ phần thời gian gửi trong khung giờ cao điểm bị tính thêm; phí qua đêm không đổi. Phụ thu bãi gần đầy chốt khi xe vào.'
    );
  });

  it('closes only with "Xác nhận": Escape and clicks on the backdrop keep it open', async () => {
    getDynamicPricing.mockResolvedValue(status());

    const { container } = render(<DynamicPricingNotice lotId={LOT} />);
    const dialog = await screen.findByRole('alertdialog');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.click(container.firstElementChild!);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Xác nhận' });
    expect(button).toHaveFocus();
    fireEvent.keyDown(button, { key: 'Tab' });
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks again when the surcharge changes while the page is open, not when it stays the same', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingNotice lotId={LOT} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }));

    await nextPoll();
    expect(getDynamicPricing).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    getDynamicPricing.mockResolvedValue(status({ multiplier: 1.3, reason: 'PeakHourAndHighOccupancy', occupancyRate: 88 }));
    await nextPoll();
    expect(await screen.findByText(/\+30% cả lượt khi bãi gần đầy/)).toBeInTheDocument();
  });

  it('shows when the lot starts raising its price while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getDynamicPricing.mockResolvedValue(normal());

    render(<DynamicPricingNotice lotId={LOT} />);
    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(toast.info).not.toHaveBeenCalled();

    getDynamicPricing.mockResolvedValue(status());
    await nextPoll();
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('closes and says so when the price goes back to normal, then asks again on the next surcharge', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingNotice lotId={LOT} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }));

    getDynamicPricing.mockResolvedValue(normal());
    await nextPoll();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Bãi đã trở lại giá thường.', expect.anything()));

    getDynamicPricing.mockResolvedValue(status());
    await nextPoll();
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('does not take a failed check for a return to normal', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingNotice lotId={LOT} />);
    await screen.findByRole('alertdialog');

    getDynamicPricing.mockResolvedValue(null);
    await nextPoll();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('does not check while the tab is hidden and checks as soon as it is shown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getDynamicPricing.mockResolvedValue(normal());
    render(<DynamicPricingNotice lotId={LOT} />);
    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalledTimes(1));

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await nextPoll();
    expect(getDynamicPricing).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalledTimes(2));
    visibility.mockRestore();
  });

  it('does not call the API when the tab is hidden and shown again before the next check', async () => {
    getDynamicPricing.mockResolvedValue(normal());
    render(<DynamicPricingNotice lotId={LOT} />);
    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalledTimes(1));

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibility.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(getDynamicPricing).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });

  it('shows again on the next visit to the page', async () => {
    getDynamicPricing.mockResolvedValue(status());

    const first = render(<DynamicPricingNotice lotId={LOT} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }));
    first.unmount();

    render(<DynamicPricingNotice lotId={LOT} />);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('does not report a return to normal when moving to another lot', async () => {
    getDynamicPricing.mockImplementation(async (id) => (id === LOT ? status() : normal()));

    const view = render(<DynamicPricingNotice lotId={LOT} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }));
    view.rerender(<DynamicPricingNotice lotId={OTHER_LOT} />);

    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalledWith(OTHER_LOT));
    expect(toast.info).not.toHaveBeenCalled();
  });

  it.each([
    ['not active', normal()],
    ['multiplier 1', status({ multiplier: 1 })],
    ['request failed', null],
  ])('shows nothing when %s', async (_, result) => {
    getDynamicPricing.mockResolvedValue(result);

    render(<DynamicPricingNotice lotId={LOT} />);

    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalled());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('does not call the API for demo lot codes', () => {
    render(<DynamicPricingNotice lotId="lot-outdoor" />);

    expect(getDynamicPricing).not.toHaveBeenCalled();
  });
});

describe('DynamicPricingBadge', () => {
  beforeEach(() => getDynamicPricing.mockReset());

  afterEach(() => vi.restoreAllMocks());

  it('tags a lot in peak hours with the window, not a whole-stay multiplier', async () => {
    // Monday 2026-11-23 17:30 Vietnam time
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-11-23T10:30:00Z').getTime());
    getDynamicPricing.mockResolvedValue(status());

    render(<DynamicPricingBadge lotId={LOT} />);

    expect(await screen.findByText('Giờ cao điểm: +20% cho thời gian gửi trong 17:00–19:00')).toBeInTheDocument();
    expect(screen.queryByText(/Tăng giá/)).not.toBeInTheDocument();
  });

  it('tags a nearly full lot as a whole-stay surcharge', async () => {
    getDynamicPricing.mockResolvedValue(status({ multiplier: 1.3, reason: 'HighOccupancy', occupancyRate: 90 }));

    render(<DynamicPricingBadge lotId={LOT} />);

    expect(await screen.findByText('+30% cả lượt khi bãi gần đầy')).toBeInTheDocument();
  });

  it('shows both parts when peak hours and a nearly full lot apply together', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-11-23T10:30:00Z').getTime());
    getDynamicPricing.mockResolvedValue(status({ multiplier: 1.3, reason: 'PeakHourAndHighOccupancy', occupancyRate: 90 }));

    render(<DynamicPricingBadge lotId={LOT} />);

    expect(
      await screen.findByText('Giờ cao điểm: +20% cho thời gian gửi trong 17:00–19:00 · +30% cả lượt khi bãi gần đầy')
    ).toBeInTheDocument();
  });

  it('shows nothing at the normal price or without a lot id', async () => {
    getDynamicPricing.mockResolvedValue(normal());

    const { container } = render(<DynamicPricingBadge lotId={LOT} />);
    await waitFor(() => expect(getDynamicPricing).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();

    render(<DynamicPricingBadge lotId={undefined} />);
    expect(getDynamicPricing).toHaveBeenCalledTimes(1);
  });
});
