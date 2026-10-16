import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LotDetailFooter } from '../LotDetailFooter';

describe('LotDetailFooter', () => {
  it('should render copyright, support hotline, and sensor status', () => {
    // Arrange & Act
    render(<LotDetailFooter />);

    // Assert
    expect(screen.getByText(/SpaceIn Vietnam/i)).toBeInTheDocument();
    expect(screen.getByText(/1900 6868/i)).toBeInTheDocument();
    expect(screen.getByText(/Tình trạng cảm biến: 100% Hoạt động/i)).toBeInTheDocument();
    expect(screen.getByText('Điều khoản')).toBeInTheDocument();
    expect(screen.getByText('Bảo mật')).toBeInTheDocument();
  });
});
