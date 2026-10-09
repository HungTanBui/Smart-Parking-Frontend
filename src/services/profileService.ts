export interface UserData {
  name: string;
  initials: string;
  emailMasked: string;
  phone: string;
  uid: string;
  dob: string;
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

const mockUserData: UserData = {
  name: "Nguyễn Minh Anh",
  initials: "MA",
  emailMasked: "minhanh***@gmail.com",
  phone: "0914521778",
  uid: "#98421",
  dob: "14/11/1992",
  appVersion: "v0.0.1-exp",
  lastSync: "14:32:09",
  ipAddress: "118.69.124.90",
  location: "Hà Nội, VN",
  debtAmount: 120000,
  debtLocation: "Bãi xe Keangnam Hanoi Landmark (20/09/2026)",
  notificationsCount: 3,
  debtCount: 1,
  passwordLastChanged: "20/09/2026",
  mfaEnabled: true,
  activeDevicesCount: 2,
  devices: [
    {
      id: 1,
      name: "Chrome trên Windows 11",
      isCurrent: true,
      icon: "laptop_mac",
      details: "Hà Nội, Việt Nam · Hoạt động vừa xong · IP: 118.69.124.90"
    },
    {
      id: 2,
      name: "SpaceIn App · iPhone 15 Pro Max",
      isCurrent: false,
      icon: "phone_iphone",
      details: "Cầu Giấy, Hà Nội · Đăng nhập 3 giờ trước · iOS 18.2"
    }
  ],
  transactions: [
    {
      id: "SPVN-994821",
      date: "20/09/2026 · 14:10",
      location: "Keangnam Landmark 72 (Hầm B2)",
      plate: "30A-992.14",
      amount: 120000,
      status: "Chưa thanh toán",
      isDebt: true,
      hasVat: false
    },
    {
      id: "SPVN-992019",
      date: "18/09/2026 · 09:25",
      location: "Vincom Center Bà Triệu",
      plate: "30A-992.14",
      amount: 60000,
      status: "Thành công",
      isDebt: false,
      hasVat: true
    }
  ]
};

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

export const profileService = {
  getSectionData: async (section: string) => {
    await delay(0); // Simulate network latency
    return mockUserData;
  },
  updateProfile: async (updated: Partial<UserData>) => {
    await delay(0);
    Object.assign(mockUserData, updated);
    return mockUserData;
  },
  getMockDataSync: () => mockUserData // For header metadata
};