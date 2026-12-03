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
  /** Keeps actions starting with this text, e.g. "gate." */
  actionPrefix?: string;
  /** Keeps actions ending with this text, e.g. ".status.change" */
  actionSuffix?: string;
  entityType?: string;
  entityId?: string;
  outcome?: AuditOutcome;
  beforeId?: number;
  pageSize?: number;
}

export interface AuditActionCount {
  action: string;
  outcome: AuditOutcome;
  count: number;
}

export interface AuditSummary {
  fromUtc: string;
  toUtc: string;
  total: number;
  items: AuditActionCount[];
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

function toQuery(filter: AuditFilter): string {
  const query = new URLSearchParams();
  Object.entries(filter).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  return query.toString();
}

export async function listAuditLogs(module: AuditModule, filter: AuditFilter = {}): Promise<AuditPage> {
  const qs = toQuery(filter);
  const res = await CLIENTS[module].get<AuditPage>(`/audit-logs/${module}${qs ? `?${qs}` : ''}`);
  if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải nhật ký');
  return res.data;
}

export async function getAuditLog(module: AuditModule, id: number): Promise<AuditLogDto> {
  const res = await CLIENTS[module].get<AuditLogDto>(`/audit-logs/${module}/${id}`);
  if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải chi tiết');
  return res.data;
}

export async function summarizeAuditLogs(module: AuditModule, filter: AuditFilter = {}): Promise<AuditSummary> {
  const { beforeId: _beforeId, pageSize: _pageSize, ...rest } = filter;
  const qs = toQuery(rest);
  const res = await CLIENTS[module].get<AuditSummary>(`/audit-logs/${module}/summary${qs ? `?${qs}` : ''}`);
  if (!res.success || !res.data) throw new Error(res.message || 'Không thể tải thống kê nhật ký');
  return res.data;
}
