import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  subscriptionService,
  getSubscriptionCancelRefundRule,
  isActiveSubscriptionCancellable,
  getPaidSubscriptionCancellationRefundOutcome,
  type SubscriptionDto,
} from '../subscription.service';
import { bookingApiClient } from '../apiClient';

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.parse('2026-11-20T10:00:00Z');

const makeSubscription = (overrides: Partial<SubscriptionDto> = {}): SubscriptionDto => ({
  id: 'sub-1',
  subscriptionCode: 'SUB001',
  parkingLotId: 'lot-1',
  planType: 'Fixed',
  plateNumber: '59A-12345',
  vehicleType: 'car',
  startDate: '2026-11-25T10:00:00Z',
  endDate: '2026-12-25T10:00:00Z',
  totalMonths: 1,
  monthlyFee: 1000000,
  totalAmount: 1000000,
  status: 'Active',
  holdExpiresAt: '2026-11-20T10:15:00Z',
  remainingHoldSeconds: 900,
  ...overrides,
});

describe('subscriptionService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('builds the quote query with every requested parameter', async () => {
    // Arrange
    const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.getQuote('lot-1', 'Random', '2026-11-25T10:00:00Z', 3);

    // Assert
    expect(getSpy).toHaveBeenCalledWith(
      `/subscriptions/quote?lotId=lot-1&planType=Random&startDate=${encodeURIComponent('2026-11-25T10:00:00Z')}&months=3`
    );
  });

  it('creates a subscription with the payload it is given', async () => {
    // Arrange
    const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValue({ success: true, message: 'OK' } as any);
    const payload = {
      parkingLotId: 'lot-1',
      planType: 'Random' as const,
      plateNumber: '59A-12345',
      startDate: '2026-11-25T10:00:00Z',
      months: 2,
    };

    // Act
    await subscriptionService.createSubscription(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/subscriptions', payload);
  });

  it('lists the current user subscriptions with default paging', async () => {
    // Arrange
    const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.getMySubscriptions();

    // Assert
    expect(getSpy).toHaveBeenCalledWith('/subscriptions/me?page=1&pageSize=20');
  });

  it('adds the status filter when one is given', async () => {
    // Arrange
    const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.getMySubscriptions(2, 5, 'Expired');

    // Assert
    expect(getSpy).toHaveBeenCalledWith('/subscriptions/me?page=2&pageSize=5&status=Expired');
  });

  it('encodes the subscription id when fetching one subscription', async () => {
    // Arrange
    const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.getSubscriptionById('sub/1');

    // Assert
    expect(getSpy).toHaveBeenCalledWith('/subscriptions/sub%2F1');
  });

  it('renews a subscription for the requested number of months', async () => {
    // Arrange
    const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.renewSubscription('sub-1', 6);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/subscriptions/sub-1/renew', { months: 6 });
  });

  it('confirms an order payment with an empty body', async () => {
    // Arrange
    const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.confirmOrderPayment('order-9');

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/subscriptions/orders/order-9/confirm-payment', {});
  });

  it('cancels a subscription with an empty body', async () => {
    // Arrange
    const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await subscriptionService.cancelSubscription('sub-1');

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/subscriptions/sub-1/cancel', {});
  });
});

describe('getSubscriptionCancelRefundRule', () => {
  it('gives a full refund when cancelling more than an hour before the start date', () => {
    const sub = makeSubscription({ startDate: new Date(NOW + 2 * HOUR_MS).toISOString() });

    expect(getSubscriptionCancelRefundRule(sub, NOW)).toEqual({ started: false, refundPercent: 100 });
  });

  it('gives no refund within the last hour before the start date', () => {
    const sub = makeSubscription({ startDate: new Date(NOW + HOUR_MS / 2).toISOString() });

    expect(getSubscriptionCancelRefundRule(sub, NOW)).toEqual({ started: false, refundPercent: 0 });
  });

  it('reports a started subscription with no refund once the start time has passed', () => {
    const sub = makeSubscription({ startDate: new Date(NOW - HOUR_MS).toISOString() });

    expect(getSubscriptionCancelRefundRule(sub, NOW)).toEqual({ started: true, refundPercent: 0 });
  });

  it('treats an unreadable start date as not started and not refundable', () => {
    const sub = makeSubscription({ startDate: 'not-a-date' });

    expect(getSubscriptionCancelRefundRule(sub, NOW)).toEqual({ started: false, refundPercent: 0 });
  });
});

describe('isActiveSubscriptionCancellable', () => {
  it('allows cancelling an active subscription more than 15 minutes before it starts', () => {
    const sub = makeSubscription({ startDate: new Date(NOW + HOUR_MS).toISOString() });

    expect(isActiveSubscriptionCancellable(sub, NOW)).toBe(true);
  });

  it('refuses to cancel inside the 15 minute cut-off', () => {
    const sub = makeSubscription({ startDate: new Date(NOW + 10 * 60 * 1000).toISOString() });

    expect(isActiveSubscriptionCancellable(sub, NOW)).toBe(false);
  });

  it('refuses to cancel subscriptions that are not active', () => {
    const sub = makeSubscription({ status: 'Pending', startDate: new Date(NOW + 2 * HOUR_MS).toISOString() });

    expect(isActiveSubscriptionCancellable(sub, NOW)).toBe(false);
  });

  it('refuses to cancel when the start date cannot be read', () => {
    const sub = makeSubscription({ startDate: 'bad-date' });

    expect(isActiveSubscriptionCancellable(sub, NOW)).toBe(false);
  });
});

describe('getPaidSubscriptionCancellationRefundOutcome', () => {
  it('returns null for subscriptions that were not cancelled', () => {
    expect(getPaidSubscriptionCancellationRefundOutcome(makeSubscription({ status: 'Active' }))).toBeNull();
  });

  it('returns null for a cancelled subscription that never had a payment', () => {
    const sub = makeSubscription({ status: 'Cancelled', activatedAt: null, orders: [] });

    expect(getPaidSubscriptionCancellationRefundOutcome(sub)).toBeNull();
  });

  it('uses the recorded refund percentage when it was paid', () => {
    const refunded = makeSubscription({ status: 'Cancelled', activatedAt: '2026-11-01T00:00:00Z', cancellationRefundPercent: 100 });

    expect(getPaidSubscriptionCancellationRefundOutcome(refunded)).toBe('refunded');
  });

  it('reports no refund when the paid subscription had a zero percentage', () => {
    const sub = makeSubscription({ status: 'Cancelled', activatedAt: '2026-11-01T00:00:00Z', cancellationRefundPercent: 0 });

    expect(getPaidSubscriptionCancellationRefundOutcome(sub)).toBe('no_refund');
  });

  it('treats a paid order as proof of payment when no activation time is saved', () => {
    const sub = makeSubscription({
      status: 'Cancelled',
      activatedAt: null,
      cancellationRefundPercent: 100,
      orders: [
        {
          id: 'o-1',
          orderCode: 'O1',
          monthlySubscriptionId: 'sub-1',
          orderType: 'Registration',
          months: 1,
          unitMonthlyFee: 1000000,
          amount: 1000000,
          newEndDate: '2026-12-25T10:00:00Z',
          status: 'Paid',
          holdExpiresAt: '2026-11-20T10:15:00Z',
          remainingHoldSeconds: 900,
        },
      ],
    });

    expect(getPaidSubscriptionCancellationRefundOutcome(sub)).toBe('refunded');
  });

  it('derives the refund from the cancellation time when no percentage is recorded', () => {
    const cancelledEarly = makeSubscription({
      status: 'Cancelled',
      activatedAt: '2026-11-01T00:00:00Z',
      startDate: new Date(NOW + 2 * HOUR_MS).toISOString(),
      cancelledAt: new Date(NOW).toISOString(),
    });

    expect(getPaidSubscriptionCancellationRefundOutcome(cancelledEarly)).toBe('refunded');
  });

  it('reports no refund when cancellation happened inside the last hour', () => {
    const cancelledLate = makeSubscription({
      status: 'Cancelled',
      activatedAt: '2026-11-01T00:00:00Z',
      startDate: new Date(NOW + 30 * 60 * 1000).toISOString(),
      cancelledAt: new Date(NOW).toISOString(),
    });

    expect(getPaidSubscriptionCancellationRefundOutcome(cancelledLate)).toBe('no_refund');
  });

  it('reports no refund when the cancellation time cannot be read', () => {
    const sub = makeSubscription({
      status: 'Cancelled',
      activatedAt: '2026-11-01T00:00:00Z',
      cancelledAt: 'not-a-date',
    });

    expect(getPaidSubscriptionCancellationRefundOutcome(sub)).toBe('no_refund');
  });

  it('reports no refund when there is neither a percentage nor a cancellation time', () => {
    const sub = makeSubscription({
      status: 'Cancelled',
      activatedAt: '2026-11-01T00:00:00Z',
      cancelledAt: null,
    });

    expect(getPaidSubscriptionCancellationRefundOutcome(sub)).toBe('no_refund');
  });
});
