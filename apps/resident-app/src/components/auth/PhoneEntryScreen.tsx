import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { palette, ramps, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { formatIndianMobile, toAsciiDigits } from '@societyos/mobile-core';

import { requestPhoneNumberHint } from '@/hooks/useSmsOtpAutoRead';
import { useTheme } from '@/hooks/useTheme';
import { api, otpErrorMessage } from '@/lib/api';
import { BIOMETRIC_LOGIN_ENABLED } from '@/lib/features';
import { callNumber } from '@/lib/links';
import { useAuthStore } from '@/store/auth.store';

import { AuthButton } from './AuthButton';
import { AuthMessage } from './AuthMessage';
import { AuthScreen } from './AuthScreen';
import { AuthSheet } from './AuthSheet';

// requires: npx expo install expo-local-authentication
let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch (err) {
  // Without the module, the fingerprint shortcut is simply not offered.
  console.warn('[auth] biometric module unavailable', err);
}

const SUPPORT_PHONE = '+918047188888';
const MOBILE_LENGTH = 10;

/**
 * Step 2 of sign-in: the resident's mobile number, for the society they chose.
 *
 * Same maroon top as "Find your society", with one instruction on it, and the
 * form in a white card underneath — the layout of the Marzi app's login.
 */
export default function PhoneEntryScreen() {
  const t = useTheme();
  const { societyId, societyName } = useLocalSearchParams<{
    societyId: string;
    societyName: string;
  }>();
  const [phone, setPhone] = useState('');
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<TextInput | null>(null);

  useEffect(() => {
    // On app open: if biometric login is enabled and a token exists, offer it.
    const tryBiometric = async () => {
      if (!BIOMETRIC_LOGIN_ENABLED || !LocalAuthentication) return;
      try {
        const biometricEnabled = await SecureStore.getItemAsync('biometricEnabled');
        const token = await SecureStore.getItemAsync('auth_token');
        if (biometricEnabled !== 'true' || !token) return;

        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Sign in to One Community',
          fallbackLabel: 'Use PIN',
          cancelLabel: 'Use phone number',
        });
        if (!result.success) return;
        // The fingerprint only unlocks the stored session; it is not one. If
        // launch gave up reading it (slow Keystore) the store is empty, and
        // Home would open signed out, every request failing. Read it again,
        // and if it still isn't there, stay here for the OTP sign-in.
        const signedIn = await useAuthStore.getState().restoreSession();
        if (signedIn) router.replace('/(tabs)');
      } catch (err) {
        // Not critical: the phone-number sign-in below still works.
        console.warn('[auth] biometric sign-in skipped', err);
      }
    };
    void tryBiometric();
  }, []);

  // Android: offer the system phone-number picker once, so the common case is
  // "tap your own number" instead of typing ten digits. Delayed so it does not
  // race the screen transition. A null result (dismissed, no Play Services, no
  // SIM) leaves manual entry.
  const hintTried = useRef(false);
  useEffect(() => {
    if (hintTried.current) return;
    hintTried.current = true;
    const timer = setTimeout(() => {
      void requestPhoneNumberHint().then((num) => {
        if (num) setPhone(toAsciiDigits(num).slice(-MOBILE_LENGTH));
      });
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  const isValid = phone.length === MOBILE_LENGTH;

  const handleChange = (text: string) => {
    setPhone(toAsciiDigits(text).slice(0, MOBILE_LENGTH));
    if (error) setError(null);
  };

  const handleSend = async () => {
    if (!isValid || loading) return;
    setLoading(true);
    setError(null);
    try {
      const formattedPhone = `+91${phone}`;
      await api.post('/auth/send-otp', { phone: formattedPhone, societyId });
      router.push({
        pathname: '/(auth)/otp-verify',
        params: { phone: formattedPhone, societyId, societyName: societyName ?? '' },
      });
    } catch (err) {
      // Inline, next to the number, so it can be fixed without dismissing a dialog.
      setError(otpErrorMessage(err, 'send').message);
      inputRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  const borderColor = error
    ? tones.danger.ink
    : focused
      ? palette.primary
      : palette['muted-foreground'];

  return (
    <AuthScreen
      hero={{
        icon: 'call',
        step: { current: 2, total: 3 },
        onBack: () => router.back(),
        title: 'Enter your phone number',
        subtitle: societyName
          ? `We'll send a 4-digit code to sign you in to ${societyName}.`
          : "We'll send a 4-digit code to sign you in.",
      }}
    >
      <AuthSheet>
        <Text variant="body" weight={700} style={styles.fieldLabel}>
          Mobile number
        </Text>
        <View style={[styles.inputRow, { gap: t.cardPadding - 6 }]}>
          <View
            style={[
              styles.countryBox,
              {
                minHeight: t.touchTargetLg,
                paddingHorizontal: t.cardPadding,
                borderRadius: t.radiusLg,
                backgroundColor: ramps.primary['50'],
              },
            ]}
          >
            <Text variant="headline" weight={700} tone="primary">
              +91
            </Text>
          </View>
          <TextInput
            ref={inputRef}
            // NativeWind's JSX wrapper drops a ref on RN 0.81's TextInput, so focus()
            // silently did nothing on a phone. Opt out: this field is styled with `style`.
            cssInterop={false}
            value={formatIndianMobile(phone)}
            onChangeText={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="98765 43210"
            placeholderTextColor={t.textMuted}
            keyboardType="number-pad"
            inputMode="numeric"
            // The system number picker is the only autofill, so the
            // Autofill Framework can't inject a stale cached number.
            textContentType="none"
            autoComplete="off"
            importantForAutofill="no"
            autoCorrect={false}
            spellCheck={false}
            maxLength={MOBILE_LENGTH + 1 /* the inserted space */}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSend}
            accessibilityLabel="Mobile number"
            accessibilityHint="Your 10-digit mobile number, registered with your society"
            testID="phone-input"
            style={[
              styles.input,
              {
                minHeight: t.touchTargetLg,
                borderRadius: t.radiusLg,
                borderColor,
                // Thick outline on the field in use; the padding drops by the
                // same amount so the text never jumps.
                borderWidth: focused || error ? 2 : 1,
                paddingHorizontal: t.cardPadding - (focused || error ? 1 : 0),
                fontSize: t.font2xl,
                color: t.textPrimary,
                backgroundColor: palette.card,
              },
            ]}
          />
        </View>

        {error ? (
          <AuthMessage tone="danger" testID="phone-error">
            {error}
          </AuthMessage>
        ) : (
          <Text variant="body" tone="muted" style={{ marginTop: t.sectionGap - 4 }}>
            Use the number your society office has for you.
          </Text>
        )}

        <View style={{ marginTop: t.sectionGap + 4 }}>
          <AuthButton
            onPress={handleSend}
            disabled={!isValid}
            loading={loading}
            accessibilityLabel="Get OTP"
            accessibilityHint="Sends a 4-digit code to your mobile number"
            testID="get-otp"
          >
            Get OTP
          </AuthButton>
        </View>

        {societyName ? (
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={`Wrong society? You chose ${societyName}. Change it`}
            style={[styles.centerLink, { minHeight: t.touchTarget }]}
          >
            <Text variant="body" tone="muted">
              Not {societyName}?{' '}
              <Text variant="body" weight={700} tone="primary">
                Change society
              </Text>
            </Text>
          </Pressable>
        ) : null}
      </AuthSheet>

      <Pressable
        onPress={() => callNumber(SUPPORT_PHONE, 'Support')}
        accessibilityRole="button"
        accessibilityLabel="Need help? Call us"
        accessibilityHint="Opens your phone app to call Marzi support"
        style={[
          styles.help,
          {
            minHeight: t.touchTarget,
            marginTop: t.sectionGap,
            marginHorizontal: t.screenPadding,
            gap: 8,
          },
        ]}
      >
        <Ionicons name="call-outline" size={t.iconSm + 2} color={palette.primary} />
        <Text variant="bodyStrong" tone="primary">
          Need help? Call us
        </Text>
      </Pressable>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { marginBottom: 8 },
  inputRow: { flexDirection: 'row' },
  countryBox: { alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontWeight: '600', letterSpacing: 1, paddingVertical: 0 },
  centerLink: { alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  help: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
