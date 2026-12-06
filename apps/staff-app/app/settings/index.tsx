import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ListRow, SegmentedControl, SwitchRow, Text, useDesignSystem } from '@marzi/ui-native';

import { RowIcon, SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';
import { useSettingsStore, type ThemeMode } from '../../src/store/settings.store';

export default function SettingsScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const { theme, largeText, dataSaver, biometricEnabled, setTheme, setLargeText, setDataSaver } =
    useSettingsStore();

  return (
    <SafeAreaView
      testID="staff-settings"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('settings.title')} />
      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        <SettingsGroup>
          <ListRow
            leading={<RowIcon icon="notifications-outline" />}
            title={t('settings.notifications')}
            trailing="chevron"
            onPress={() => router.push('/settings/notifications')}
          />
          <ListRow
            leading={<RowIcon icon="shield-checkmark-outline" />}
            title="Permissions"
            trailing="chevron"
            onPress={() => router.push('/settings/permissions')}
          />
          <ListRow
            leading={<RowIcon icon="globe-outline" />}
            title={t('settings.language')}
            trailing="chevron"
            onPress={() => router.push('/settings/language')}
          />
        </SettingsGroup>

        <SettingsGroup>
          <View style={[styles.theme, { padding: ds.sizes.cardPadding }]}>
            <Text variant="bodyStrong">{t('settings.theme')}</Text>
            <SegmentedControl<ThemeMode>
              accessibilityLabel={t('settings.theme')}
              options={[
                { value: 'light', label: t('settings.light') },
                { value: 'dark', label: t('settings.dark') },
                { value: 'system', label: t('settings.system') },
              ]}
              value={theme}
              onChange={(v) => void setTheme(v)}
            />
          </View>
          <SwitchRow
            label={t('settings.largeText')}
            value={largeText}
            onValueChange={(v) => void setLargeText(v)}
          />
          <SwitchRow
            label={t('settings.dataSaver')}
            description={t('settings.dataSaverHint')}
            value={dataSaver}
            onValueChange={(v) => void setDataSaver(v)}
          />
          <ListRow
            leading={<RowIcon icon="lock-closed-outline" />}
            title="Screen lock"
            subtitle={biometricEnabled ? t('settings.on', 'On') : t('settings.off', 'Off')}
            trailing="chevron"
            onPress={() => router.push('/settings/security')}
          />
        </SettingsGroup>

        <SettingsGroup>
          <ListRow
            leading={<RowIcon icon="help-circle-outline" />}
            title={t('settings.help')}
            trailing="chevron"
            onPress={() => router.push('/settings/help')}
          />
          <ListRow
            leading={<RowIcon icon="information-circle-outline" />}
            title={t('settings.about')}
            trailing="chevron"
            onPress={() => router.push('/settings/about')}
          />
        </SettingsGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: 20 },
  theme: { gap: 12 },
});
