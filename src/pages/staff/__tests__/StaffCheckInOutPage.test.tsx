import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage, { StaffCheckInOutPageProps } from '../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/services/api/checkin.service';

const renderPage = (props?: StaffCheckInOutPageProps) =>
  render(
    <BrowserRouter>
      <StaffCheckInOutPage {...props} />
    </BrowserRouter>
  );

describe('StaffCheckInOutPage (SPACEIN Header + Full-Screen Dual Lane Car View)', () => {
  it('renders default empty state waiting for vehicles on both lanes with full dropzones', () => {
    renderPage();

    expect(screen.getByAltText('SPACEIN')).toBeDefined();
    expect(screen.getByLabelText('Làn Vào Check-in')).toBeDefined();
    expect(screen.getByLabelText('Làn Ra Check-out')).toBeDefined();
    expect(screen.getByText('LÀN VÀO')).toBeDefined();
    expect(screen.getByText('LÀN RA')).toBeDefined();
    expect(screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined();
    expect(screen.getByText(/Ảnh Làn Ra: Kéo thả hoặc bấm chọn ảnh/i)).toBeDefined();
    expect(screen.getAllByText('Chờ xe...').length).toBe(2);
  });

  it('renders recognized scenario when initial data is provided', () => {
    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: MOCK_SCENARIOS.success.checkin,
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    expect(screen.getByAltText('SPACEIN')).toBeDefined();
    expect(screen.getByLabelText('Làn Vào Check-in')).toBeDefined();
    expect(screen.getByLabelText('Làn Ra Check-out')).toBeDefined();
    expect(screen.getAllByDisplayValue('51K-882.99').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Biển Số Xe Vào/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Biển Số Xe Ra/i)).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Xác nhận Check-in/i })
    ).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Xác nhận Check-out/i })
    ).toBeDefined();
    expect(screen.getByText(/45\.000 ₫/i)).toBeDefined();
  });

  it('supports manual license plate editing and clearing image to Empty dropzone state', () => {
    renderPage({
      initialCheckInState: 'success',
      initialCheckInData: MOCK_SCENARIOS.success.checkin,
      initialCheckOutState: 'success',
      initialCheckOutData: MOCK_SCENARIOS.success.checkout,
    });

    // Manually edit license plate in Check-in lane
    const checkInPlateInput = document.getElementById(
      'plate-in-checkin'
    ) as HTMLInputElement;
    fireEvent.change(checkInPlateInput, { target: { value: '51K-999.99' } });
    expect(screen.getByDisplayValue('51K-999.99')).toBeDefined();

    // Click Xóa on Check-in lane to return to Empty dropzone state
    const clearButtons = screen.getAllByRole('button', { name: /Xóa/i });
    fireEvent.click(clearButtons[0]);
    expect(
      screen.getByText(/Ảnh Làn Vào: Kéo thả hoặc bấm chọn ảnh/i)
    ).toBeDefined();
  });
});
