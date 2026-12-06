import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Card,
  Screen,
  ScreenHeader,
  SwitchRow,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { useAccessibilityStore } from '../../src/store/accessibility.store';

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

const SCREEN_READER =
  Platform.OS === 'ios'
    ? {
        name: 'VoiceOver',
        how: 'Triple-click the side button to turn VoiceOver on or off. Swipe right to move between items, and double-tap to choose one.',
      }
    : {
        name: 'TalkBack',
        how: 'Open your phone’s Settings → Accessibility → TalkBack to turn it on. Swipe right to move between items, and double-tap to choose one.',
      };

/**
 * Settings → Accessibility. Senior mode is one switch: the whole app
 * re-scales the moment it is flipped (DesignSystemRoot reads the same
 * store), so this screen is its own preview. It used to offer the same
 * setting four times (a switch, two preview cards, two text columns).
 */
export default function AccessibilitySettingsScreen() {
  const ds = useDesignSystem();
  const seniorMode = useAccessibilityStore((s) => s.seniorMode);
  const setSeniorMode = useAccessibilityStore((s) => s.setSeniorMode);

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Accessibility"
          subtitle="Make the app easier to read and use."
          onBack={back}
        />
      }
    >
      <Card padding="none">
        <SwitchRow
          label="Larger text and buttons"
          description="Bigger text, bigger buttons and stronger contrast, everywhere in the app."
          value={seniorMode}
          onValueChange={setSeniorMode}
        />
      </Card>

      <Card>
        <View style={styles.gap}>
          <Text variant="overline" tone="muted">
            How text looks now
          </Text>
          <Text variant="title3">Good morning</Text>
          <Text variant="body">
            Your visitor is at the gate. Tap Let them in or Turn away when you are ready.
          </Text>
        </View>
      </Card>

      <Banner
        tone="info"
        title="Works with your phone’s settings"
        body="Larger text adds to the text size you have chosen for your phone. Use both together if that suits you best."
      />

      <Card>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Ionicons name="accessibility" size={24} color={ds.colors['primary-ink']} />
          </View>
          <View style={styles.flex1}>
            <Text variant="overline" tone="muted">
              Screen reader
            </Text>
            <Text variant="headline">{SCREEN_READER.name}</Text>
            <Text variant="body" tone="muted">
              {SCREEN_READER.how}
            </Text>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1, gap: 4 },
  gap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
