export interface UserData {
  name: string;
  initials: string;
  emailMasked: string;
  phone: string;
  uid: string;
  appVersion: string;
  lastSync: string;
  ipAddress: string;
  location: string;
  debtAmount: number;
  debtLocation: string;
  notificationsCount: number;
  debtCount: number;
  passwordLastChanged: string;
  mfaEnabled: boolean;
  activeDevicesCount: number;
  devices: any[];
  transactions: any[];
}

const defaultUserData: UserData = {
  name: "",
  initials: "",
  emailMasked: "",
  phone: "",
  uid: "",
  appVersion: "",
  lastSync: "",
  ipAddress: "",
  location: "",
  debtAmount: 0,
  debtLocation: "",
  notificationsCount: 0,
  debtCount: 0,
  passwordLastChanged: "",
  mfaEnabled: false,
  activeDevicesCount: 0,
  devices: [],
  transactions: []
};

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

export const profileService = {
  getSectionData: async (_section: string) => {
    await delay(0);
    return defaultUserData;
  },
  updateProfile: async (updated: Partial<UserData>) => {
    await delay(0);
    Object.assign(defaultUserData, updated);
    return defaultUserData;
  },
  getMockDataSync: () => defaultUserData
};
