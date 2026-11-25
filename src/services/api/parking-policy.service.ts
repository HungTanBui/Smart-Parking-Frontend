import { ApiError, parkingApiClient, type ApiResponse } from './apiClient';
import { ParkingLotService } from './parking-lot.service';
import type {
  CustomerLotPolicy,
  ManagerLotPolicy,
  PolicyAcceptanceResult,
  PolicyHistoryItem,
  PolicyVersionDetail,
  SavePolicyDraftRequest,
} from '@/domain/entities/parking-policy.entity';

const customerPolicyUrl = (lotId: string) => `/parking-lots/${encodeURIComponent(lotId)}/policy`;
const managerPolicyUrl = (lotId: string) => `/manager/parking-lots/${encodeURIComponent(lotId)}/policy`;

/**
 * Every policy route answers with data; an empty body would otherwise reach the page as undefined
 * and be mistaken for a valid policy.
 */
const unwrap = <T>(response: ApiResponse<T>): T => {
  if (response?.data === undefined || response.data === null) {
    throw new ApiError(response?.message || 'Máy chủ không trả về dữ liệu chính sách bãi đỗ.');
  }
  return response.data;
};

/** Parking lot policy (Parking service) for the booking page and the lot owner's policy page. */
export const parkingPolicyService = {
  /** Policy in force for the lot plus whether the signed-in customer already accepted it. Accepts a lot code or Guid. */
  async getLotPolicy(lotIdOrCode: string): Promise<CustomerLotPolicy> {
    const lotId = await ParkingLotService.resolveLotId(lotIdOrCode);
    return unwrap(await parkingApiClient.get<CustomerLotPolicy>(customerPolicyUrl(lotId)));
  },

  /** Records the customer's consent; 400 POLICY_VERSION_OUTDATED when a newer version was published meanwhile. */
  async acceptLotPolicy(lotIdOrCode: string, policyVersionId: string): Promise<PolicyAcceptanceResult> {
    const lotId = await ParkingLotService.resolveLotId(lotIdOrCode);
    return unwrap(
      await parkingApiClient.post<PolicyAcceptanceResult>(`${customerPolicyUrl(lotId)}/acceptances`, { policyVersionId })
    );
  },

  async getManagerPolicy(lotId: string): Promise<ManagerLotPolicy> {
    return unwrap(await parkingApiClient.get<ManagerLotPolicy>(managerPolicyUrl(lotId)));
  },

  async saveDraft(lotId: string, request: SavePolicyDraftRequest): Promise<ManagerLotPolicy> {
    return unwrap(await parkingApiClient.put<ManagerLotPolicy>(`${managerPolicyUrl(lotId)}/draft`, request));
  },

  /** 400 POLICY_DRAFT_NOT_FOUND when there is no draft to publish. */
  async publishDraft(lotId: string): Promise<ManagerLotPolicy> {
    return unwrap(await parkingApiClient.post<ManagerLotPolicy>(`${managerPolicyUrl(lotId)}/publish`));
  },

  async discardDraft(lotId: string): Promise<ManagerLotPolicy> {
    return unwrap(await parkingApiClient.delete<ManagerLotPolicy>(`${managerPolicyUrl(lotId)}/draft`));
  },

  /** Drops the lot's own policy (it becomes superseded) so the lot falls back to the SPACEIN default. */
  async resetToDefault(lotId: string): Promise<ManagerLotPolicy> {
    return unwrap(await parkingApiClient.delete<ManagerLotPolicy>(managerPolicyUrl(lotId)));
  },

  /** The lot's own published versions, newest first; [] when the lot never published one. */
  async getPolicyHistory(lotId: string): Promise<PolicyHistoryItem[]> {
    return unwrap(await parkingApiClient.get<PolicyHistoryItem[]>(`${managerPolicyUrl(lotId)}/history`));
  },

  /** Full text of one published version; 404 POLICY_VERSION_NOT_FOUND for a draft, a SPACEIN version or another lot's version. */
  async getPolicyVersion(lotId: string, policyVersionId: string): Promise<PolicyVersionDetail> {
    return unwrap(
      await parkingApiClient.get<PolicyVersionDetail>(`${managerPolicyUrl(lotId)}/versions/${encodeURIComponent(policyVersionId)}`)
    );
  },
};
