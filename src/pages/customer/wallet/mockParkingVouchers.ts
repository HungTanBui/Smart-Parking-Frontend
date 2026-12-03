import type { LoyaltyVoucherPackage, RedeemedVoucher } from '@/domain/entities/wallet.entity';

export interface ParkingVoucher {
  code: string;
  discount: string;
  desc: string;
  expiry: string;
  minOrder: string;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  maxDiscount?: number;
  minOrderAmount?: number;
  lotMatchKeywords?: string[];
  requiredPaymentMethod?: 'wallet';
  source?: 'redeemed' | 'system';
  pointsCost?: number;
}

/** Danh mục gói voucher quy đổi từ điểm thưởng SPACEIN Points (tỷ lệ 10 điểm = 1.000 ₫). */
export const LOYALTY_VOUCHER_PACKAGES: LoyaltyVoucherPackage[] = [
  {
    tierKey: 'VOUCHER_5K',
    codePrefix: 'SP5K',
    pointsCost: 50,
    discountAmount: 5000,
    minOrderAmount: 15000,
    validityDays: 30,
    title: 'Voucher giảm 5.000 ₫',
    description: 'Giảm trực tiếp 5.000 ₫ cho đơn đặt chỗ từ 15.000 ₫ tại tất cả bãi đỗ SPACEIN.',
    valueText: '5.000 ₫',
    minOrderText: 'Đơn từ 15.000 ₫',
    badge: 'Khởi đầu',
  },
  {
    tierKey: 'VOUCHER_10K',
    codePrefix: 'SP10K',
    pointsCost: 100,
    discountAmount: 10000,
    minOrderAmount: 30000,
    validityDays: 30,
    title: 'Voucher giảm 10.000 ₫',
    description: 'Giảm trực tiếp 10.000 ₫ cho đơn đặt chỗ từ 30.000 ₫ tại tất cả bãi đỗ SPACEIN.',
    valueText: '10.000 ₫',
    minOrderText: 'Đơn từ 30.000 ₫',
    badge: 'Phổ biến nhất',
  },
  {
    tierKey: 'VOUCHER_20K',
    codePrefix: 'SP20K',
    pointsCost: 200,
    discountAmount: 20000,
    minOrderAmount: 50000,
    validityDays: 30,
    title: 'Voucher giảm 20.000 ₫',
    description: 'Giảm trực tiếp 20.000 ₫ cho đơn đặt chỗ từ 50.000 ₫ tại tất cả bãi đỗ SPACEIN.',
    valueText: '20.000 ₫',
    minOrderText: 'Đơn từ 50.000 ₫',
    badge: 'Ưu đãi cao',
  },
];

/** Converts a user-owned redeemed loyalty voucher into a checkout-evaluable ParkingVoucher. */
export function redeemedVoucherToParkingVoucher(voucher: RedeemedVoucher): ParkingVoucher {
  const expDate = new Date(voucher.expiresAt);
  const formattedExp = Number.isNaN(expDate.getTime())
    ? '30 ngày'
    : expDate.toLocaleDateString('vi-VN');
  return {
    code: voucher.code,
    discount: `Giảm ${voucher.discountAmount.toLocaleString('vi-VN')} ₫`,
    desc: voucher.description || `Voucher đổi điểm thưởng (${voucher.pointsCost} pts) — áp dụng mọi bãi đỗ SPACEIN`,
    expiry: `Hạn dùng: ${formattedExp}`,
    minOrder:
      voucher.minOrderAmount > 0
        ? `Đơn từ ${voucher.minOrderAmount.toLocaleString('vi-VN')} ₫`
        : 'Mọi đơn đặt chỗ',
    discountType: 'fixed',
    discountValue: voucher.discountAmount,
    minOrderAmount: voucher.minOrderAmount,
    source: 'redeemed',
    pointsCost: voucher.pointsCost,
  };
}

export const mockParkingVouchers: ParkingVoucher[] = [
  {
    code: 'SPACEIN20K',
    discount: 'Giảm 20.000 ₫',
    desc: 'Áp dụng cho lượt gửi xe đầu tuần tại tất cả các bãi đỗ SPACEIN',
    expiry: 'Hạn dùng: 30/11/2026',
    minOrder: 'Đơn từ 40.000 ₫',
    discountType: 'fixed',
    discountValue: 20000,
    minOrderAmount: 40000,
  },
  {
    code: 'HAMC50',
    discount: 'Giảm 50%',
    desc: 'Ưu đãi dành riêng cho khách hàng gửi xe tại Bãi xe ngầm C (Lê Duẩn)',
    expiry: 'Hạn dùng: 15/12/2026',
    minOrder: 'Tối đa giảm 30.000 ₫',
    discountType: 'percent',
    discountValue: 50,
    maxDiscount: 30000,
    lotMatchKeywords: ['ngầm c', 'ngam c', 'underground', 'ham-c', 'lot-underground', 'le duan', 'lê duẩn'],
  },
  {
    code: 'VNPAY5K',
    discount: 'Giảm 5.000 ₫',
    desc: 'Giảm trực tiếp khi thanh toán tiền giữ xe bằng SPACEIN PAY',
    expiry: 'Hạn dùng: Vô thời hạn',
    minOrder: 'Mọi đơn đặt chỗ',
    discountType: 'fixed',
    discountValue: 5000,
    requiredPaymentMethod: 'wallet',
  },
];

export interface VoucherEvaluationResult {
  eligible: boolean;
  reason?: string;
  discountAmount: number;
}

/** Evaluates whether a parking voucher applies to the current booking and returns the discounted VND amount. */
export function evaluateParkingVoucher(
  voucher: ParkingVoucher,
  ctx: {
    subtotal: number;
    lotId?: string;
    lotName?: string;
    paymentMethod?: 'payos' | 'wallet' | 'vnpay';
  }
): VoucherEvaluationResult {
  const safeSubtotal = Math.max(0, ctx.subtotal || 0);
  if (safeSubtotal <= 0) {
    return { eligible: false, reason: 'Chưa có giá trị đơn hàng hợp lệ', discountAmount: 0 };
  }

  if (voucher.minOrderAmount && safeSubtotal < voucher.minOrderAmount) {
    return {
      eligible: false,
      reason: `Áp dụng cho đơn từ ${voucher.minOrderAmount.toLocaleString('vi-VN')} VND`,
      discountAmount: 0,
    };
  }

  if (voucher.lotMatchKeywords && voucher.lotMatchKeywords.length > 0) {
    const lotHaystack = `${ctx.lotId || ''} ${ctx.lotName || ''}`.toLowerCase();
    const matched = voucher.lotMatchKeywords.some((kw) => lotHaystack.includes(kw));
    if (!matched) {
      return {
        eligible: false,
        reason: 'Chỉ áp dụng tại Bãi xe ngầm C (Lê Duẩn)',
        discountAmount: 0,
      };
    }
  }

  if (voucher.requiredPaymentMethod && ctx.paymentMethod !== voucher.requiredPaymentMethod) {
    return {
      eligible: false,
      reason: 'Chỉ áp dụng khi thanh toán bằng Ví SPACEIN',
      discountAmount: 0,
    };
  }

  const rawDiscount =
    voucher.discountType === 'fixed'
      ? voucher.discountValue
      : Math.round((safeSubtotal * voucher.discountValue) / 100);
  const capped = voucher.maxDiscount ? Math.min(rawDiscount, voucher.maxDiscount) : rawDiscount;
  return {
    eligible: true,
    discountAmount: Math.min(safeSubtotal, Math.max(0, capped)),
  };
}
