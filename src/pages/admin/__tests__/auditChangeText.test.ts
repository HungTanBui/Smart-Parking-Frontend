import { describe, expect, it } from 'vitest';
import { describeChange } from '../auditChangeText';

describe('describeChange', () => {
  it('turns a payment status snapshot into readable Vietnamese lines', () => {
    const lines = describeChange({
      status: 'Completed',
      details: {
        transactionReference: 'SESS_abc',
        amount: 5000,
        paymentMethod: 2,
        paymentType: 1,
        responseCode: '00',
        hasFailureReason: false,
      },
    });

    expect(lines).toEqual([
      { label: 'Trạng thái', value: 'Hoàn tất' },
      { label: 'Mã giao dịch', value: 'SESS_abc' },
      { label: 'Số tiền', value: '5.000 ₫' },
      { label: 'Phương thức thanh toán', value: 'Tiền mặt' },
      { label: 'Loại thanh toán', value: 'Phí gửi xe' },
      { label: 'Mã phản hồi cổng thanh toán', value: '00' },
      { label: 'Có lý do lỗi', value: 'Không' },
    ]);
  });

  it('formats gate fields, empty values, unknown keys and nested objects', () => {
    const lines = describeChange({
      plate: '51K*****88',
      confidence: 95,
      reservationId: null,
      autoPay: true,
      method: 'Cash',
      customField: 'x',
      tags: ['a', 'b'],
      meta: { status: 'Active' },
    });

    expect(lines).toEqual([
      { label: 'Biển số', value: '51K*****88' },
      { label: 'Độ tin cậy nhận diện', value: '95%' },
      { label: 'Mã đặt chỗ', value: '—' },
      { label: 'Tự trừ tiền', value: 'Có' },
      { label: 'Phương thức thanh toán', value: 'Tiền mặt' },
      { label: 'customField', value: 'x' },
      { label: 'tags', value: 'a, b' },
      { label: 'meta · Trạng thái', value: 'Đang hoạt động' },
    ]);
  });

  it('returns no lines for an empty snapshot and one line for a bare value', () => {
    expect(describeChange(null)).toEqual([]);
    expect(describeChange(undefined)).toEqual([]);
    expect(describeChange('Pending')).toEqual([{ label: 'Giá trị', value: 'Pending' }]);
    expect(describeChange({ computedFeeVnd: 0, status: 'Unknown' })).toEqual([
      { label: 'Phí tính theo bảng giá', value: '0 ₫' },
      { label: 'Trạng thái', value: 'Unknown' },
    ]);
  });
});
