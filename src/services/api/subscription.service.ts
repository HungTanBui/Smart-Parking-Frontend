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

