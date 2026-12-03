// Staff on duty at one lot, for its owner (Manager): /api/v1/manager/parking-lots/{lotId}/staff
// Names come from Identity; directoryAvailable = false when they could not be loaded.

export interface LotStaffMember {
  staffUserId: string;
  fullName: string | null;
  phoneNumber: string | null;
  /** false = account locked (still assigned) */
  isActive: boolean;
  /** ISO UTC with Z */
  assignedFrom: string;
  note: string | null;
  /** ISO UTC with Z when the account was created */
  accountCreatedAt?: string | null;
  avatarUrl?: string | null;
}

/** A staff account the owner can assign (active Staff, on duty nowhere): GET /api/v1/manager/staff/available */
export interface AvailableStaff {
  staffUserId: string;
  fullName: string;
  phoneNumber: string | null;
}

export interface LotStaff {
  lotId: string;
  staff: LotStaffMember[];
  directoryAvailable: boolean;
}
