/** One readable "label: value" line of an audit row's before/after snapshot. */
export interface ChangeLine {
  label: string;
  value: string;
}

const labels: Record<string, string> = {
  status: 'Trạng thái',
  transactionReference: 'Mã giao dịch',
  orderReferenceId: 'Mã tham chiếu',
  paymentId: 'Mã thanh toán',
  amount: 'Số tiền',
  amountVnd: 'Số tiền',
  feeVnd: 'Phí',
  chargedFeeVnd: 'Phí đã thu',
  computedFeeVnd: 'Phí tính theo bảng giá',
  totalFeeVnd: 'Tổng phí',
  totalAmount: 'Tổng tiền',
  paymentMethod: 'Phương thức thanh toán',
  method: 'Phương thức thanh toán',
  paymentType: 'Loại thanh toán',
  responseCode: 'Mã phản hồi cổng thanh toán',
  hasFailureReason: 'Có lý do lỗi',
  autoRecordedOnCheckOut: 'Ghi tự động khi xe ra',
  autoPay: 'Tự trừ tiền',
  feePendingReconciliation: 'Phí chờ đối soát',
  checkoutPaymentStatus: 'Trạng thái thanh toán khi ra',
  sessionId: 'Mã phiên',
  sessionCode: 'Mã phiên',
  plate: 'Biển số',
  slotCode: 'Ô đỗ',
  confidence: 'Độ tin cậy nhận diện',
  trigger: 'Lý do mở cổng',
  message: 'Thông báo',
  reservationId: 'Mã đặt chỗ',
  reservationCode: 'Mã đặt chỗ',
  subscriptionCode: 'Mã vé tháng',
  planType: 'Gói',
  endDate: 'Ngày hết hạn',
  cancellationRefundPercent: 'Tỉ lệ hoàn khi huỷ (%)',
  orderCode: 'Mã đơn',
  orderType: 'Loại đơn',
  months: 'Số tháng',
  monthlySubscriptionId: 'Mã vé tháng',
  transactionType: 'Loại giao dịch ví',
  referenceId: 'Mã tham chiếu',
};

const statuses: Record<string, string> = {
  Pending: 'Chờ xử lý',
  Processing: 'Đang xử lý',
  Active: 'Đang hoạt động',
  Confirmed: 'Đã xác nhận',
  Completed: 'Hoàn tất',
  Success: 'Hoàn tất',
  Paid: 'Đã thanh toán',
  Failed: 'Thất bại',
  Cancelled: 'Đã huỷ',
  Canceled: 'Đã huỷ',
  Expired: 'Hết hạn',
};

const paymentMethods: Record<string, string> = {
  '1': 'VNPay',
  Vnpay: 'VNPay',
  '2': 'Tiền mặt',
  Cash: 'Tiền mặt',
  '3': 'Ví SPACEIN Pay',
  Wallet: 'Ví SPACEIN Pay',
  '4': 'PayOS',
  PayOs: 'PayOS',
};

const paymentTypes: Record<string, string> = {
  '1': 'Phí gửi xe',
  SessionFee: 'Phí gửi xe',
  '2': 'Vé tháng',
  MonthlySubscription: 'Vé tháng',
  '3': 'Đặt cọc đặt chỗ',
  BookingDeposit: 'Đặt cọc đặt chỗ',
  '4': 'Nạp ví',
  WalletTopup: 'Nạp ví',
  '5': 'Thanh toán nợ',
  DebtSettlement: 'Thanh toán nợ',
  '6': 'Hoàn tiền mặt',
  CashRefund: 'Hoàn tiền mặt',
  '99': 'Khác',
  Other: 'Khác',
};

const isMoney = (key: string) => /(amount|fee)(vnd)?$/i.test(key) || /vnd$/i.test(key);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Formats one leaf value in Vietnamese, using the field name to pick money, enum or status wording. */
function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  const text = String(value);
  if (key === 'status' || /status$/i.test(key)) return statuses[text] ?? text;
  if (key === 'paymentMethod' || key === 'method') return paymentMethods[text] ?? text;
  if (key === 'paymentType') return paymentTypes[text] ?? text;
  if (typeof value === 'number' && isMoney(key)) return `${value.toLocaleString('vi-VN')} ₫`;
  if (key === 'confidence' && typeof value === 'number') return `${value}%`;
  if (Array.isArray(value)) return value.map((item) => (isPlainObject(item) ? JSON.stringify(item) : String(item))).join(', ');
  return text;
}

/**
 * Turns an audit before/after snapshot into readable lines. The wrapper key "details" is flattened into its
 * parent, other nested objects keep their parent's label as a prefix, and unknown fields keep their raw name.
 */
export function describeChange(value: unknown, prefix = ''): ChangeLine[] {
  if (value === null || value === undefined) return [];
  if (!isPlainObject(value)) return [{ label: prefix || 'Giá trị', value: formatValue(prefix, value) }];

  return Object.entries(value).flatMap(([key, item]) => {
    const label = labels[key] ?? key;
    if (isPlainObject(item)) {
      return describeChange(item, key === 'details' ? prefix : prefix ? `${prefix} · ${label}` : label);
    }
    return [{ label: prefix ? `${prefix} · ${label}` : label, value: formatValue(key, item) }];
  });
}
