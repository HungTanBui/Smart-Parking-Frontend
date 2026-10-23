import { describe, it, expect } from 'vitest';
import { profileService } from '../mock/profileService';

describe('profileService', () => {
  it('getSectionData should return mockUserData', async () => {
    // Arrange
    const section = 'personal';

    // Act
    const data = await profileService.getSectionData(section);

    // Assert
    expect(data).toBeDefined();
    expect(data.name).toBe('');
    expect(data.emailMasked).toBe('');
    expect(data.passwordLastChanged).toBe('');
  });

  it('updateProfile should mutate and return updated user data', async () => {
    // Arrange
    const newName = 'Nguyễn Văn C';

    // Act
    const updated = await profileService.updateProfile({ name: newName });

    // Assert
    expect(updated.name).toBe(newName);
    expect(profileService.getMockDataSync().name).toBe(newName);
  });

  it('getMockDataSync should synchronously return user data for header metadata', () => {
    // Arrange & Act
    const data = profileService.getMockDataSync();

    // Assert
    expect(data).toHaveProperty('uid');
    expect(data).toHaveProperty('debtAmount');
  });
});
