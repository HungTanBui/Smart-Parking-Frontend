import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { LotFeeSection } from '../LotFeeSection';

describe('LotFeeSection - Biểu phí bãi đỗ xe', () => {
  it('renders section heading and specific lot name', () => {
    render(<LotFeeSection lotName="Bãi xe nhiều tầng A" slotType="standard" />);

    expect(screen.getByRole('heading', { level: 2, name: /4\. Biểu phí bãi đỗ xe/i })).toBeInTheDocument();
    expect(screen.getByText('Bãi xe nhiều tầng A')).toBeInTheDocument();
    expect(screen.getByText(/Niêm yết minh bạch/i)).toBeInTheDocument();
  });

  it('renders all key rate cards (reservation, hourly standard, EV, overnight, grace, monthly)', () => {
    render(<LotFeeSection lotName="Bãi xe ngoài trời B" slotType="standard" />);

    // Phí giữ chỗ đặt trước (15k)
    expect(screen.getByText(/Phí giữ chỗ đặt trước/i)).toBeInTheDocument();
    expect(screen.getAllByText(/15\.000 đ/i).length).toBeGreaterThanOrEqual(1);

    // Tiêu chuẩn (20k/h)
    expect(screen.getByText(/Gửi xe tiêu chuẩn/i)).toBeInTheDocument();
    expect(screen.getByText(/20\.000 đ/i)).toBeInTheDocument();

    // Sạc điện EV (30k/h)
    expect(screen.getByText(/Gửi xe sạc điện EV/i)).toBeInTheDocument();
    expect(screen.getByText(/30\.000 đ/i)).toBeInTheDocument();

    // Qua đêm (50k/đêm)
    expect(screen.getByText(/Gửi xe qua đêm/i)).toBeInTheDocument();
    expect(screen.getByText(/50\.000 đ/i)).toBeInTheDocument();

    // Miễn phí ra vào (15 phút)
    expect(screen.getByText(/Miễn phí ra vào/i)).toBeInTheDocument();
    expect(screen.getAllByText(/15 phút đầu/i).length).toBeGreaterThanOrEqual(1);

    // Thuê bao tháng (1.600k/tháng)
    expect(screen.getByText(/Thuê bao tháng/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.600\.000 đ/i)).toBeInTheDocument();
  });

  it('highlights standard card with checkmark tick when slotType is standard', () => {
    render(<LotFeeSection lotName="Bãi xe A" slotType="standard" />);

    expect(screen.getByLabelText(/Đang chọn/i)).toBeInTheDocument();
  });

  it('highlights EV card with checkmark tick when slotType is ev', () => {
    render(<LotFeeSection lotName="Bãi xe A" slotType="ev" />);

    expect(screen.getByLabelText(/Đang chọn/i)).toBeInTheDocument();
  });

  it('renders cards as informational fee table without click-to-select buttons', () => {
    render(<LotFeeSection lotName="Bãi xe A" slotType="standard" />);

    // Unselected cards do not show "Bấm để chọn" button
    expect(screen.queryByText(/Bấm để chọn/i)).not.toBeInTheDocument();
    // Cards do not have button roles
    expect(screen.queryByRole('button', { name: /Gửi xe sạc điện EV/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi xe tiêu chuẩn/i })).not.toBeInTheDocument();
  });

  it('responsively highlights overnight and grace period when time range matches', () => {
    render(
      <LotFeeSection
        lotName="Bãi xe A"
        slotType="standard"
        bookingDate="2026-11-03"
        startTime="22:30"
        endDate="2026-11-04"
        endTime="05:30"
        durationHours={0.25}
      />
    );

    expect(screen.getByLabelText(/Đang áp dụng/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Đang miễn phí/i)).toBeInTheDocument();
  });
});
