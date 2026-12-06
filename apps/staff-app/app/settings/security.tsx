import * as LocalAuthentication from 'expo-local-authentication';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner, SegmentedControl, SwitchRow, Text, useDesignSystem } from '@marzi/ui-native';

import { SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';
import { useSettingsStore } from '../../src/store/settings.store';

/**
 * Biometric unlock and auto-lock. These once lived at the foot of Settings →
 * Notifications, so a guard looking for the screen lock scrolled past every
 * notification toggle to find it.
 */
const AUTO_LOCK = [
  { value: '1', label: '1 min' },
  { value: '5', label: '5 min' },
  { value: '15', label: '15 min' },
  { value: '60', label: '1 hour' },
];

export default function SecuritySettingsScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const { biometricEnabled, setBiometricEnabled, autoLockMinutes, setAutoLockMinutes } =
    useSettingsStore();
  const [unavailable, setUnavailable] = useState(false);

  const handleBiometricToggle = async (v: boolean) => {
    setUnavailable(false);
    if (v) {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has || !enrolled) {
        setUnavailable(true);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Turn on fingerprint or face unlock',
      });
      if (!result.success) return;
    }
    await setBiometricEnabled(v);
  };

  return (
    <SafeAreaView
      testID="staff-security"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Screen lock" subtitle="Keep your shift data private" />
      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        <SettingsGroup>
          <SwitchRow
            label={t('settings.biometric')}
            description="Unlock with your fingerprint or face instead of a PIN"
            value={biometricEnabled}
            onValueChange={(v) => void handleBiometricToggle(v)}
          />
        </SettingsGroup>
        {unavailable ? (
          <Banner
            tone="warning"
            title="Not available on this phone"
            body="No fingerprint or face unlock is set up on this phone. Add one in your phone settings first."
          />
        ) : null}

        <SettingsGroup title="Lock after">
          <View style={[styles.lock, { padding: ds.sizes.cardPadding }]}>
            <Text variant="body" tone="muted">
              Ask for the PIN or fingerprint when the app has been in the background this long.
            </Text>
            <SegmentedControl<string>
              accessibilityLabel="Lock after"
              options={AUTO_LOCK}
              value={String(autoLockMinutes)}
              onChange={(v) => void setAutoLockMinutes(Number(v))}
            />
          </View>
        </SettingsGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: 20 },
  lock: { gap: 12 },
});
