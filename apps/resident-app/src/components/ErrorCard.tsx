import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, ErrorState, Text, useDesignSystem } from '@marzi/ui-native';

type Props = {
  /** The screen's own words, e.g. "Your requests couldn't be loaded…". */
  message?: string;
  onRetry?: () => void;
};

const DEFAULT_MESSAGE = "Something didn't load. Please try again — your information is safe.";

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();

/**
 * A load that failed, on a white card in the middle of the screen: what went
 * wrong in the screen's own words, Try again, and who to ask if it persists.
 *
 * Offline is told apart from failure: React Query's onlineManager follows
 * NetInfo (src/lib/query-client.ts), and while the phone is offline the card
 * blames the connection instead of the app.
 */
export function ErrorCard({ message, onRetry }: Props) {
  const ds = useDesignSystem();
  const online = useSyncExternalStore(subscribe, isOnline, isOnline);
  return (
    <View style={[styles.centre, { padding: ds.sizes.screenPadding }]}>
      <View style={styles.card}>
        <Card padding="lg">
          {online ? (
            <ErrorState body={message ?? DEFAULT_MESSAGE} onRetry={onRetry} />
          ) : (
            <ErrorState offline onRetry={onRetry} />
          )}
          <Text variant="caption" tone="muted" style={styles.hint}>
            If this keeps happening, please contact the society office.
          </Text>
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%' },
  hint: { textAlign: 'center' },
});
