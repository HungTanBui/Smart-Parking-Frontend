import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FaceBadge, PhaseBadge, ReviewStatusBadge, SoftBadge, WarnBadge } from '../ShiftBadges';

describe('shift badges', () => {
  it('shows attendance, review and face results with warnings', () => {
    render(
      <>
        <PhaseBadge phase="Working" />
        <ReviewStatusBadge status="PendingReview" />
        <FaceBadge result="Matched" />
        <FaceBadge result="NotChecked" />
        <FaceBadge result="Mismatch" />
        <WarnBadge text="Trễ" />
        <SoftBadge text="Ngoài vùng" />
      </>,
    );
    for (const label of ['Đang làm', 'Chờ duyệt', 'Khớp', 'Chưa kiểm tra', 'Không khớp', 'Trễ', 'Ngoài vùng'])
      expect(screen.getByText(label)).toBeInTheDocument();
  });
  it('shows a dash for missing results', () => {
    render(
      <>
        <ReviewStatusBadge status={null} />
        <FaceBadge result={null} />
      </>,
    );
    expect(screen.getAllByText('—')).toHaveLength(2);
  });
});
