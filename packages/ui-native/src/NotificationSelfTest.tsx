import { StyleSheet, View } from 'react-native';

import { spacing } from '@marzi/tokens/native';
import type { NotificationSelfTestProps, SelfTestPhoneView } from '@marzi/ui-core';

import { StatusChip } from './Badge';
import { Banner } from './Banner';
import { Button } from './Button';
import { Card } from './Card';
import { Stack } from './Stack';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * "Test my notifications": a real push to each of the reader's phones, then
 * the outcome and every phone's answer. The copy arrives final from
 * @societyos/mobile-core (describeSelfTest); this lays it out:
 *
 *  - the button is the screen's one primary action, busy while the test runs;
 *  - the outcome is a Banner, announced when it appears;
 *  - each phone states its result in words beside a tone (never colour
 *    alone) and is read as one sentence; its advice is never truncated,
 *    because it is the sentence that says what to do.
 */
export function NotificationSelfTest({
  runLabel,
  onRun,
  running,
  outcome,
  phones,
  testID,
}: NotificationSelfTestProps) {
  return (
    <Stack testID={testID}>
      <Button tone="primary" onPress={onRun} loading={running}>
        {runLabel}
      </Button>
      {outcome ? <Banner {...outcome} /> : null}
      {phones.length > 0 ? (
        <Card padding="none">
          {phones.map((phone, index) => (
            <PhoneRow key={phone.key} phone={phone} divided={index > 0} />
          ))}
        </Card>
      ) : null}
    </Stack>
  );
}

function PhoneRow({ phone, divided }: { phone: SelfTestPhoneView; divided: boolean }) {
  const ds = useDesignSystem();
  return (
    <View
      accessible
      accessibilityLabel={[phone.label, phone.status, phone.advice].filter(Boolean).join('. ')}
      style={[
        { padding: ds.sizes.cardPadding, gap: spacing.xs },
        divided && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: ds.colors.border },
      ]}
    >
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.label}>
          {phone.label}
        </Text>
        <StatusChip tone={phone.tone}>{phone.status}</StatusChip>
      </View>
      {phone.advice ? <Text variant="body">{phone.advice}</Text> : null}
      {phone.code ? (
        <Text variant="caption" tone="muted">
          {phone.code}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { flex: 1 },
});
