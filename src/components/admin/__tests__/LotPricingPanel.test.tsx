import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import LotPricingPanel from '../LotPricingPanel';

const policy = (overrides: Partial<LotPricingPolicy> = {}): LotPricingPolicy => ({
  id: 'p1',
  parkingLotId: 'L',
  version: 1,
  effectiveFrom: '2026-10-19T01:00:00Z',
  isCurrent: true,
  isScheduled: false,
  currency: 'VND',
  graceMinutes: 15,
  roundingMinutes: 15,
  firstBlockMinutes: 90,
  firstBlockPrice: 30000,
  hourlyPrice: 10000,
  extendedBlockMinutes: 720,
  extendedBlockPrice: 75000,
  overnightFee: 50000,
  overnightStart: '22:00',
  overnightEnd: '06:00',
  monthlyFee: 1600000,
  maxDynamicMultiplier: 1.5,
  peakStart: '07:00',
  peakEnd: '09:00',
  secondPeakStart: '17:00',
  secondPeakEnd: '19:00',
  peakWeekdaysOnly: true,
  peakMultiplier: 1.2,
  ...overrides,
});

const loginAs = (role: 'admin' | 'manager') => useUserStore.getState().login({ name: 'Test', role });

describe('LotPricingPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(policy());
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValue([
      policy({ id: 'p3', version: 3, isCurrent: false, isScheduled: true, effectiveFrom: '2099-01-02T01:00:00Z', hourlyPrice: 15000 }),
      policy(),
    ]);
    loginAs('manager');
  });

  it('shows the current tariff in VND / minutes and the version history', async () => {
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-firstBlockPrice')).toHaveTextContent('30.000 ₫');
    expect(screen.getByTestId('price-firstBlockMinutes')).toHaveTextContent('1 giờ 30 phút');
    expect(screen.getByTestId('price-monthlyFee')).toHaveTextContent('1.600.000 ₫');
    expect(screen.getByTestId('price-maxDynamicMultiplier')).toHaveTextContent('×1,5');
    expect(screen.getByText('22:00 – 06:00')).toBeInTheDocument();
    expect(screen.getByTestId('price-peakWindow')).toHaveTextContent('T2 – T6: 07:00 – 09:00, 17:00 – 19:00');
    expect(screen.getAllByTestId('price-week-day1-segment')).toHaveLength(2);
    expect(screen.queryAllByTestId('price-week-day6-segment')).toHaveLength(0);
    expect(screen.getByTestId('price-peakMultiplier')).toHaveTextContent('×1,2');
    // The occupancy surcharge was removed on 25/11: its two settings are gone
    expect(screen.queryByTestId('price-occupancyMultiplier')).not.toBeInTheDocument();
    expect(screen.queryByTestId('price-occupancyThresholdPercent')).not.toBeInTheDocument();
    // 01:00 UTC = 08:00 giờ Việt Nam
    expect(screen.getByTestId('pricing-version-3')).toHaveTextContent('Hẹn giờ');
    expect(screen.getByTestId('pricing-version-3')).toHaveTextContent('08:00');
    expect(screen.getByTestId('pricing-version-1')).toHaveTextContent('Đang áp dụng');
  });

  it('lets the lot owner open every field of an old version, with what changed from the version before it', async () => {
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValue([
      policy({
        id: 'p2',
        version: 2,
        hourlyPrice: 12000,
        peakMultiplier: 1.4,
        secondPeakStart: null,
        secondPeakEnd: null,
        createdAt: '2026-11-01T02:30:00Z',
      }),
      policy({ isCurrent: false }),
    ]);
    render(<LotPricingPanel lotId="L" />);

    const open = within(await screen.findByTestId('pricing-version-2')).getByRole('button', { name: /xem chi tiết phiên bản 2/i });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('pricing-version-detail-2')).not.toBeInTheDocument();

    fireEvent.click(open);

    const detail = screen.getByTestId('pricing-version-detail-2');
    expect(open).toHaveAttribute('aria-expanded', 'true');
    // Fields the summary table does not show
    expect(screen.getByTestId('v2-price-graceMinutes')).toHaveTextContent('15 phút');
    expect(screen.getByTestId('v2-price-extendedBlockPrice')).toHaveTextContent('75.000 ₫');
    expect(screen.getByTestId('v2-price-peakWindow')).toHaveTextContent('T2 – T6: 07:00 – 09:00');
    // 02:30 UTC = 09:30 Vietnam time
    expect(detail).toHaveTextContent('Tạo lúc');
    expect(detail).toHaveTextContent('09:30');
    // Changes against v1 are flagged with the old value; unchanged items are not
    expect(detail).toHaveTextContent('Đổi 3 mục so với phiên bản 1');
    expect(screen.getByTestId('v2-price-hourlyPrice').parentElement).toHaveAttribute('data-changed', 'true');
    expect(screen.getByTestId('v2-price-hourlyPrice').parentElement).toHaveTextContent('Trước: 10.000 ₫');
    expect(screen.getByTestId('v2-price-peakMultiplier').parentElement).toHaveTextContent('Trước: ×1,2');
    expect(screen.getByTestId('v2-price-peakWindow').parentElement).toHaveTextContent('Trước: T2 – T6: 07:00 – 09:00, 17:00 – 19:00');
    expect(screen.getByTestId('v2-price-firstBlockPrice').parentElement).not.toHaveAttribute('data-changed');

    expect(open).toHaveAccessibleName('Ẩn chi tiết phiên bản 2');
    fireEvent.click(open);
    expect(screen.queryByTestId('pricing-version-detail-2')).not.toBeInTheDocument();
  });

  it('marks the oldest version as the first one, with nothing to compare', async () => {
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(within(await screen.findByTestId('pricing-version-1')).getByRole('button', { name: /xem chi tiết phiên bản 1/i }));

    expect(screen.getByTestId('pricing-version-detail-1')).toHaveTextContent('Phiên bản đầu tiên của bãi.');
    expect(screen.getByTestId('pricing-version-detail-1').querySelector('[data-changed]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết phiên bản 1' }));
    expect(screen.queryByTestId('pricing-version-detail-1')).not.toBeInTheDocument();
  });

  it('creates a new version with every field, applied now', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2, hourlyPrice: 12000 }));
    const onPricingChanged = vi.fn();
    render(<LotPricingPanel lotId="L" onPricingChanged={onPricingChanged} />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: '12.000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', {
      graceMinutes: 15, roundingMinutes: 15, firstBlockMinutes: 90, firstBlockPrice: 30000, hourlyPrice: 12000,
      extendedBlockMinutes: 720, extendedBlockPrice: 75000, overnightFee: 50000, monthlyFee: 1600000,
      maxDynamicMultiplier: 1.5, peakMultiplier: 1.2,
      overnightStart: '22:00', overnightEnd: '06:00', effectiveFrom: null,
      peakWindows: [
        { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
        { start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5], multiplier: null },
      ],
    }));
    expect(await screen.findByText('Đã tạo phiên bản 2, áp dụng ngay.')).toBeInTheDocument();
    expect(onPricingChanged).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }));
  });

  it('schedules a version: Vietnam time is sent as UTC', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(
      policy({ id: 'p2', version: 2, isCurrent: false, isScheduled: true, effectiveFrom: '2099-01-02T01:00:00Z' }),
    );
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByLabelText('Áp dụng ngay'));
    fireEvent.change(screen.getByLabelText(/Áp dụng từ/), { target: { value: '2099-01-02T08:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update.mock.calls[0][1].effectiveFrom).toBe('2099-01-02T01:00:00.000Z'));
    expect(await screen.findByText(/Đã tạo phiên bản 2, áp dụng từ .*08:00/)).toBeInTheDocument();
  });

  it('lets the lot owner change a window, its days and its own multiplier', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    expect(screen.queryByLabelText(/Ngưỡng lấp đầy/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Hệ số khi bãi gần đầy/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Hệ số giờ cao điểm/), { target: { value: '1,1' } });
    const first = within(screen.getByRole('group', { name: 'Khung giờ 1' }));
    fireEvent.change(first.getByLabelText('Từ'), { target: { value: '06:30' } });
    fireEvent.change(first.getByLabelText('Đến'), { target: { value: '08:30' } });
    fireEvent.click(first.getByRole('button', { name: 'Thứ 7' }));
    expect(first.getByRole('button', { name: 'Thứ 7' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(within(screen.getByRole('group', { name: 'Khung giờ 2' })).getByLabelText(/Hệ số/), { target: { value: '1,4' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', expect.objectContaining({
      peakMultiplier: 1.1,
      peakWindows: [
        { start: '06:30', end: '08:30', days: [1, 2, 3, 4, 5, 6], multiplier: null },
        { start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5], multiplier: 1.4 },
      ],
    })));
    expect(update.mock.calls[0][1]).not.toHaveProperty('occupancyMultiplier');
    expect(update.mock.calls[0][1]).not.toHaveProperty('occupancyThresholdPercent');
    expect(update.mock.calls[0][1]).not.toHaveProperty('peakStart');
    expect(update.mock.calls[0][1]).not.toHaveProperty('peakWeekdaysOnly');
  });

  it('removes a window and adds a weekend one', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xoá khung giờ 2' }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm khung giờ/ }));
    const added = within(screen.getByRole('group', { name: 'Khung giờ 2' }));
    fireEvent.click(added.getByRole('button', { name: 'Cuối tuần' }));
    fireEvent.change(added.getByLabelText('Từ'), { target: { value: '10:00' } });
    fireEvent.change(added.getByLabelText('Đến'), { target: { value: '22:00' } });
    fireEvent.change(added.getByLabelText(/Hệ số/), { target: { value: '1,5' } });
    // The preview follows the form: weekend rows now have a segment
    expect(screen.getAllByTestId('peak-week-form-day6-segment')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', expect.objectContaining({
      peakWindows: [
        { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
        { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.5 },
      ],
    })));
  });

  it('explains that only the time inside a peak window is charged more', async () => {
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));

    expect(screen.getByTestId('dynamic-pricing-rule-note')).toHaveTextContent(
      'Chỉ phần thời gian xe gửi trong khung bị tính thêm theo hệ số; phần ngoài khung tính giá thường.'
    );
    expect(screen.getByTestId('dynamic-pricing-rule-note')).not.toHaveTextContent(/tính phí theo giờ ×/);
    expect(screen.getByText(/Chỉ phần thời gian xe gửi trong\s+khung bị tính thêm theo hệ số/, { selector: '#peak-schedule-help' })).toBeInTheDocument();
  });

  it('sends an empty schedule when every window is removed', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xoá khung giờ 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xoá khung giờ 1' }));
    expect(screen.getByText(/Không có giờ cao điểm: bãi giữ giá thường cả ngày/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', expect.objectContaining({ peakWindows: [] })));
  });

  it('allows at most 10 windows', async () => {
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    const add = screen.getByRole('button', { name: /Thêm khung giờ/ });
    for (let i = 0; i < 8; i++) fireEvent.click(add);

    expect(screen.getAllByRole('group', { name: /^Khung giờ \d+$/ })).toHaveLength(10);
    expect(add).toBeDisabled();
  });

  it('shows the schedule of a tariff with windows on different days', async () => {
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(
      policy({
        peakWindows: [
          { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
          { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 },
          { start: '22:00', end: '02:00', days: [5], multiplier: 1.3 },
        ],
      }),
    );
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-peakWindow')).toHaveTextContent(
      'T2 – T6: 07:00 – 09:00; T7, CN: 10:00 – 22:00 (×1,4); T6: 22:00 – 02:00 (×1,3)',
    );
    // Friday 22:00 – 02:00 continues on Saturday's row
    expect(screen.getAllByTestId('price-week-day6-segment')).toHaveLength(2);
    expect(screen.getAllByTestId('price-week-day5-segment')).toHaveLength(2);
  });

  it('shows one peak window every day when the lot has no second window', async () => {
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(
      policy({ secondPeakStart: null, secondPeakEnd: null, peakWeekdaysOnly: false }),
    );
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-peakWindow')).toHaveTextContent(/^Cả tuần: 07:00 – 09:00$/);
  });

  it('rejects a window without any day', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    const first = within(screen.getByRole('group', { name: 'Khung giờ 1' }));
    for (const day of ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6']) fireEvent.click(first.getByRole('button', { name: day }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Chọn ít nhất một ngày.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a window multiplier above 1,5', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(within(screen.getByRole('group', { name: 'Khung giờ 1' })).getByLabelText(/Hệ số/), { target: { value: '1,6' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Hệ số phải từ 1,0 đến 1,5.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a peak multiplier above 1,5', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Hệ số giờ cao điểm/), { target: { value: '1,6' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Hệ số giờ cao điểm phải từ 1,0 đến 1,5.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('uses the SRS defaults when an older backend does not send the dynamic pricing fields', async () => {
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(
      policy({
        peakStart: undefined, peakEnd: undefined, secondPeakStart: undefined,
        secondPeakEnd: undefined, peakWeekdaysOnly: undefined, peakMultiplier: undefined,
      }),
    );
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-peakWindow')).toHaveTextContent('T2 – T6: 07:00 – 09:00, 17:00 – 19:00');
    expect(screen.getByTestId('price-peakMultiplier')).toHaveTextContent('×1,2');
  });

  it('rejects a peak window that starts and ends at the same time', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(within(screen.getByRole('group', { name: 'Khung giờ 1' })).getByLabelText('Đến'), { target: { value: '07:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Giờ bắt đầu và giờ kết thúc không được trùng nhau.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses overlapping windows and names them with the shared time', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm khung giờ/ }));
    const added = within(screen.getByRole('group', { name: 'Khung giờ 3' }));
    fireEvent.click(added.getByRole('button', { name: 'Thứ 2' }));
    fireEvent.click(added.getByRole('button', { name: 'Thứ 3' }));
    fireEvent.click(added.getByRole('button', { name: 'Thứ 4' }));
    fireEvent.click(added.getByRole('button', { name: 'Thứ 5' }));
    fireEvent.change(added.getByLabelText('Từ'), { target: { value: '18:00' } });
    fireEvent.change(added.getByLabelText('Đến'), { target: { value: '23:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(
      await screen.findByText('Khung giờ 2 và khung giờ 3 trùng nhau vào thứ 6 (18:00 – 19:00). Hãy tách giờ hoặc ngày để không chồng lên nhau.'),
    ).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses two identical windows', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm khung giờ/ }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText(/Khung giờ 2 và khung giờ 3 trùng nhau vào thứ 2 \(17:00 – 19:00\)/)).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('allows windows that only touch', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm khung giờ/ }));
    const added = within(screen.getByRole('group', { name: 'Khung giờ 3' }));
    fireEvent.change(added.getByLabelText('Từ'), { target: { value: '19:00' } });
    fireEvent.change(added.getByLabelText('Đến'), { target: { value: '23:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalled());
  });

  it('does not save a tariff identical to the one in force, even with the windows reordered', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));
    expect(await screen.findByText('Bạn chưa thay đổi gì so với bảng giá đang áp dụng. Hãy sửa ít nhất một mục rồi lưu.')).toBeInTheDocument();

    // Swap the two windows: still the same tariff
    const first = within(screen.getByRole('group', { name: 'Khung giờ 1' }));
    const second = within(screen.getByRole('group', { name: 'Khung giờ 2' }));
    fireEvent.change(first.getByLabelText('Từ'), { target: { value: '17:00' } });
    fireEvent.change(first.getByLabelText('Đến'), { target: { value: '19:00' } });
    fireEvent.change(second.getByLabelText('Từ'), { target: { value: '07:00' } });
    fireEvent.change(second.getByLabelText('Đến'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText(/Bạn chưa thay đổi gì/)).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('shows the backend refusal when a scheduled version equals the one in force then', async () => {
    vi.spyOn(ParkingLotService, 'updatePricing').mockRejectedValue(
      new ApiError('Bảng giá mới giống hệt bảng giá đang áp dụng vào thời điểm đó. Hãy thay đổi ít nhất một mục.', 400),
    );
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByLabelText('Áp dụng ngay'));
    fireEvent.change(screen.getByLabelText(/Áp dụng từ/), { target: { value: '2099-01-02T08:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText(/giống hệt bảng giá đang áp dụng vào thời điểm đó/)).toBeInTheDocument();
  });

  it('validates like the backend before sending', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Hệ số giá động tối đa/), { target: { value: '1,6' } });
    fireEvent.change(screen.getByLabelText(/Block đầu \(phút\)/), { target: { value: '1440' } });
    fireEvent.change(screen.getByLabelText(/Giá block đầu/), { target: { value: '-1' } });
    fireEvent.change(screen.getByLabelText(/Qua đêm đến/), { target: { value: '22:00' } });
    fireEvent.click(screen.getByLabelText('Áp dụng ngay'));
    fireEvent.change(screen.getByLabelText(/Áp dụng từ/), { target: { value: '2020-01-01T08:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Hệ số giá động tối đa phải từ 1,0 đến 1,5.')).toBeInTheDocument();
    expect(screen.getByText('Block đầu phải ngắn hơn 1440 phút (24 giờ).')).toBeInTheDocument();
    expect(screen.getByText('Giá phải là số nguyên VND từ 0 đến 1.000.000.000.')).toBeInTheDocument();
    expect(screen.getByText('Giờ bắt đầu và giờ kết thúc qua đêm không được trùng nhau.')).toBeInTheDocument();
    expect(screen.getByText('Thời điểm áp dụng phải ở tương lai.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('shows the backend message and field errors', async () => {
    vi.spyOn(ParkingLotService, 'updatePricing').mockRejectedValue(
      new ApiError('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.', 400, { hourlyPrice: ['Giá quá lớn.'] }),
    );
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: '12.000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.')).toBeInTheDocument();
    expect(screen.getByText('Giá quá lớn.')).toBeInTheDocument();
  });

  it('shows a backend error of one window under that window', async () => {
    vi.spyOn(ParkingLotService, 'updatePricing').mockRejectedValue(
      new ApiError('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.', 400, {
        'peakWindows[1].multiplier': ['Hệ số của khung giờ cao điểm có tối đa 2 chữ số thập phân, ví dụ 1,25.'],
      }),
    );
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: '12.000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    const second = await screen.findByRole('group', { name: 'Khung giờ 2' });
    expect(await within(second).findByText(/tối đa 2 chữ số thập phân/)).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Khung giờ 1' })).queryByRole('alert')).toBeNull();
  });

  it('does not move an error to the next window when its window is deleted', async () => {
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(within(screen.getByRole('group', { name: 'Khung giờ 1' })).getByLabelText(/Hệ số/), { target: { value: '1,6' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));
    expect(await screen.findByText('Hệ số phải từ 1,0 đến 1,5.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xoá khung giờ 1' }));

    // The 17:00 window is now first and has nothing wrong with it
    const remaining = screen.getByRole('group', { name: 'Khung giờ 1' });
    expect(within(remaining).getByLabelText('Từ')).toHaveValue('17:00');
    expect(screen.queryByText('Hệ số phải từ 1,0 đến 1,5.')).not.toBeInTheDocument();
  });

  it('does not flag the peak hours as changed when a version only lists the same windows in another order', async () => {
    const windows = [
      { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
      { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 },
    ];
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValue([
      policy({ id: 'p2', version: 2, hourlyPrice: 12000, peakWindows: [...windows].reverse() }),
      policy({ isCurrent: false, peakWindows: windows }),
    ]);
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(within(await screen.findByTestId('pricing-version-2')).getByRole('button', { name: /xem chi tiết phiên bản 2/i }));

    expect(screen.getByTestId('pricing-version-detail-2')).toHaveTextContent('Đổi 1 mục so với phiên bản 1');
    expect(screen.getByTestId('v2-price-peakWindow').parentElement).not.toHaveAttribute('data-changed');
  });

  it('admin only sees the current tariff (only the lot owner changes prices)', async () => {
    loginAs('admin');
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-hourlyPrice')).toHaveTextContent('10.000 ₫');
    expect(screen.queryByRole('button', { name: /Đổi giá/ })).not.toBeInTheDocument();
    expect(screen.getByText('Chỉ chủ bãi được đổi giá và xem lịch sử phiên bản.')).toBeInTheDocument();
    expect(ParkingLotService.getPricingHistory).not.toHaveBeenCalled();
  });

  it('handles cancel edit, empty/invalid field & overnight inputs, missing schedule date, unchanged history diff, and fallback errors', async () => {
    // History with two identical versions + missing peakMultiplier fallback
    const legacyPolicy = policy({ peakMultiplier: undefined });
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValueOnce(legacyPolicy);
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValueOnce([
      policy({ id: 'p2', version: 2, peakMultiplier: undefined }),
      policy({ id: 'p1', version: 1, isCurrent: false, peakMultiplier: undefined }),
    ]);

    const update = vi
      .spyOn(ParkingLotService, 'updatePricing')
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce(null as unknown as LotPricingPolicy);

    render(<LotPricingPanel lotId="L" />);

    // Open v2 detail -> 0 changed items against v1
    fireEvent.click(within(await screen.findByTestId('pricing-version-2')).getByRole('button', { name: /xem chi tiết phiên bản 2/i }));
    expect(screen.getByTestId('pricing-version-detail-2')).toHaveTextContent('Giữ nguyên mọi mục so với phiên bản 1.');

    // Start edit & cancel edit
    fireEvent.click(screen.getByRole('button', { name: /Đổi giá/ }));
    fireEvent.click(screen.getByRole('button', { name: /Hủy/ }));
    expect(screen.queryByRole('form', { name: 'Đổi giá' })).not.toBeInTheDocument();

    // Re-open edit and test empty, non-numeric, general minutes range, invalid overnight times, and blank scheduled date
    fireEvent.click(screen.getByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Miễn phí \(phút\)/), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Làm tròn \(phút\)/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: 'abc' } });
    fireEvent.change(screen.getByLabelText(/Hệ số giờ cao điểm/), { target: { value: 'xyz' } });
    fireEvent.change(screen.getByLabelText(/Qua đêm từ/), { target: { value: '25:00' } });
    fireEvent.change(screen.getByLabelText(/Qua đêm đến/), { target: { value: 'bad' } });
    fireEvent.change(within(screen.getByRole('group', { name: 'Khung giờ 1' })).getByLabelText('Từ'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByLabelText('Áp dụng ngay'));
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Số phút phải từ 1 đến 1440.')).toBeInTheDocument();
    expect(screen.getAllByText('Vui lòng nhập số hợp lệ.').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Giờ phải có dạng HH:mm, ví dụ 22:00.')).toBeInTheDocument();
    expect(screen.getByText('Giờ phải có dạng HH:mm, ví dụ 06:00.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng chọn thời điểm áp dụng.')).toBeInTheDocument();

    // Fix inputs & test non-ApiError rejection + null response notice
    fireEvent.click(screen.getByRole('button', { name: /Hủy/ }));
    fireEvent.click(screen.getByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: '15000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));
    expect(await screen.findByText('Không lưu được bảng giá. Vui lòng thử lại.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));
    expect(await screen.findByText('Đã lưu bảng giá mới.')).toBeInTheDocument();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('shows empty error message when current pricing fails to load', async () => {
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValueOnce(null);
    vi.spyOn(ParkingLotService, 'getPricingHistory').mockResolvedValueOnce([]);
    render(<LotPricingPanel lotId="missing" />);
    expect(await screen.findByText('Không tải được bảng giá của bãi này.')).toBeInTheDocument();
  });
});
