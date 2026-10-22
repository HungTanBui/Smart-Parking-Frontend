import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { makePricing } from './fixtures';
import { toPricingFormState, toPricingValues, validatePricingForm } from '../pricingForm';

vi.mock('@/services/api/parking-lot.service', () => ({
  parkingLotAdminService: {
    getPricing: vi.fn(),
    getPricingHistory: vi.fn(),
    updatePricing: vi.fn(),
  },
}));

import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import LotPricingTab from '../LotPricingTab';

const service = vi.mocked(parkingLotAdminService);

describe('LotPricingTab', () => {
  beforeEach(() => {
    service.getPricing.mockResolvedValue(makePricing({ version: 2, hourlyPrice: 12000 }));
    service.getPricingHistory.mockResolvedValue([
      makePricing({ id: 'p3', version: 3, isCurrent: false, isScheduled: true, hourlyPrice: 15000, effectiveFrom: '2026-10-25T01:00:00Z' }),
      makePricing({ id: 'p2', version: 2, hourlyPrice: 12000 }),
      makePricing({ id: 'p1', version: 1, isCurrent: false }),
    ]);
  });

  it('formats the current tariff in VND and minutes', async () => {
    render(<LotPricingTab lotId="lot-1" canManage />);

    const current = await screen.findByTestId('current-pricing');
    expect(current).toHaveTextContent('30.000 ₫');
    expect(current).toHaveTextContent('Block đầu (90 phút)');
    expect(current).toHaveTextContent('12.000 ₫');
    expect(current).toHaveTextContent('75.000 ₫ / 720 phút (12 giờ)');
    expect(current).toHaveTextContent('1.600.000 ₫');
    expect(current).toHaveTextContent('22:00 – 06:00');
    expect(current).toHaveTextContent('×1,5');
    expect(screen.getByText(/phiên bản 2/)).toBeInTheDocument();
  });

  it('admin sees the history newest first with version states', async () => {
    render(<LotPricingTab lotId="lot-1" canManage />);

    const rows = await screen.findAllByTestId(/pricing-version-/);
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual(['pricing-version-3', 'pricing-version-2', 'pricing-version-1']);
    expect(within(rows[0]).getByText('Hẹn giờ')).toBeInTheDocument();
    expect(within(rows[0]).getByText('08:00 25/10/2026')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Đang áp dụng')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Hết hiệu lực')).toBeInTheDocument();
  });

  it('manager sees the current tariff only: no "Đổi giá", no history call', async () => {
    render(<LotPricingTab lotId="lot-1" canManage={false} />);

    await screen.findByTestId('current-pricing');
    expect(screen.queryByRole('button', { name: /Đổi giá/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Lịch sử phiên bản')).not.toBeInTheDocument();
    expect(service.getPricingHistory).not.toHaveBeenCalled();
  });

  it('"Đổi giá" creates a new version applied now and reloads', async () => {
    service.updatePricing.mockResolvedValue(makePricing({ version: 3, hourlyPrice: 15000 }));
    render(<LotPricingTab lotId="lot-1" canManage />);
    fireEvent.click(await screen.findByRole('button', { name: /Đổi giá/ }));

    expect(screen.getByLabelText(/Giá mỗi giờ tiếp theo/)).toHaveValue('12000');
    fireEvent.change(screen.getByLabelText(/Giá mỗi giờ tiếp theo/), { target: { value: '15.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }));

    await waitFor(() => expect(service.updatePricing).toHaveBeenCalledWith('lot-1', expect.objectContaining({ hourlyPrice: 15000, effectiveFrom: null })));
    expect(await screen.findByText('Đã tạo phiên bản 3, áp dụng ngay.')).toBeInTheDocument();
    await waitFor(() => expect(service.getPricing).toHaveBeenCalledTimes(2));
  });
});

describe('pricing form rules', () => {
  const now = new Date('2026-10-19T13:00:00Z');

  it('validates like the backend', () => {
    const form = toPricingFormState(makePricing(), now);
    expect(validatePricingForm(form, now)).toEqual({});

    const bad = { ...form, numbers: { ...form.numbers, hourlyPrice: '-1', graceMinutes: '0', firstBlockMinutes: '1440', maxDynamicMultiplier: '1.6' } };
    expect(Object.keys(validatePricingForm(bad, now)).sort()).toEqual(['firstBlockMinutes', 'graceMinutes', 'hourlyPrice', 'maxDynamicMultiplier']);

    expect(validatePricingForm({ ...form, overnightEnd: '22:00' }, now)).toHaveProperty('overnightEnd');
  });

  it('scheduled time is entered in Vietnam time, must be in the future, and is sent as UTC', () => {
    const form = { ...toPricingFormState(makePricing(), now), applyNow: false };
    expect(validatePricingForm({ ...form, effectiveFromVn: '2026-10-19T19:00' }, now)).toHaveProperty('effectiveFrom'); // 12:00Z < now
    expect(validatePricingForm({ ...form, effectiveFromVn: '2026-10-21T08:00' }, now)).toEqual({});
    expect(toPricingValues({ ...form, effectiveFromVn: '2026-10-21T08:00' }).effectiveFrom).toBe('2026-10-21T01:00:00.000Z');
    expect(toPricingValues({ ...form, applyNow: true }).effectiveFrom).toBeNull();
  });
});
