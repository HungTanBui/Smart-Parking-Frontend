import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PBotSticker } from '../PBotSticker';

describe('PBotSticker', () => {
  it('should render sticker with default waving pose and custom size and tilt', () => {
    // Arrange
    const size = 96;
    const tilt = 12;

    // Act
    render(<PBotSticker size={size} tilt={tilt} />);

    // Assert
    const img = screen.getByAltText('P-Bot Sticker waving');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/mascot/pbot_waving.png');
    expect(img).toHaveStyle({ width: '96px' });
  });

  it('should render correct image for other poses like confused and pointing', () => {
    // Arrange & Act
    const { rerender } = render(<PBotSticker pose="confused" />);

    // Assert
    expect(screen.getByAltText('P-Bot Sticker confused')).toHaveAttribute(
      'src',
      '/mascot/pbot_confused.png'
    );

    // Act: Rerender with pointing pose
    rerender(<PBotSticker pose="pointing" />);

    // Assert
    expect(screen.getByAltText('P-Bot Sticker pointing')).toHaveAttribute(
      'src',
      '/mascot/pbot_pointing.png'
    );
  });
});
