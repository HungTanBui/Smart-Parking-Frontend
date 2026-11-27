import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QrCodeSvg } from '../QrCodeSvg';

describe('QrCodeSvg', () => {
  it('renders SVG QR code with default props and fallback aria-label', () => {
    render(<QrCodeSvg value="SPK-123456" />);

    const img = screen.getByRole('img', { name: 'Mã QR vé SPK-123456' });
    expect(img).toBeInTheDocument();
    expect(img).toHaveClass('w-40', 'h-40');
    expect(img).toHaveAttribute('data-qr-version');
    expect(img.querySelector('rect')).toHaveAttribute('fill', '#ffffff');
    expect(img.querySelector('path')).toHaveAttribute('fill', '#000000');
    expect(img.querySelector('path')?.getAttribute('d')).toBeTruthy();
  });

  it('renders SVG QR code with custom className, quietZone, and ariaLabel', () => {
    render(
      <QrCodeSvg
        value="BK-999"
        className="w-24 h-24"
        quietZone={2}
        ariaLabel="Mã đặt chỗ BK-999"
      />
    );

    const img = screen.getByRole('img', { name: 'Mã đặt chỗ BK-999' });
    expect(img).toHaveClass('w-24', 'h-24');
  });
});
