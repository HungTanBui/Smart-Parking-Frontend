import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import FloorSelector from '../FloorSelector';
import LotCard from '../LotCard';
import LotSearchHeader from '../LotSearchHeader';
import SpotDetailDrawer from '../SpotDetailDrawer';
import ViewModeToggle from '../ViewModeToggle';
import ZoneFilterBadge from '../ZoneFilterBadge';

describe('Parking Multi UI Components', () => {
  it('should render all skeleton components without errors', () => {
    // Arrange & Act
    const { container: floorContainer } = render(<FloorSelector />);
    const { container: lotCardContainer } = render(<LotCard />);
    const { container: searchContainer } = render(<LotSearchHeader />);
    const { container: drawerContainer } = render(<SpotDetailDrawer />);
    const { container: toggleContainer } = render(<ViewModeToggle />);
    const { container: badgeContainer } = render(<ZoneFilterBadge />);

    // Assert
    expect(floorContainer).toBeDefined();
    expect(lotCardContainer).toBeDefined();
    expect(searchContainer).toBeDefined();
    expect(drawerContainer).toBeDefined();
    expect(toggleContainer).toBeDefined();
    expect(badgeContainer).toBeDefined();
  });
});
