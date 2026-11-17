// BugRepro A11Y-11: after a successful check-in confirm the lane resets and focus falls to <body>.
//   -> StaffCheckInOutPage.tsx:451 handleConfirmCheckIn (owner: Tran Dinh Quoc Hung)
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import StaffCheckInOutPage from '../../StaffCheckInOutPage';
import { MOCK_SCENARIOS } from '@/test/fixtures/checkinScenarios';
import { checkinService } from '@/services/api/checkin.service';

afterEach(() => vi.restoreAllMocks());

describe('[BugRepro][A11Y-11] focus after check-in confirm', () => {
  it('moves focus to a meaningful element (not <body>) after the lane resets', async () => {
    vi.spyOn(checkinService, 'confirmCheckIn').mockResolvedValue({ success: true, message: 'Đã check-in' } as never);
    render(
      <BrowserRouter>
        <StaffCheckInOutPage
          initialCheckInState="success"
          initialCheckInData={{ ...MOCK_SCENARIOS.success.checkin, assignedSlot: 'A-01' }}
        />
      </BrowserRouter>
    );

    const confirm = screen.getByRole('button', { name: /Xác nhận Check-in/i });
    confirm.focus();
    fireEvent.click(confirm);

    await waitFor(() => expect(checkinService.confirmCheckIn).toHaveBeenCalled());
    // The lane resets to its upload state; the confirm button stays mounted but becomes disabled,
    // so focus must not stay on it (a disabled control is not operable) nor fall to <body>.
    await waitFor(() => expect(confirm).toBeDisabled());
    expect(document.activeElement, 'A11Y-11: focus fell to <body> after check-in confirm').not.toBe(document.body);
    expect(document.activeElement, 'A11Y-11: focus stuck on the disabled confirm button').not.toBe(confirm);
  });
});
