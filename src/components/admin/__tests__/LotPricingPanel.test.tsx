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
  occupancyMultiplier: 1.3,
  occupancyThresholdPercent: 85,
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
    expect(screen.getByTestId('price-peakWindow')).toHaveTextContent('07:00 – 09:00, 17:00 – 19:00 (T2 – T6)');
    expect(screen.getByTestId('price-peakMultiplier')).toHaveTextContent('×1,2');
    expect(screen.getByTestId('price-occupancyMultiplier')).toHaveTextContent('×1,3');
    expect(screen.getByTestId('price-occupancyThresholdPercent')).toHaveTextContent('85%');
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
    expect(screen.getByTestId('v2-price-occupancyThresholdPercent')).toHaveTextContent('85%');
    expect(screen.getByTestId('v2-price-peakWindow')).toHaveTextContent('07:00 – 09:00 (T2 – T6)');
    // 02:30 UTC = 09:30 Vietnam time
    expect(detail).toHaveTextContent('Tạo lúc');
    expect(detail).toHaveTextContent('09:30');
    // Changes against v1 are flagged with the old value; unchanged items are not
    expect(detail).toHaveTextContent('Đổi 3 mục so với phiên bản 1');
    expect(screen.getByTestId('v2-price-hourlyPrice').parentElement).toHaveAttribute('data-changed', 'true');
    expect(screen.getByTestId('v2-price-hourlyPrice').parentElement).toHaveTextContent('Trước: 10.000 ₫');
    expect(screen.getByTestId('v2-price-peakMultiplier').parentElement).toHaveTextContent('Trước: ×1,2');
    expect(screen.getByTestId('v2-price-peakWindow').parentElement).toHaveTextContent('Trước: 07:00 – 09:00, 17:00 – 19:00 (T2 – T6)');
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
      maxDynamicMultiplier: 1.5, peakMultiplier: 1.2, occupancyMultiplier: 1.3, occupancyThresholdPercent: 85,
      overnightStart: '22:00', overnightEnd: '06:00', peakStart: '07:00', peakEnd: '09:00',
      secondPeakStart: '17:00', secondPeakEnd: '19:00', peakWeekdaysOnly: true, effectiveFrom: null,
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

  it('lets the lot owner set the occupancy threshold and the peak window', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Ngưỡng lấp đầy/), { target: { value: '75' } });
    fireEvent.change(screen.getByLabelText(/Cao điểm 1 từ/), { target: { value: '06:30' } });
    fireEvent.change(screen.getByLabelText(/Cao điểm 1 đến/), { target: { value: '08:30' } });
    fireEvent.change(screen.getByLabelText(/Hệ số giờ cao điểm/), { target: { value: '1,1' } });
    fireEvent.change(screen.getByLabelText(/Hệ số khi bãi gần đầy/), { target: { value: '1,4' } });
    fireEvent.click(screen.getByLabelText(/chỉ áp dụng thứ 2/));
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', expect.objectContaining({
      occupancyThresholdPercent: 75, peakStart: '06:30', peakEnd: '08:30', peakMultiplier: 1.1, occupancyMultiplier: 1.4,
      peakWeekdaysOnly: false,
    })));
  });

  it('sends an empty second window to remove it', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing').mockResolvedValue(policy({ id: 'p2', version: 2 }));
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Cao điểm 2 từ/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Cao điểm 2 đến/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', expect.objectContaining({ secondPeakStart: '', secondPeakEnd: '' })));
  });

  it('shows one peak window and "mọi ngày" when the lot has no second window', async () => {
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(
      policy({ secondPeakStart: null, secondPeakEnd: null, peakWeekdaysOnly: false }),
    );
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-peakWindow')).toHaveTextContent(/^07:00 – 09:00 \(mọi ngày\)$/);
  });

  it('rejects a half-filled second window', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Cao điểm 2 đến/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Khung cao điểm 2 cần đủ giờ bắt đầu và giờ kết thúc, hoặc bỏ trống cả hai.')).toBeInTheDocument();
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
        occupancyThresholdPercent: undefined, peakStart: undefined, peakEnd: undefined, secondPeakStart: undefined,
        secondPeakEnd: undefined, peakWeekdaysOnly: undefined, peakMultiplier: undefined, occupancyMultiplier: undefined,
      }),
    );
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-occupancyThresholdPercent')).toHaveTextContent('85%');
    expect(screen.getByTestId('price-peakWindow')).toHaveTextContent('07:00 – 09:00, 17:00 – 19:00 (T2 – T6)');
    expect(screen.getByTestId('price-peakMultiplier')).toHaveTextContent('×1,2');
  });

  it.each([
    ['69', 'Ngưỡng phải là số nguyên từ 70 đến 95.'],
    ['96', 'Ngưỡng phải là số nguyên từ 70 đến 95.'],
    ['80,5', 'Vui lòng nhập số hợp lệ.'],
  ])('rejects occupancy threshold %s', async (value, message) => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Ngưỡng lấp đầy/), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a peak window that starts and ends at the same time', async () => {
    const update = vi.spyOn(ParkingLotService, 'updatePricing');
    render(<LotPricingPanel lotId="L" />);

    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));
    fireEvent.change(screen.getByLabelText(/Cao điểm 1 đến/), { target: { value: '07:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Giờ bắt đầu và giờ kết thúc cao điểm không được trùng nhau.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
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
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiên bản mới/ }));

    expect(await screen.findByText('Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.')).toBeInTheDocument();
    expect(screen.getByText('Giá quá lớn.')).toBeInTheDocument();
  });

  it('admin only sees the current tariff (only the lot owner changes prices)', async () => {
    loginAs('admin');
    render(<LotPricingPanel lotId="L" />);

    expect(await screen.findByTestId('price-hourlyPrice')).toHaveTextContent('10.000 ₫');
    expect(screen.queryByRole('button', { name: /Đổi giá/ })).not.toBeInTheDocument();
    expect(screen.getByText('Chỉ chủ bãi được đổi giá và xem lịch sử phiên bản.')).toBeInTheDocument();
    expect(ParkingLotService.getPricingHistory).not.toHaveBeenCalled();
  });
});
