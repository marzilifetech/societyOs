import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button, Card, Text, useToast } from '@marzi/ui-native';

import { useAccessibilityStore } from '../../store/accessibility.store';

/**
 * Home's one-time question: make text and buttons bigger?
 *
 * Senior mode is opt-in, and its switch lives in Profile and Settings →
 * Accessibility — where the people it is for are least likely to look. So
 * Home asks once, in plain words, and the answer sticks either way. Nothing
 * shows until the saved settings have loaded, so it never flashes for
 * someone who has already answered.
 *
 * `style` is for the space around it, so a screen keeps no empty gap once it
 * has been answered.
 */
export function SeniorModePrompt({ style }: { style?: StyleProp<ViewStyle> }) {
  const toast = useToast();
  const ask = useAccessibilityStore((s) => s.hydrated && !s.seniorMode && !s.seniorPromptAnswered);
  const answer = useAccessibilityStore((s) => s.answerSeniorPrompt);
  if (!ask) return null;

  return (
    <View style={style}>
      <Card variant="tinted" tint="info" padding="lg">
        <View style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            Make text and buttons bigger?
          </Text>
          <Text variant="body" tone="muted">
            Bigger text and buttons are easier to read and to tap.
          </Text>
          <Button
            onPress={() => {
              answer(true);
              toast.show({
                message: 'Text and buttons are bigger now. You can change this in Profile.',
                tone: 'success',
              });
            }}
          >
            Make them bigger
          </Button>
          <Button tone="outline" onPress={() => answer(false)}>
            Keep them as they are
          </Button>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
});
