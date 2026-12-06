import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Text, useDesignSystem } from '@marzi/ui-native';

/**
 * A request's steps, each said in words ("Assigned: done", "On the way:
 * now", "Completed: not yet"), so progress is never colour alone.
 * `completed` marks the current step done rather than in progress.
 */
export function ProgressSteps({
  steps,
  current,
  completed,
}: {
  steps: readonly string[];
  current: number;
  completed: boolean;
}) {
  const ds = useDesignSystem();
  return (
    <View style={styles.steps}>
      {steps.map((step, i) => {
        const done = i < current || (completed && i === current);
        const now = i === current && !completed;
        let state = 'not yet';
        if (done) state = 'done';
        else if (now) state = 'now';
        return (
          <View key={step} accessible accessibilityLabel={`${step}: ${state}`} style={styles.step}>
            <View
              style={[
                styles.dot,
                done && {
                  backgroundColor: ds.tones.success.ink,
                  borderColor: ds.tones.success.ink,
                },
                now && { borderColor: ds.colors.ring, backgroundColor: ds.colors.card },
                !done &&
                  !now && { borderColor: ds.colors.border, backgroundColor: ds.colors.muted },
              ]}
            >
              {done ? <Ionicons name="checkmark" size={18} color={ds.colors.card} /> : null}
            </View>
            <Text variant={now ? 'bodyStrong' : 'body'} tone={done || now ? 'default' : 'muted'}>
              {step}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { gap: 16, marginTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: {
    width: 32,
    height: 32,
    borderRadius: radiusRoles.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
