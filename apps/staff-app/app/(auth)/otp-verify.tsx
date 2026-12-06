import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, View } from 'react-native';

import { Banner, Button, OtpField, Text, TextLink } from '@marzi/ui-native';

import {
  unwrapApiEnvelope,
  isVerifyOtpTotpChallenge,
  type VerifyOtpPayload,
  type StaffUser,
} from '@societyos/api-client';
import { formatIndianMobile, swallow } from '@societyos/mobile-core';

import { AuthFrame } from '../../src/components/auth/AuthFrame';
import { api, otpErrorMessage } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth.store';
import { useLockStore } from '../../src/store/lock.store';

const OTP_LENGTH = 4;
const RESEND_SECONDS = 30;
/** Seconds a lockout lasts when the server does not say (OTP_LOCKOUT_SECONDS). */
const DEFAULT_LOCK_SECONDS = 15 * 60;

/** "0:30", "14:05": a countdown read at a glance. */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * The code step. OtpField is ONE input behind the drawn boxes, so paste, SMS
 * autofill and backspace are the platform's own behaviour. The code is checked
 * as soon as the last digit is in; Verify is there for anyone who expects a
 * button, and shows that the check is running.
 */
export default function OtpVerifyScreen() {
  const { phone = '', societyId: paramSocietyId } = useLocalSearchParams<{
    phone: string;
    societyId?: string;
  }>();
  const societyId = paramSocietyId ?? '';
  const setAuth = useAuthStore((s) => s.setAuth);

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(RESEND_SECONDS);

  // Guards against the auto-submit firing twice (autofill setting the value
  // while the user is also typing the last digit).
  const submitting = useRef(false);
  const release = () => {
    submitting.current = false;
  };

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const t = setTimeout(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCountdown]);

  /** Show an error and read it out, since red boxes alone say nothing to TalkBack. */
  const showError = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const handleVerify = async (value: string) => {
    if (submitting.current || locked) return;
    if (!societyId) {
      router.replace('/(auth)/society-select' as never);
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError(null);
    try {
      const raw = await api.post<object>('/auth/verify-otp', {
        phone: `+91${phone}`,
        otp: value,
        societyId,
        // Unknown numbers are refused instead of becoming pending residents.
        client: 'staff',
      });
      const res = unwrapApiEnvelope<VerifyOtpPayload>(raw);

      if (isVerifyOtpTotpChallenge(res)) {
        showError(
          'This account needs two-factor authentication. Please use the admin portal or contact support.',
        );
        setCode('');
        return;
      }

      const accessToken = res.accessToken || res.token;
      if (!accessToken) throw new Error('Login response did not include an access token.');

      const user: StaffUser = {
        id: res.user.id,
        name: res.user.name ?? '',
        phone: res.user.phone,
        role: res.user.role,
        societyId: res.user.societyId ?? societyId,
      };

      await setAuth(accessToken, res.refreshToken ?? null, user);
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      // Every session gets its own PIN (sign-out clears it). Going straight to
      // Home ran a new sign-in with no lock until the next cold start.
      router.replace(
        useLockStore.getState().hasPin ? ('/(tabs)' as never) : ('/(auth)/pin-setup' as never),
      );
    } catch (err) {
      // Inline, not an Alert: the old modal had to be dismissed before the
      // boxes were visible again, and cleared the code with no reason left.
      const copy = otpErrorMessage(err, 'verify');
      showError(copy.message);
      setCode('');
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
      if (copy.kind === 'locked') {
        // Nothing typed now can work: wait out the lock, then a new code.
        setLocked(true);
        setResendCountdown(DEFAULT_LOCK_SECONDS);
        Keyboard.dismiss();
      } else if (copy.kind === 'expired') {
        // A new code can be requested straight away.
        setResendCountdown(0);
      }
    } finally {
      release();
      setLoading(false);
    }
  };

  const handleChange = (digits: string) => {
    // Typing over a code that is being checked would race it.
    if (loading) return;
    setCode(digits);
    if (error) setError(null);
    if (digits.length === OTP_LENGTH) {
      void swallow(() => Haptics.selectionAsync());
      void handleVerify(digits);
    }
  };

  const handleResend = async () => {
    if (resending || resendCountdown > 0) return;
    setResending(true);
    setError(null);
    try {
      await api.post('/auth/send-otp', { phone: `+91${phone}`, societyId });
      setResendCountdown(RESEND_SECONDS);
      setLocked(false);
      setCode('');
      AccessibilityInfo.announceForAccessibility('A new code has been sent.');
    } catch (err) {
      showError(otpErrorMessage(err, 'send').message);
    } finally {
      setResending(false);
    }
  };

  let resend = (
    <TextLink onPress={() => void handleResend()} testID="otp-resend">
      Resend code
    </TextLink>
  );
  if (resending) {
    resend = (
      <Text variant="body" tone="muted">
        Sending a new code…
      </Text>
    );
  } else if (resendCountdown > 0) {
    resend = (
      <Text variant="body" tone="muted">
        Didn’t get it? You can ask for a new code in {clock(resendCountdown)}
      </Text>
    );
  }

  return (
    <AuthFrame
      hero={{
        icon: 'chatbubble-ellipses',
        step: { current: 3, total: 3 },
        title: 'Enter the code',
        subtitle: `Sent by SMS to +91 ${formatIndianMobile(phone)}`,
        onBack: () => router.back(),
      }}
      after={
        <>
          {resend}
          <TextLink onPress={() => router.back()}>Use a different number</TextLink>
        </>
      }
    >
      <OtpField
        value={code}
        onChange={handleChange}
        length={OTP_LENGTH}
        error={!!error}
        disabled={locked}
        testID="otp-field"
      />
      {error ? (
        <View accessibilityLiveRegion="polite">
          <Banner tone="danger" title={error} testID="otp-error" />
        </View>
      ) : null}
      <Button
        size="lg"
        fullWidth
        onPress={() => void handleVerify(code)}
        disabled={code.length !== OTP_LENGTH || locked}
        loading={loading}
      >
        Verify
      </Button>
    </AuthFrame>
  );
}
