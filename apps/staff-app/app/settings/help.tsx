import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';

/**
 * Answers name the menus as they are now. Three had drifted: check-in is on
 * the Duty tab (not "Attendance"), the fingerprint switch moved to Screen
 * lock, and Telugu was missing from the languages.
 */
const FAQ: { q: string; a: string }[] = [
  {
    q: 'How do I check in for my shift?',
    a: 'Open the Duty tab and tap Check In. You must be inside the society; the app uses your phone’s location to confirm it.',
  },
  {
    q: 'What if I cannot check in because of location?',
    a: 'Walk closer to the society building and try again. If it still fails, ask your supervisor to mark your attendance by hand.',
  },
  {
    q: 'How do I apply for leave?',
    a: 'Go to Profile → Request Leave. Choose the type, the dates and a reason. Your supervisor approves or rejects it, and you can follow it in Leave History.',
  },
  {
    q: 'How do I add before and after photos to a task?',
    a: 'Open the task and tap Accept and start: the app asks for a before photo. When you tap Complete work, it asks for an after photo.',
  },
  {
    q: 'What happens if I have no internet?',
    a: 'You can still see your tasks and take photos. Updates wait and send themselves when you are back online.',
  },
  {
    q: 'How do I see my salary slip?',
    a: 'Profile → Salary Slips. Tap a month to open it.',
  },
  {
    q: 'Can I change the app language?',
    a: 'Yes. Go to Settings → Language and pick English, Hindi, Kannada, Tamil, Telugu or Marathi.',
  },
  {
    q: 'How do I turn on fingerprint unlock?',
    a: 'Go to Settings → Screen lock and turn on the switch. The phone asks for your fingerprint or face once to confirm.',
  },
  {
    q: 'What is Data Saver?',
    a: 'When it is on, photos are made smaller and images load only when you tap them. Useful on a slow connection.',
  },
  {
    q: 'How do I contact support?',
    a: 'Email staff-support@societyos.app or call your society office. We reply within one working day.',
  },
];

export default function HelpScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <SafeAreaView
      testID="staff-help"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('settings.help')} />
      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        {FAQ.map((item) => {
          const expanded = open === item.q;
          return (
            <Card key={item.q} padding="none">
              <Tappable
                onPress={() => setOpen(expanded ? null : item.q)}
                accessibilityRole="button"
                accessibilityLabel={item.q}
                accessibilityState={{ expanded }}
                style={[
                  styles.question,
                  { minHeight: ds.sizes.listRowMinHeight, paddingHorizontal: ds.sizes.cardPadding },
                ]}
                pressedStyle={{ backgroundColor: ds.colors.muted }}
              >
                <Text variant="bodyStrong" style={styles.flex1}>
                  {item.q}
                </Text>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={ds.colors['muted-foreground']}
                />
              </Tappable>
              {expanded ? (
                <View
                  style={{
                    paddingHorizontal: ds.sizes.cardPadding,
                    paddingBottom: ds.sizes.cardPadding,
                  }}
                >
                  <Text variant="body" tone="muted">
                    {item.a}
                  </Text>
                </View>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { gap: 8 },
  question: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
});
