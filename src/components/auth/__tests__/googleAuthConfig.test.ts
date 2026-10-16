import { describe, it, expect } from 'vitest';
import { GOOGLE_CLIENT_ID, isGoogleAuthEnabled } from '../googleAuthConfig';

describe('googleAuthConfig', () => {
  it('should export GOOGLE_CLIENT_ID string and isGoogleAuthEnabled boolean', () => {
    // Arrange & Act & Assert
    expect(typeof GOOGLE_CLIENT_ID).toBe('string');
    expect(typeof isGoogleAuthEnabled).toBe('boolean');
    expect(isGoogleAuthEnabled).toBe(GOOGLE_CLIENT_ID.length > 0);
  });
});
