import { Stack } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Button, Text, useDesignSystem } from '@marzi/ui-native';

import { AppHeader } from '../ui/AppHeader';

type ButtonProps = ComponentProps<typeof Button>;

/**
 * The frame of a task step (start, complete, dispute response): the band,
 * a scrolling form, and a sticky footer with the one action. A failure shows
 * in the footer, beside the button that caused it — these screens used
 * Alert.alert, which has to be dismissed before trying again. `hint` says
 * why the button is not ready yet, so a greyed button is never the only
 * message.
 */
export function TaskActionFrame({
  testID,
  title,
  children,
  action,
  error,
  hint,
}: {
  testID: string;
  title: string;
  children: ReactNode;
  action: {
    label: string;
    icon?: ButtonProps['icon'];
    tone?: ButtonProps['tone'];
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
  };
  error?: { title: string; body: string } | null;
  hint?: string | null;
}) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView
      testID={testID}
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={title} />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.fill}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        >
          {children}
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              backgroundColor: ds.colors.card,
              borderTopColor: ds.colors.border,
              paddingHorizontal: ds.sizes.screenPadding,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          {error ? <Banner tone="danger" title={error.title} body={error.body} /> : null}
          <Button
            size="lg"
            fullWidth
            tone={action.tone}
            icon={action.icon}
            disabled={action.disabled}
            loading={action.loading}
            onPress={action.onPress}
          >
            {action.label}
          </Button>
          {hint ? (
            <Text variant="caption" tone="muted" style={styles.centredText}>
              {hint}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A titled card section inside a task step. */
export function StepHeading({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.heading}>
      <Text variant="headline" accessibilityRole="header" style={styles.fill}>
        {title}
      </Text>
      {detail ? (
        <Text variant="caption" tone="muted">
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centredText: { textAlign: 'center' },
  footer: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
});
