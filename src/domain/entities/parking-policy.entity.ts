// Per-lot parking policy and the customer's one-time consent.
// Mirrors the Parking API contract (plans/2026-11-17-per-lot-parking-policy.contract.md); JSON is camelCase.

/** One numbered clause. `body` is plain text: only `**bold**` and "\n" carry meaning, never HTML. */
export interface PolicyClause {
  title: string;
  body: string;
}

/** A published (or draft) policy version. `lotId` null = the SPACEIN default policy. */
export interface LotPolicy {
  policyVersionId: string;
  lotId: string | null;
  isDefault: boolean;
  versionNumber: number;
  title: string;
  clauses: PolicyClause[];
  /** ISO UTC with Z; null for a draft. */
  publishedAt: string | null;
}

/** Policy in force for a lot, seen by the signed-in customer. */
export interface CustomerLotPolicy extends LotPolicy {
  accepted: boolean;
  acceptedAt: string | null;
}

export interface LotPolicyDraft extends LotPolicy {
  updatedAt: string;
}

/** What the lot owner sees: the lot's own published version, its draft and the SPACEIN default in force. */
export interface ManagerLotPolicy {
  /** null = the lot uses the SPACEIN default policy. */
  published: LotPolicy | null;
  draft: LotPolicyDraft | null;
  defaultPolicy: LotPolicy;
}

export interface PolicyAcceptanceResult {
  policyVersionId: string;
  accepted: true;
  acceptedAt: string;
}

/** Published = the version in force; Superseded = replaced by a newer version or by the SPACEIN default. */
export type PolicyVersionStatus = 'Published' | 'Superseded';

/** One published version of the lot's own policy (newest first); drafts and SPACEIN versions are never listed. */
export interface PolicyHistoryItem {
  policyVersionId: string;
  versionNumber: number;
  title: string;
  status: PolicyVersionStatus;
  /** ISO UTC with Z. */
  publishedAt: string;
  /** When a newer version or the SPACEIN default replaced it; null while in force. */
  supersededAt: string | null;
  clauseCount: number;
  /** Customers who accepted exactly this version. */
  acceptanceCount: number;
}

/** Full text of one published version of the lot's own policy. */
export interface PolicyVersionDetail extends LotPolicy {
  status: PolicyVersionStatus;
  supersededAt: string | null;
  acceptanceCount: number;
  /** Hash of the published content, shown shortened so the owner can match it against a dispute record. */
  contentHash: string;
}

export interface SavePolicyDraftRequest {
  title: string;
  clauses: PolicyClause[];
}

/** Server-side validation limits (lengths are counted after trimming). */
export const POLICY_LIMITS = {
  titleMax: 200,
  clausesMin: 1,
  clausesMax: 30,
  clauseTitleMax: 200,
  clauseBodyMax: 2000,
} as const;

export const POLICY_ERROR_CODES = {
  versionOutdated: 'POLICY_VERSION_OUTDATED',
  draftNotFound: 'POLICY_DRAFT_NOT_FOUND',
  notAccepted: 'POLICY_NOT_ACCEPTED',
  versionNotFound: 'POLICY_VERSION_NOT_FOUND',
} as const;
