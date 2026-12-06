import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance, { SUPPORTED_LOCALES, setLocale, type AppLocale } from '../../src/lib/i18n';

export default function LanguageScreen() {
  const { t, i18n } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const current = i18n.language as AppLocale;

  return (
    <SafeAreaView
      testID="staff-language"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('settings.language')} />
      <ScrollView contentContainerStyle={{ padding: ds.sizes.screenPadding }}>
        <SettingsGroup>
          {SUPPORTED_LOCALES.map((l) => {
            const chosen = current === l.code;
            return (
              <Tappable
                key={l.code}
                onPress={() => void setLocale(l.code)}
                accessibilityRole="radio"
                accessibilityLabel={`${l.native}, ${l.name}`}
                accessibilityState={{ checked: chosen }}
                style={[
                  styles.row,
                  { minHeight: ds.sizes.listRowMinHeight, paddingHorizontal: ds.sizes.cardPadding },
                ]}
                pressedStyle={{ backgroundColor: ds.colors.muted }}
              >
                <View style={styles.flex1}>
                  <Text variant="bodyStrong">{l.native}</Text>
                  <Text variant="caption" tone="muted">
                    {l.name}
                  </Text>
                </View>
                {chosen ? (
                  <Ionicons name="checkmark-circle" size={24} color={ds.colors['primary-ink']} />
                ) : null}
              </Tappable>
            );
          })}
        </SettingsGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
});
