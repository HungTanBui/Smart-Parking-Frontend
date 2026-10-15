import { describe, it, expect } from 'vitest';
import { LayoutService } from '../layout.service';

describe('LayoutService', () => {
  it('fetchLayout should return null by default', async () => {
    // Arrange
    const layoutUrl = 'https://cdn.spacein.vn/layouts/lot-1.json';

    // Act
    const result = await LayoutService.fetchLayout(layoutUrl);

    // Assert
    expect(result).toBeNull();
  });
});
