import * as SecureStore from 'expo-secure-store';

/**
 * Phones that opted into the old fingerprint / device-PIN sign-in still carry
 * a `biometricEnabled` flag. Sign-in is the phone number and the SMS code
 * only now, and nothing reads the flag; deleting it keeps a later change from
 * quietly turning the prompt back on for those residents.
 */
export async function clearLegacyBiometricFlag(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync('biometricEnabled');
  } catch (err) {
    // Harmless if it stays: nothing reads it. Logged so a broken Keystore shows up.
    console.warn('[boot] could not clear the old biometric flag', err);
  }
}
