/**
 * Phones that opted into the old fingerprint sign-in still carry a
 * `biometricEnabled` flag in SecureStore. Nothing reads it any more; boot
 * deletes it so it cannot quietly switch anything back on later.
 */

import * as SecureStore from 'expo-secure-store';

import { clearLegacyBiometricFlag } from '../src/lib/legacy-cleanup';

describe('clearLegacyBiometricFlag', () => {
  afterEach(() => {
    (SecureStore.deleteItemAsync as jest.Mock).mockReset();
    jest.restoreAllMocks();
  });

  it('deletes biometricEnabled', async () => {
    (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
    await clearLegacyBiometricFlag();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('biometricEnabled');
  });

  it('a SecureStore failure is logged, not thrown', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValue(new Error('keystore busy'));
    await expect(clearLegacyBiometricFlag()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('biometric'), expect.any(Error));
  });
});
