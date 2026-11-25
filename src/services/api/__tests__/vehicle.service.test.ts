import { describe, it, expect } from 'vitest';
import { mapApiVehicleToDomain } from '../vehicle.service';

describe('vehicle.service - mapApiVehicleToDomain', () => {
  it('preserves autoPayment for owned vehicle', () => {
    const rawOwnerVehicle = {
      id: 'v-1',
      vehicleId: 'veh-1',
      licensePlate: '51H-123.45',
      accessRole: 'Owner',
      autoPayment: true,
    };

    const domain = mapApiVehicleToDomain(rawOwnerVehicle);
    expect(domain.isShared).toBe(false);
    expect(domain.autoPayment).toBe(true);
    expect(domain.ePassSynced).toBe(true);
  });

  it('turns autoPayment off (false) for shared vehicle even if raw has autoPayment true', () => {
    const rawSharedVehicle = {
      id: 'v-2',
      vehicleId: 'veh-2',
      licensePlate: '51H-999.99',
      accessRole: 'Shared',
      sharedBy: 'Anh Trai',
      autoPayment: true,
    };

    const domain = mapApiVehicleToDomain(rawSharedVehicle);
    expect(domain.isShared).toBe(true);
    expect(domain.accessRole).toBe('Shared');
    expect(domain.sharedBy).toBe('Anh Trai');
    expect(domain.autoPayment).toBe(false);
    expect(domain.ePassSynced).toBe(false);
  });
});

