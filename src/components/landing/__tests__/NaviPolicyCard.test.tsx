import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NaviPolicyCard } from '../NaviPolicyCard';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { ApiError } from '@/services/api/apiClient';
import type { CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';

vi.mock('@/services/api/parking-policy.service', () => ({
  parkingPolicyService: { getLotPolicy: vi.fn(), acceptLotPolicy: vi.fn() },
}));

const policy = (over: Partial<CustomerLotPolicy> = {}): CustomerLotPolicy => ({
  policyVersionId: 'v1',
  lotId: 'g1',
  isDefault: false,
  versionNumber: 1,
  title: 'Chính sách Bãi D',
  clauses: [{ title: 'Giữ chỗ', body: 'Giữ chỗ 15 phút.' }],
  publishedAt: '2026-12-01T00:00:00Z',
  accepted: false,
  acceptedAt: null,
  ...over,
});

describe('NaviPolicyCard', () => {
  const getPolicy = vi.mocked(parkingPolicyService.getLotPolicy);
  const accept = vi.mocked(parkingPolicyService.acceptLotPolicy);
  const props = () => ({ lotCode: 'lot-d', label: 'Xem chính sách', onAccepted: vi.fn(), onOpenBookingPage: vi.fn() });

  beforeEach(() => {
    getPolicy.mockReset();
    accept.mockReset();
  });

  it('accepts only after the user ticks, then continues the booking', async () => {
    getPolicy.mockResolvedValue(policy());
    accept.mockResolvedValue({ policyVersionId: 'v1', accepted: true, acceptedAt: '2026-12-04T02:00:00Z' });
    const p = props();
    render(<NaviPolicyCard {...p} />);

    const button = await screen.findByRole('button', { name: /Đồng ý và tiếp tục/ });
    expect(screen.getByText('Giữ chỗ 15 phút.')).toBeInTheDocument();
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đã đọc và đồng ý/ }));
    fireEvent.click(button);

    await waitFor(() => expect(p.onAccepted).toHaveBeenCalledTimes(1));
    expect(accept).toHaveBeenCalledWith('lot-d', 'v1');
    expect(screen.getByText('Bạn đã đồng ý chính sách bãi đỗ này.')).toBeInTheDocument();
  });

  it('reloads and asks again when a newer version was published meanwhile', async () => {
    getPolicy.mockResolvedValueOnce(policy()).mockResolvedValueOnce(policy({ policyVersionId: 'v2', title: 'Chính sách mới' }));
    accept.mockRejectedValue(new ApiError('outdated', 400, undefined, 'POLICY_VERSION_OUTDATED'));
    const p = props();
    render(<NaviPolicyCard {...p} />);

    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý và tiếp tục/ }));

    expect(await screen.findByText('Chính sách mới')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('cập nhật chính sách mới');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(p.onAccepted).not.toHaveBeenCalled();
  });

  it('falls back to the booking page when the policy cannot be loaded', async () => {
    getPolicy.mockRejectedValue(new Error('down'));
    const p = props();
    render(<NaviPolicyCard {...p} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Xem chính sách' }));
    expect(p.onOpenBookingPage).toHaveBeenCalled();
  });
});
