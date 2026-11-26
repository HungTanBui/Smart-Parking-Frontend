import {
  apiClient,
  bookingApiClient,
  parkingApiClient,
  paymentApiClient,
  sessionApiClient,
  workforceApiClient,
} from './apiClient';

export type AuditModule = 'identity' | 'parking' | 'session' | 'payment' | 'booking' | 'workforce';
export type AuditOutcome = 'Success' | 'Denied' | 'Failed';

export interface AuditLogDto {
  id: number;
  occurredAtUtc: string;
  actorUserId: string | null;
  actorRole: string | null;
  lotId: string | null;
  module: AuditModule;
  action: string;
  entityType: string;
  entityId: string | null;
  outcome: AuditOutcome;
  errorCode: string | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  changes: string | null;
}

export interface AuditPage {
  items: AuditLogDto[];
  nextBeforeId: number | null;
}

export interface AuditFilter {
  fromUtc?: string;
  toUtc?: string;
  lotId?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  outcome?: AuditOutcome;
  beforeId?: number;
  pageSize?: number;
}

// Each service owns its audit table, so each module is read through that service's client (direct or via gateway per .env).
const CLIENTS = {
  identity: apiClient,
  parking: parkingApiClient,
  session: sessionApiClient,
  payment: paymentApiClient,
  booking: bookingApiClient,
  workforce: workforceApiClient,
} as const;

export async function listAuditLogs(module: AuditModule, filter: AuditFilter = {}): Promise<AuditPage> {
  const query = new URLSearchParams();
  Object.entries(filter).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  const qs = query.toString();
  const res = await CLIENTS[module].get<AuditPage>(`/audit-logs/${module}${qs ? `?${qs}` : ''}`);
  if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải nhật ký');
  return res.data;
}

export async function getAuditLog(module: AuditModule, id: number): Promise<AuditLogDto> {
  const res = await CLIENTS[module].get<AuditLogDto>(`/audit-logs/${module}/${id}`);
  if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải chi tiết');
  return res.data;
}
