import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  ChipGroup,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';

/** The server's IncidentType, in the guard's words. */
const TYPES = [
  { value: 'THEFT', label: 'Theft' },
  { value: 'TRESPASSING', label: 'Trespassing' },
  { value: 'VANDALISM', label: 'Vandalism' },
  { value: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious activity' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'OTHER', label: 'Other' },
] as const;
type IncidentType = (typeof TYPES)[number]['value'];

const SEVERITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
] as const;
type Severity = (typeof SEVERITIES)[number]['value'];

/** The server refuses less (ReportIncidentDto); "Theft" alone is not enough to act on. */
const MIN_DESCRIPTION = 10;
const MAX_DESCRIPTION = 2000;

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/**
 * Report an incident to the office: what kind, how serious, what happened.
 * High and Critical reach the admins' phones at once; the rest wait in
 * Admin → Security. An emergency that needs people running is SOS, not this.
 */
export default function NewIncidentScreen() {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const [type, setType] = useState<IncidentType | null>(null);
  const [severity, setSeverity] = useState<Severity>('LOW');
  const [description, setDescription] = useState('');

  const text = description.trim();
  const missing: string[] = [];
  if (!type) missing.push('type');
  if (!text) missing.push('what happened');
  else if (text.length < MIN_DESCRIPTION) missing.push('a little more about what happened');

  const urgent = severity === 'HIGH' || severity === 'CRITICAL';

  const report = useMutation({
    mutationFn: () => api.post('/security/incidents', { type, severity, description: text }),
    onSuccess: () => {
      toast.show({ message: 'Reported to the office', tone: 'success' });
      router.back();
    },
  });

  const canSubmit = missing.length === 0 && !report.isPending;

  return (
    <SafeAreaView
      testID="staff-new-incident"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Report incident" subtitle="Tell the office what happened" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fill}
      >
        <ScrollView
          contentContainerStyle={{
            padding: ds.sizes.screenPadding,
            gap: ds.sizes.sectionGap * 1.5,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Section title="1. What kind of incident?">
            <ChipGroup<IncidentType>
              accessibilityLabel="Kind of incident"
              options={TYPES.map((t) => ({ value: t.value, label: t.label }))}
              value={type ? [type] : []}
              onChange={(picked) => {
                if (picked[0]) setType(picked[0]);
              }}
            />
          </Section>

          <Section title="2. How serious?">
            <ChipGroup<Severity>
              accessibilityLabel="How serious"
              options={SEVERITIES.map((s) => ({ value: s.value, label: s.label }))}
              value={[severity]}
              onChange={(picked) => {
                if (picked[0]) setSeverity(picked[0]);
              }}
            />
            <Text variant="body" tone={urgent ? 'destructive' : 'muted'}>
              {urgent
                ? 'The office is alerted on their phones at once.'
                : 'The office will see it in their security list.'}
            </Text>
          </Section>

          <Section title="3. What happened?">
            <TextField
              label="What happened?"
              value={description}
              onChangeText={setDescription}
              placeholder="Where, when, who was involved"
              hint="At least 10 characters"
              multiline
              lines={5}
              maxLength={MAX_DESCRIPTION}
            />
          </Section>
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
          {report.isError ? (
            <Banner
              tone="danger"
              title="Not reported"
              body={errorText(report.error, 'Please try again.')}
              action={{ label: 'Try again', onPress: () => report.mutate() }}
            />
          ) : null}
          <Button
            size="lg"
            fullWidth
            icon="alert-circle-outline"
            disabled={!canSubmit}
            loading={report.isPending}
            onPress={() => report.mutate()}
          >
            Report incident
          </Button>
          {missing.length > 0 ? (
            <Text variant="caption" tone="muted" style={styles.centredText}>
              Still needed: {missing.join(', ')}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.gap}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  centredText: { textAlign: 'center' },
  footer: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
});
