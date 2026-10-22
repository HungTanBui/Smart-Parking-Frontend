// Bảng giá dịch vụ bãi đỗ (LotPricingPolicy)
// Đồng bộ với Entity Framework: SmartParking.Parking.Domain.Entities.LotPricingPolicy

export interface LotPricingPolicy {
  id: string;
  parkingLotId: string;
  version: number;
  effectiveFrom: string; // ISO UTC
  isCurrent?: boolean;
  isScheduled?: boolean;
  currency?: string; // 'VND'
  graceMinutes: number; // Mặc định 15
  roundingMinutes: number; // Mặc định 15
  firstBlockMinutes: number; // Mặc định 90
  firstBlockPrice: number; // VNĐ, mặc định 30000
  hourlyPrice: number; // VNĐ/h (Ô tô), mặc định 10000
  hourlyMotorbikePrice?: number; // VNĐ/h (Xe máy), mặc định 5000
  extendedBlockMinutes: number; // Mặc định 720 (12h)
  extendedBlockPrice: number; // VNĐ, mặc định 75000
  overnightFee: number; // VNĐ (Ô tô), mặc định 50000
  overnightMotorbikeFee?: number; // VNĐ (Xe máy), mặc định 25000
  overnightStart: string; // 'HH:mm', mặc định '22:00'
  overnightEnd: string; // 'HH:mm', mặc định '06:00'
  monthlyFee: number; // VNĐ, mặc định 1600000
  maxDynamicMultiplier: number; // Mặc định 1.50
  createdAt?: string;
  createdBy?: string | null;
}

export type PricingPolicyDto = LotPricingPolicy;

export interface UpdatePricingRequest {
  effectiveFrom?: string | null; // ISO UTC hoặc null (áp dụng ngay)
  graceMinutes?: number;
  roundingMinutes?: number;
  firstBlockMinutes?: number;
  firstBlockPrice?: number;
  hourlyPrice?: number;
  hourlyMotorbikePrice?: number;
  extendedBlockMinutes?: number;
  extendedBlockPrice?: number;
  overnightFee?: number;
  overnightMotorbikeFee?: number;
  overnightStart?: string;
  overnightEnd?: string;
  monthlyFee?: number;
  maxDynamicMultiplier?: number;
}
