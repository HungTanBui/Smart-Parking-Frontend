import { bookingApiClient, ApiResponse } from './apiClient';

export type SubscriptionPlanType = 'Fixed' | 'Random';

export type SubscriptionStatus = 'Pending' | 'Active' | 'Expired' | 'Cancelled' | 'Failed';

export interface SubscriptionOrderDto {
  id: string;
  orderCode: string;
  monthlySubscriptionId: string;
  orderType: 'Registration' | 'Renewal' | string;
  months: number;
  unitMonthlyFee: number;
  amount: number;
  newEndDate: string;
  status: 'Pending' | 'Paid' | 'Expired' | 'Cancelled' | 'Failed' | string;
  holdExpiresAt: string;
  remainingHoldSeconds: number;
  paidAt?: string | null;
}

export interface SubscriptionDto {
  id: string;
  subscriptionCode: string;
  parkingLotId: string;
  parkingLotName?: string | null;
  planType: SubscriptionPlanType | string;
  slotId?: string | null;
  slotCode?: string | null;
  plateNumber: string;
  vehicleType: string;
  startDate: string;
  endDate: string;
  totalMonths: number;
  monthlyFee: number;
  totalAmount: number;
  status: SubscriptionStatus | string;
  holdExpiresAt: string;
  remainingHoldSeconds: number;
  activatedAt?: string | null;
  cancelledAt?: string | null;
  pendingOrderId?: string | null;
  orders?: SubscriptionOrderDto[];
  cancellationRefundPercent?: number | null;
  refundAmount?: number | null;
  refundChannel?: 'Wallet' | 'CashCounter' | 'WalletAndCash' | 'None' | string | null;
}

const ONE_HOUR_MS = 60 * 60 * 1000;

/** BE refuses a driver's cancel within 15 minutes of start, matching hourly bookings. */
export const SUBSCRIPTION_CANCEL_CUTOFF_MS = 15 * 60 * 1000;

/** Refund rule for cancelling a paid subscription: 100% when more than 1 hour before startDate, else 0%. */
export const getSubscriptionCancelRefundRule = (
  sub: Pick<SubscriptionDto, 'startDate'>,
  nowMs = Date.now()
): { started: boolean; refundPercent: 0 | 100 } => {
  const startMs = Date.parse(sub.startDate);
  if (Number.isNaN(startMs)) return { started: false, refundPercent: 0 };
  return { started: nowMs >= startMs, refundPercent: startMs - nowMs > ONE_HOUR_MS ? 100 : 0 };
};

/** An active (paid) subscription can be cancelled until 15 minutes before its start time. */
export const isActiveSubscriptionCancellable = (
  sub: Pick<SubscriptionDto, 'status' | 'startDate'>,
  nowMs = Date.now()
): boolean => {
  if (sub.status !== 'Active') return false;
  const startMs = Date.parse(sub.startDate);
  return !Number.isNaN(startMs) && startMs - nowMs > SUBSCRIPTION_CANCEL_CUTOFF_MS;
};

/**
 * Determines whether a cancelled subscription was paid beforehand and whether it qualified for a refund
 * ('refunded' vs 'no_refund'). Returns null for unpaid or non-cancelled subscriptions.
 */
export function getPaidSubscriptionCancellationRefundOutcome(
  sub: Pick<
    SubscriptionDto,
    'status' | 'activatedAt' | 'cancelledAt' | 'startDate' | 'cancellationRefundPercent' | 'orders'
  >
): 'refunded' | 'no_refund' | null {
  if (sub.status !== 'Cancelled') {
    return null;
  }
  const hasPaidOrder = Boolean(sub.orders?.some((o) => o.status === 'Paid'));
  const wasPaid = Boolean(sub.activatedAt) || hasPaidOrder;
  if (!wasPaid) {
    return null;
  }
  if (typeof sub.cancellationRefundPercent === 'number') {
    return sub.cancellationRefundPercent > 0 ? 'refunded' : 'no_refund';
  }
  if (sub.cancelledAt) {
    const cancelledAtMs = Date.parse(sub.cancelledAt);
    if (Number.isFinite(cancelledAtMs)) {
      return getSubscriptionCancelRefundRule(sub, cancelledAtMs).refundPercent > 0
        ? 'refunded'
        : 'no_refund';
    }
  }
  return 'no_refund';
}

export interface SubscriptionQuoteDto {
  parkingLotId: string;
  planType: SubscriptionPlanType | string;
  startDate: string;
  endDate: string;
  months: number;
  monthlyFee: number;
  totalAmount: number;
  remainingRandomQuota?: number | null;
}

export interface PagedSubscriptionsResult {
  items: SubscriptionDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateSubscriptionPayload {
  parkingLotId: string;
  planType: SubscriptionPlanType;
  slotId?: string | null;
  plateNumber: string;
  vehicleType?: string;
  startDate: string;
  months: number;
}

export const subscriptionService = {
  async getQuote(
    lotId: string,
    planType: SubscriptionPlanType,
    startDateUtcIso: string,
    months: number
  ): Promise<ApiResponse<SubscriptionQuoteDto>> {
    const params = new URLSearchParams({
      lotId,
      planType,
      startDate: startDateUtcIso,
      months: String(months),
    });
    return bookingApiClient.get<SubscriptionQuoteDto>(`/subscriptions/quote?${params.toString()}`);
  },

  async createSubscription(
    payload: CreateSubscriptionPayload
  ): Promise<ApiResponse<SubscriptionDto>> {
    return bookingApiClient.post<SubscriptionDto>('/subscriptions', payload);
  },

  async getMySubscriptions(
    page = 1,
    pageSize = 20,
    status?: SubscriptionStatus
  ): Promise<ApiResponse<PagedSubscriptionsResult>> {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (status) {
      params.set('status', status);
    }
    return bookingApiClient.get<PagedSubscriptionsResult>(`/subscriptions/me?${params.toString()}`);
  },

  async getSubscriptionById(id: string): Promise<ApiResponse<SubscriptionDto>> {
    return bookingApiClient.get<SubscriptionDto>(`/subscriptions/${encodeURIComponent(id)}`);
  },

  async renewSubscription(
    id: string,
    months: number
  ): Promise<ApiResponse<SubscriptionOrderDto>> {
    return bookingApiClient.post<SubscriptionOrderDto>(
      `/subscriptions/${encodeURIComponent(id)}/renew`,
      { months }
    );
  },

  async confirmOrderPayment(orderId: string): Promise<ApiResponse<SubscriptionDto>> {
    return bookingApiClient.post<SubscriptionDto>(
      `/subscriptions/orders/${encodeURIComponent(orderId)}/confirm-payment`,
      {}
    );
  },

  async cancelSubscription(id: string): Promise<ApiResponse<SubscriptionDto>> {
    return bookingApiClient.post<SubscriptionDto>(
      `/subscriptions/${encodeURIComponent(id)}/cancel`,
      {}
    );
  },
};

