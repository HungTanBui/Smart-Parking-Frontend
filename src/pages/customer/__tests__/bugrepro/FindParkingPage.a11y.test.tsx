// BugRepro A11Y-08 for FindParkingPage.
//   Lot cards are div onClick (not focusable) -> FindParkingPage.tsx:2152 (owner: Tran Dinh Quoc Hung)
//   Sort <select> has no accessible name       -> FindParkingPage.tsx:2068 (owner: Tran Dinh Quoc Hung)
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import FindParkingPage from '../../FindParkingPage';

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
    onFloorCapacityChanged: vi.fn(() => () => {}),
    onReconnected: vi.fn(() => () => {}),
  },
}));
vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: { getFacilityInfo: vi.fn().mockResolvedValue(null) },
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <FindParkingPage />
    </MemoryRouter>
  );

describe('[BugRepro][A11Y-08] find-parking list is keyboard operable and labelled', () => {
  it('each lot card is reachable by Tab (button/link role with tabindex >= 0)', () => {
    renderPage();
    const card = screen.getAllByTestId(/^lot-card-/)[0];
    const control = card.matches('button,a[href],[role="button"],[role="link"]')
      ? card
      : card.querySelector<HTMLElement>('button,a[href],[role="button"],[role="link"]');
    expect(control, 'A11Y-08: lot card is a div onClick with no focusable control').not.toBeNull();
    expect(control!.tabIndex).toBeGreaterThanOrEqual(0);
  });

  it('sort select has an accessible name', () => {
    renderPage();
    expect(screen.getByRole('combobox', { name: /sắp xếp|sort/i })).toBeInTheDocument();
  });
});
