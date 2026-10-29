import { describe, it, expect } from 'vitest';
import { parsePriceReply } from '../NaviPriceCard';

const tail =
  'gửi không quá 15 phút miễn phí; 30.000đ cho 90 phút đầu, sau đó 10.000đ mỗi giờ (chưa đủ giờ tính tròn 1 giờ); vé tháng 1.600.000đ; giờ đông khách giá có thể tăng tối đa 1,5 lần. Ngoài ra, không thu thêm phí qua đêm; gửi quá 24 giờ: +75.000đ mỗi 12 giờ. Bạn cho mình biết định gửi bao lâu, mình tính luôn số tiền cụ thể nhé!';

describe('parsePriceReply', () => {
  it('splits a single-lot tariff into rows', () => {
    const p = parsePriceReply(`Bảng giá Bãi xe nhiều tầng A: ${tail}`);
    expect(p?.title).toBe('Bãi xe nhiều tầng A');
    expect(p?.rows).toHaveLength(6);
    expect(p?.rows[0]).toBe('Gửi không quá 15 phút miễn phí');
    expect(p?.rows[5]).toBe('Gửi quá 24 giờ: +75.000đ mỗi 12 giờ');
    expect(p?.footer).toMatch(/^Bạn cho mình biết/);
  });

  it('reads the shared tariff of several lots', () => {
    const p = parsePriceReply(`Bãi xe ngoài trời B và Bãi xe nhiều tầng A đang cùng bảng giá: ${tail}`);
    expect(p?.title).toBe('Bãi xe ngoài trời B · Bãi xe nhiều tầng A');
  });

  it('leaves other replies as plain text', () => {
    expect(parsePriceReply('Gửi 2 tiếng ở Bãi B hết 40.000đ.')).toBeNull();
  });
});
