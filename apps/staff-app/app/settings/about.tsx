import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';

const LINKS = [
  { label: 'Terms of Service', url: 'https://societyos.app/terms' },
  { label: 'Privacy Policy', url: 'https://societyos.app/privacy' },
  { label: 'Open Source Licences', url: 'https://societyos.app/licences' },
];

export default function AboutScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const name = Constants.expoConfig?.name ?? 'Marzi Staff';
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const build = Constants.expoConfig?.runtimeVersion ?? 'dev';

  return (
    <SafeAreaView
      testID="staff-about"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('settings.about')} />
      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        <Card padding="lg">
          <View style={styles.app}>
            <View style={[styles.mark, { backgroundColor: ds.colors['band-subtle'] }]}>
              <Ionicons name="business" size={28} color={ds.colors['primary-ink']} />
            </View>
            <Text variant="title3">{name}</Text>
            <Text variant="caption" tone="muted">
              Version {version} ({String(build)})
            </Text>
          </View>
        </Card>
        <SettingsGroup>
          {LINKS.map((l) => (
            <Tappable
              key={l.url}
              onPress={() => void swallow(() => Linking.openURL(l.url))}
              accessibilityRole="link"
              accessibilityLabel={l.label}
              style={[
                styles.link,
                { minHeight: ds.sizes.listRowMinHeight, paddingHorizontal: ds.sizes.cardPadding },
              ]}
              pressedStyle={{ backgroundColor: ds.colors.muted }}
            >
              <Text variant="bodyStrong" style={styles.flex1}>
                {l.label}
              </Text>
              <Ionicons name="open-outline" size={18} color={ds.colors['muted-foreground']} />
            </Tappable>
          ))}
        </SettingsGroup>
        <Text variant="caption" tone="muted" style={styles.center}>
          © {new Date().getFullYear()} SocietyOS. All rights reserved.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { gap: 16 },
  app: { alignItems: 'center', gap: 6 },
  mark: {
    width: 56,
    height: 56,
    borderRadius: radiusRoles.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  center: { textAlign: 'center' },
});
