import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button, Text, TextField } from '@marzi/ui-native';

import { formatIndianMobile, toAsciiDigits } from '@societyos/mobile-core';

import { AuthFrame } from '../../src/components/auth/AuthFrame';
import { api, otpErrorMessage } from '../../src/lib/api';

export default function PhoneEntryScreen() {
  const { societyId, societyName } = useLocalSearchParams<{
    societyId?: string;
    societyName?: string;
  }>();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isValid = phone.length === 10;

  const handleChange = (text: string) => {
    // Digits only, Indian numerals included; the display space is dropped.
    setPhone(toAsciiDigits(text).slice(0, 10));
    if (error) setError(null);
  };

  const handleContinue = async () => {
    if (!societyId) {
      router.replace('/(auth)/society-select' as never);
      return;
    }
    if (!isValid || loading) return;
    setLoading(true);
    setError(null);
    try {
      await api.post('/auth/send-otp', { phone: `+91${phone}`, societyId });
      router.push({ pathname: '/(auth)/otp-verify', params: { phone, societyId } } as never);
    } catch (err) {
      // Inline, under the field it concerns: an Alert needed a second tap to
      // dismiss before the number could be corrected. Mapped, never the
      // server's own text (RULEBOOK §6.3).
      setError(otpErrorMessage(err, 'send').message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      hero={{
        icon: 'call',
        step: { current: 2, total: 3 },
        title: 'Enter your mobile number',
        subtitle: societyName ? `Staff at ${societyName}` : 'Marzi Staff',
        onBack: () => router.back(),
      }}
      after={
        <Text variant="caption" tone="muted" style={styles.centred}>
          Trouble signing in? Ask your supervisor to check your number is registered.
        </Text>
      }
    >
      <TextField
        label="Mobile number"
        value={formatIndianMobile(phone)}
        onChangeText={handleChange}
        prefix="+91"
        placeholder="98765 43210"
        keyboardType="number-pad"
        autoComplete="tel"
        maxLength={11 /* 10 digits + the display space */}
        error={error ?? undefined}
        hint="We will text you a 4-digit code to confirm it’s you."
      />
      <Button
        size="lg"
        fullWidth
        onPress={() => void handleContinue()}
        disabled={!isValid}
        loading={loading}
      >
        Get OTP
      </Button>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  centred: { textAlign: 'center' },
});
