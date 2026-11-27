import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { DEFAULT_PARKING_POLICY, ParkingPolicyContent, PolicyRichText } from '../ParkingPolicyContent';

describe('ParkingPolicyContent', () => {
  it('numbers the clauses, applies optional className, and turns **x** into <strong>', () => {
    render(
      <ParkingPolicyContent
        className="extra-policy-class"
        clauses={[{ title: 'Tốc độ', body: 'Đi **dưới 5 km/h** nhé' }, { title: 'Hàng cấm', body: 'Không' }]}
      />
    );

    expect(screen.getByRole('list', { name: 'Điều khoản chính sách bãi đỗ' })).toHaveClass('extra-policy-class');
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('1Tốc độĐi dưới 5 km/h nhé');
    expect(items[1]).toHaveTextContent('2Hàng cấm');
    const strong = screen.getByText('dưới 5 km/h');
    expect(strong.tagName).toBe('STRONG');
  });

  it('handles nullish text in PolicyRichText safely as empty string', () => {
    const { container } = render(<PolicyRichText text={undefined as unknown as string} />);
    expect(container.textContent).toBe('');
  });

  it('shows markup typed by the lot owner as plain text, never as HTML', () => {
    const { container } = render(
      <ParkingPolicyContent clauses={[{ title: '<b>T</b>', body: '<script>alert(1)</script>\n<img src=x onerror=alert(1)>' }]} />
    );

    expect(screen.getByText('<b>T</b>')).toBeInTheDocument();
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    // "\n" becomes a line break
    expect(container.querySelectorAll('br')).toHaveLength(1);
  });

  it('ships the 8 SPACEIN clauses as the offline fallback matching refund code', () => {
    expect(DEFAULT_PARKING_POLICY.isDefault).toBe(true);
    expect(DEFAULT_PARKING_POLICY.policyVersionId).toBe('');
    expect(DEFAULT_PARKING_POLICY.title).toBe('Quy định bãi đỗ xe & Chính sách SPACEIN');
    expect(DEFAULT_PARKING_POLICY.clauses).toHaveLength(8);

    const refundClause = DEFAULT_PARKING_POLICY.clauses[5];
    expect(refundClause.title).toBe('Chính sách hủy đơn & Hoàn tiền');
    expect(refundClause.body).toContain('hơn 60 phút');
    expect(refundClause.body).toContain('15 đến 60 phút');
    expect(refundClause.body).toContain('không hoàn tiền (0%)');
    expect(refundClause.body).toContain('vé tháng');
  });
});
