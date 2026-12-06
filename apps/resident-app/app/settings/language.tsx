import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Divider,
  Screen,
  ScreenHeader,
  Tappable,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';

const LANGUAGE_KEY = 'app_language';

const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
] as const;

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

// Gated off on iOS (App Review: placeholder / developer screen) — see src/lib/features.ts.
export default function LanguageScreenGate() {
  if (!UNFINISHED_SCREENS_ENABLED) return <Redirect href="/(tabs)" />;
  return <LanguageScreen />;
}

/**
 * The app has no translations yet: nothing reads this choice. It used to
 * say "Restart the app to apply", which a resident did and found nothing
 * changed. It now says the app is in English for now and keeps the choice
 * for when translations arrive.
 */
function LanguageScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const [selected, setSelected] = useState<string>('en');
  const [initial, setInitial] = useState<string>('en');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((stored) => {
        if (!live) return;
        const code = stored ?? 'en';
        setSelected(code);
        setInitial(code);
      })
      .catch((err: unknown) => {
        // Unreadable storage: start from English, which is what the app shows.
        console.warn('[language] could not read the saved language', err);
      });
    return () => {
      live = false;
    };
  }, []);

  const save = async () => {
    if (selected === initial) {
      back();
      return;
    }
    setSaving(true);
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, selected);
      toast.show({ tone: 'success', message: 'Saved.' });
      back();
    } catch {
      toast.show({ tone: 'danger', message: 'Not saved. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Language" onBack={back} />}
      footer={
        <Button fullWidth loading={saving} disabled={saving} onPress={() => void save()}>
          Save
        </Button>
      }
    >
      <Banner
        tone="info"
        title="The app is in English for now"
        body="Other languages are not ready yet. Choose yours and we will keep it for when they are."
      />

      <Card padding="none">
        <View accessibilityRole="radiogroup">
          {LANGUAGES.map((lang, i) => {
            const checked = selected === lang.code;
            const sameName = lang.native === lang.label;
            return (
              <Fragment key={lang.code}>
                {i > 0 ? <Divider /> : null}
                <Tappable
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  accessibilityLabel={sameName ? lang.label : `${lang.label}, ${lang.native}`}
                  onPress={() => setSelected(lang.code)}
                  style={[
                    styles.row,
                    {
                      minHeight: ds.sizes.listRowMinHeight,
                      paddingHorizontal: ds.sizes.cardPadding,
                      backgroundColor: checked ? ds.colors['band-subtle'] : undefined,
                    },
                  ]}
                >
                  <View style={styles.flex1}>
                    <Text variant="bodyStrong">{lang.native}</Text>
                    {sameName ? null : (
                      <Text variant="caption" tone="muted">
                        {lang.label}
                      </Text>
                    )}
                  </View>
                  <Ionicons
                    name={checked ? 'radio-button-on' : 'radio-button-off'}
                    size={24}
                    color={checked ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
                  />
                </Tappable>
              </Fragment>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  flex1: { flex: 1, gap: 2 },
});
