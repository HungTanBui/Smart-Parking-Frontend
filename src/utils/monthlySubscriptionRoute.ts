export function monthlySubscriptionRoute(lotId?: string): string {
  const params = new URLSearchParams({ tab: 'register' });
  if (lotId) {
    params.set('lotId', lotId);
  }
  return `/subscriptions?${params}`;
}
