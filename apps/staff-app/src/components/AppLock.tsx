import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  focusWithKeyboard,
  Tappable,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import {
  MAX_PIN_ATTEMPTS,
  PIN_LENGTH,
  getPinAttempts,
  recordFailedPinAttempt,
  resetPinAttempts,
  verifyPin,
} from '../lib/pin';
import { PinDots } from './ui/PinDots';
import { useAuthStore } from '../store/auth.store';
import { useLockStore } from '../store/lock.store';
import { useSettingsStore } from '../store/settings.store';

/**
 * The PIN / biometric lock, drawn OVER the app while `useLockStore.locked`.
 *
 * Not a route — see lock.store.ts for why the old `/(auth)/pin-login` route
 * could be bypassed with Android Back and stacked a new Home on every unlock.
 * Here Back is swallowed while the lock is up, and unlocking only removes the
 * overlay: whatever the guard had open underneath is exactly as they left it.
 */
export function AppLock() {
  const ds = useDesignSystem();
  const [pin, setPin] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const biometricEnabled = useSettingsStore((s) => s.biometricEnabled);
  const unlock = useLockStore((s) => s.unlock);
  const hidden = useRef<TextInput | null>(null);
  const submitting = useRef(false);

  // The lock must not be walked past: Back does nothing while it is up.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const unlocked = useCallback(async () => {
    // Unlock FIRST: feedback is a nicety and must never stand between a guard
    // who typed the right PIN and the app.
    unlock();
    void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    await resetPinAttempts();
  }, [unlock]);

  const signingOut = useRef(false);
  const signOut = useCallback(async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    await useAuthStore.getState().clearAuth();
    router.replace('/(auth)/society-select' as never);
  }, []);

  // The counter is PERSISTED (see lib/pin.ts) so killing the app can't reset
  // it. A counter already at the limit means the app was killed between the
  // last wrong PIN and the sign-out it triggered: finish that sign-out now,
  // rather than handing out another guess per relaunch.
  useEffect(() => {
    void getPinAttempts().then((n) => {
      setAttempts(n);
      if (n >= MAX_PIN_ATTEMPTS) void signOut();
    });
  }, [signOut]);

  const runBiometric = useCallback(async () => {
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has || !enrolled) return;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Marzi Staff',
        fallbackLabel: 'Use PIN',
      });
      if (result.success) await unlocked();
    } catch (err) {
      // The PIN is still on screen; the guard just types it instead.
      console.warn('[AppLock] biometric unlock failed', err);
    }
  }, [unlocked]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const has = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
      if (cancelled) return;
      setBiometricAvailable(!!has && !!enrolled);
      if (biometricEnabled && has && enrolled) void runBiometric();
    })();
    return () => {
      cancelled = true;
    };
  }, [biometricEnabled, runBiometric]);

  const handleSubmit = async (value: string) => {
    if (submitting.current || value.length !== PIN_LENGTH) return;
    submitting.current = true;
    setChecking(true);
    try {
      // Re-read, not the state: a PIN typed before the mount-time read landed
      // must not get a guess past the limit.
      if ((await getPinAttempts()) >= MAX_PIN_ATTEMPTS) {
        await signOut();
        return;
      }
      if (await verifyPin(value)) {
        await unlocked();
        return;
      }
      const next = await recordFailedPinAttempt();
      setAttempts(next);
      setPin('');
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
      if (next >= MAX_PIN_ATTEMPTS) {
        await signOut();
        return;
      }
      const left = Math.max(0, MAX_PIN_ATTEMPTS - next);
      setError(
        `Incorrect PIN. ${left} ${left === 1 ? 'try' : 'tries'} left before you have to sign in again.`,
      );
      focusWithKeyboard(hidden);
    } finally {
      submitting.current = false;
      setChecking(false);
    }
  };

  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(digits);
    if (error) setError(null);
    // Auto-submit: a 4-digit PIN has exactly one completion point.
    if (digits.length === PIN_LENGTH) void handleSubmit(digits);
  };

  const remaining = Math.max(0, MAX_PIN_ATTEMPTS - attempts);

  // Text on the maroon band: the title in the band's foreground, the rest in
  // its softer cream. Status messages sit on their own tone surface instead.
  const onBand = ds.colors['primary-foreground'];
  let status: string | null = null;
  if (attempts > 0) status = `${remaining} ${remaining === 1 ? 'try' : 'tries'} left`;
  else if (checking) status = 'Checking…';
  const onBandSoft = ds.colors['primary-band-foreground'];

  return (
    <View style={StyleSheet.absoluteFillObject} accessibilityViewIsModal testID="app-lock">
      <SafeAreaView
        testID="app-lock-band"
        style={[styles.fill, { backgroundColor: ds.colors.primary }]}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.fill}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingHorizontal: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heading}>
              <Text variant="title1" accessibilityRole="header" style={{ color: onBand }}>
                Enter your PIN
              </Text>
              <Text variant="body" style={{ color: onBandSoft }}>
                Unlock the app to continue your shift.
              </Text>
            </View>

            <TextInput
              ref={hidden}
              // NativeWind's JSX wrapper drops a ref on RN 0.81's TextInput, so focus()
              // silently did nothing on a phone. Opt out: this field is styled with `style`.
              cssInterop={false}
              value={pin}
              onChangeText={handleChange}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={PIN_LENGTH}
              autoFocus
              accessibilityLabel="Enter your 4-digit PIN"
              style={styles.hiddenInput}
            />

            <Tappable
              onPress={() => focusWithKeyboard(hidden)}
              accessibilityRole="button"
              accessibilityLabel="Edit PIN"
              style={[styles.dots, { minHeight: ds.sizes.touchTarget }]}
            >
              <PinDots length={PIN_LENGTH} filled={pin.length} error={!!error} />
            </Tappable>

            {error ? <Banner tone="danger" title={error} testID="app-lock-error" /> : null}
            {!error && status ? (
              <Text variant="body" style={[styles.centred, { color: onBandSoft }]}>
                {status}
              </Text>
            ) : null}

            {biometricAvailable ? (
              <Button
                tone="inverse"
                size="lg"
                fullWidth
                icon="finger-print"
                onPress={() => void runBiometric()}
                accessibilityLabel="Unlock with fingerprint or face"
              >
                Use fingerprint
              </Button>
            ) : null}

            <View style={styles.fill} />

            <Tappable
              onPress={signOut}
              accessibilityRole="button"
              accessibilityLabel="Forgot PIN, sign in with phone number"
              style={[styles.forgot, { minHeight: ds.sizes.touchTarget }]}
            >
              <Text variant="body" style={[styles.underline, { color: onBandSoft }]}>
                Forgot PIN? Sign in with your number
              </Text>
            </Tappable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 64, paddingBottom: 32 },
  heading: { gap: 8, marginBottom: 24 },
  dots: { justifyContent: 'center' },
  centred: { textAlign: 'center' },
  forgot: { alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  hiddenInput: { position: 'absolute', opacity: 0, height: 1, width: 1, top: -100 },
});
