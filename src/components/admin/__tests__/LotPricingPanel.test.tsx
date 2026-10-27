import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
    // 01:00 UTC = 08:00 giờ Việt Nam
    expect(screen.getByTestId('pricing-version-3')).toHaveTextContent('Hẹn giờ');
    expect(screen.getByTestId('pricing-version-3')).toHaveTextContent('08:00');
    expect(screen.getByTestId('pricing-version-1')).toHaveTextContent('Đang áp dụng');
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
      maxDynamicMultiplier: 1.5, overnightStart: '22:00', overnightEnd: '06:00', effectiveFrom: null,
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
