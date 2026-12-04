import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, type TextInput, View } from 'react-native';

import { palette, ramps } from '@marzi/tokens/native';

import {
  isVerifyOtpTotpChallenge,
  unwrapApiEnvelope,
  type VerifyOtpPayload,
} from '@societyos/api-client';
import { formatIndianMobile, toAsciiDigits } from '@societyos/mobile-core';

import { ThemedText } from '@/components/ui';
import { Tappable } from '@/components/ui/Tappable';
import { useSmsOtpAutoRead } from '@/hooks/useSmsOtpAutoRead';
import { useTheme } from '@/hooks/useTheme';
import { api, otpErrorMessage, type OtpErrorCopy } from '@/lib/api';
import { BIOMETRIC_LOGIN_ENABLED } from '@/lib/features';
import { useAuthStore } from '@/store/auth.store';

import { AuthButton } from './AuthButton';
import { AuthMessage } from './AuthMessage';
import { AuthScreen } from './AuthScreen';
import { AuthSheet } from './AuthSheet';
import { focusWithKeyboard, OtpCodeField } from './OtpCodeField';

// requires: npx expo install expo-local-authentication
let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch (err) {
  // Without the module, the "use fingerprint next time" offer is skipped.
  console.warn('[auth] biometric module unavailable', err);
}

export const OTP_LENGTH = 4;
export const RESEND_SECONDS = 30;

/** Seconds a lockout lasts when the server does not say (OTP_LOCKOUT_SECONDS). */
const DEFAULT_LOCK_SECONDS = 15 * 60;

/**
 * Fire-and-forget haptics. A phone without a vibration motor, or a build
 * without the module, is not an error — and must never stop the code check.
 */
function buzz(kind: 'error' | 'success' | 'tick'): void {
  try {
    const done =
      kind === 'tick'
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(
            kind === 'error'
              ? Haptics.NotificationFeedbackType.Error
              : Haptics.NotificationFeedbackType.Success,
          );
    done.catch((err: unknown) => console.warn('[auth] haptics unavailable', err));
  } catch (err) {
    console.warn('[auth] haptics unavailable', err);
  }
}

/**
 * Step 3 of sign-in: the 4-digit code from the SMS.
 *
 * A wrong code used to read "Unauthorized Exception" and leave the keyboard
 * closed (the field turned read-only while checking, which on Android drops
 * the keyboard, and the focus() that followed ran while it was still
 * read-only). Now a wrong code says what to do, clears the boxes, rings the
 * first one in red and opens the keyboard on it.
 */
export default function OtpVerifyScreen() {
  const t = useTheme();
  const { phone, societyId, societyName } = useLocalSearchParams<{
    phone: string;
    societyId: string;
    societyName?: string;
  }>();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<OtpErrorCopy | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const inputRef = useRef<TextInput | null>(null);
  // Guards the auto-submit so an SMS arriving mid-verify can't fire twice.
  const submittingRef = useRef(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, []);

  /** Back to the code field, keyboard open, ready for the next try. */
  const reopenKeyboard = useCallback(() => focusWithKeyboard(inputRef), []);

  const handleVerify = useCallback(
    async (digits: string) => {
      if (digits.length !== OTP_LENGTH || submittingRef.current || locked) return;
      submittingRef.current = true;
      setVerifying(true);
      setError(null);
      setNotice(null);
      try {
        const raw = await api.post<object>('/auth/verify-otp', { phone, societyId, otp: digits });
        const res = unwrapApiEnvelope<VerifyOtpPayload>(raw);

        if (isVerifyOtpTotpChallenge(res)) {
          Alert.alert(
            '2FA required',
            'Please complete verification through the channel your society uses.',
          );
          return;
        }

        const token = res.accessToken || res.token;
        if (!token) throw new Error('Login response did not include a token.');
        buzz('success');
        await setAuth(token, res.refreshToken ?? null, res.user, societyId);
        await offerBiometric();

        // Even with status=ACTIVE the user may not have a Resident row, so probe
        // /residents/me first and avoid a visible 404-then-redirect flicker.
        let target: '/(tabs)' | '/(auth)/profile-setup' | '/(auth)/pending-approval' =
          '/(auth)/profile-setup';
        if (res.user.status === 'ACTIVE') {
          try {
            await api.get<unknown>('/residents/me');
            target = '/(tabs)';
          } catch {
            target = '/(auth)/pending-approval';
          }
        }
        router.replace(target);
      } catch (err) {
        const copy = otpErrorMessage(err, 'verify');
        setError(copy);
        setCode('');
        buzz('error');
        if (copy.kind === 'locked') {
          // Nothing typed now can work; let them ask for a new code once the
          // lock has passed.
          setLocked(true);
          setCountdown(DEFAULT_LOCK_SECONDS);
          Keyboard.dismiss();
        } else {
          // An expired code: a new one can be requested straight away.
          if (copy.kind === 'expired') setCountdown(0);
          reopenKeyboard();
        }
      } finally {
        submittingRef.current = false;
        setVerifying(false);
      }
    },
    [locked, phone, reopenKeyboard, setAuth, societyId],
  );

  const fillFromSms = useCallback(
    (sms: string) => {
      const digits = toAsciiDigits(sms).slice(0, OTP_LENGTH);
      if (digits.length !== OTP_LENGTH) return;
      setCode(digits);
      setError(null);
      buzz('success');
      void handleVerify(digits);
    },
    [handleVerify],
  );

  // Android SMS Retriever — fills the code the moment the SMS lands.
  useSmsOtpAutoRead(OTP_LENGTH, fillFromSms);

  const handleChange = (digits: string) => {
    // The field stays editable while a code is checked (so the keyboard stays
    // up); typing over a code in flight is ignored rather than racing it.
    if (verifying) return;
    setCode(digits);
    if (error) setError(null);
    if (notice) setNotice(null);
    // Submit as soon as the last digit lands — typed, pasted or autofilled.
    if (digits.length === OTP_LENGTH) {
      buzz('tick');
      void handleVerify(digits);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/auth/send-otp', { phone, societyId });
      setCode('');
      setLocked(false);
      setCountdown(RESEND_SECONDS);
      setNotice(`A new code is on its way to ${formatIndianMobile(phone)}.`);
      buzz('tick');
      reopenKeyboard();
    } catch (err) {
      setError(otpErrorMessage(err, 'send'));
    } finally {
      setResending(false);
    }
  };

  const complete = code.length === OTP_LENGTH;
  const showResendProminent = error?.kind === 'expired' || error?.kind === 'wrong_code';

  return (
    <AuthScreen
      hero={{
        icon: 'chatbubble-ellipses',
        step: { current: 3, total: 3 },
        onBack: () => router.back(),
        title: 'Verify your number',
        subtitle: (
          <ThemedText variant="body" color={ramps.primary['100']}>
            Enter the {OTP_LENGTH}-digit code we sent to{' '}
            <ThemedText variant="body" weight="bold" color={palette['primary-foreground']}>
              {formatIndianMobile(phone)}
            </ThemedText>
          </ThemedText>
        ),
      }}
    >
      <AuthSheet>
        <View style={[styles.labelRow, { marginBottom: 10 }]}>
          <ThemedText variant="body" weight="bold">
            {OTP_LENGTH}-digit code
          </ThemedText>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Change phone number"
            hitSlop={12}
            style={[styles.inline, { minHeight: t.touchTargetSm, gap: 4 }]}
          >
            <Ionicons name="create-outline" size={t.iconSm} color={palette.primary} />
            <ThemedText variant="body" weight="bold" color={palette.primary}>
              Change number
            </ThemedText>
          </Pressable>
        </View>

        <OtpCodeField
          value={code}
          onChange={handleChange}
          length={OTP_LENGTH}
          inputRef={inputRef}
          focused={focused}
          onFocusChange={setFocused}
          error={!!error && error.kind !== 'network'}
          disabled={locked}
        />

        {error ? (
          <AuthMessage tone="danger" testID="otp-error">
            {error.message}
          </AuthMessage>
        ) : notice ? (
          <AuthMessage tone="success" testID="otp-notice">
            {notice}
          </AuthMessage>
        ) : (
          <ThemedText
            variant="body"
            color={t.textSecondary}
            style={{ marginTop: t.sectionGap - 4 }}
          >
            {verifying ? 'Checking the code…' : 'The code fills in by itself when the SMS arrives.'}
          </ThemedText>
        )}

        <View style={{ marginTop: t.sectionGap + 4 }}>
          <AuthButton
            onPress={() => handleVerify(code)}
            disabled={!complete || locked}
            loading={verifying}
            accessibilityLabel="Verify code"
            testID="verify-otp"
          >
            Verify
          </AuthButton>
        </View>

        <View style={[styles.resendRow, { marginTop: t.sectionGap }]}>
          {countdown > 0 ? (
            <View testID="resend-countdown">
              <ThemedText variant="body" color={t.textSecondary}>
                {locked ? 'You can ask for a new code in ' : 'Resend code in '}
                <ThemedText variant="body" weight="bold" color={t.textPrimary}>
                  {formatCountdown(countdown)}
                </ThemedText>
              </ThemedText>
            </View>
          ) : (
            <Tappable
              onPress={handleResend}
              disabled={resending}
              accessibilityRole="button"
              accessibilityLabel="Resend code"
              accessibilityState={{ disabled: resending, busy: resending }}
              testID="resend-code"
              style={[
                styles.inline,
                styles.resendButton,
                {
                  minHeight: t.touchTarget,
                  paddingHorizontal: t.cardPadding,
                  gap: 6,
                  borderColor: palette.primary,
                  backgroundColor: showResendProminent ? ramps.primary['50'] : palette.background,
                },
              ]}
              pressedStyle={styles.pressed}
            >
              <Ionicons name="refresh" size={t.iconSm + 2} color={palette.primary} />
              <ThemedText variant="body" weight="bold" color={palette.primary}>
                {resending ? 'Sending…' : 'Resend code'}
              </ThemedText>
            </Tappable>
          )}
        </View>
      </AuthSheet>

      {societyName ? (
        <ThemedText
          variant="caption"
          color={t.textMuted}
          style={{
            ...styles.footnote,
            marginTop: t.sectionGap,
            paddingHorizontal: t.screenPadding,
          }}
        >
          Signing in to {societyName}
        </ThemedText>
      ) : null}
    </AuthScreen>
  );
}

/** 45 → "45s", 900 → "15:00". */
function formatCountdown(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** After a first sign-in on this phone, offer the fingerprint next time. */
async function offerBiometric(): Promise<void> {
  if (!BIOMETRIC_LOGIN_ENABLED || !LocalAuthentication) return;
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    const alreadyEnabled = await SecureStore.getItemAsync('biometricEnabled');
    if (!hasHardware || !isEnrolled || alreadyEnabled === 'true') return;
    Alert.alert('Enable biometric login', 'Use Face ID / fingerprint to sign in next time?', [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Enable',
        onPress: () => {
          SecureStore.setItemAsync('biometricEnabled', 'true').catch((err: unknown) =>
            console.warn('[auth] could not save the biometric preference', err),
          );
        },
      },
    ]);
  } catch (err) {
    // Not critical: sign-in has already succeeded.
    console.warn('[auth] biometric offer skipped', err);
  }
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inline: { flexDirection: 'row', alignItems: 'center' },
  resendRow: { alignItems: 'center' },
  resendButton: { borderRadius: 9999, borderWidth: 1.5 },
  pressed: { opacity: 0.8 },
  footnote: { textAlign: 'center' },
});
