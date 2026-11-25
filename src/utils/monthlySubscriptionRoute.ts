export function monthlySubscriptionRoute(lotId?: string, slotId?: string): string {
  const params = new URLSearchParams({ tab: 'register' });
  if (lotId) {
    params.set('lotId', lotId);
    if (slotId) params.set('slotId', slotId);
  }
  return `/subscriptions?${params}`;
}
