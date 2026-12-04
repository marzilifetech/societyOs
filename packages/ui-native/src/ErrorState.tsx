import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { STATE_COPY, type ErrorStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

const COPY = {
  offline: { ...STATE_COPY.offline, icon: 'cloud-offline-outline' },
  error: { ...STATE_COPY.error, icon: 'alert-circle-outline' },
} as const;

/** A load that failed — said plainly, never as an empty list, with a way to try again. */
export function ErrorState({ title, body, onRetry, offline = false, testID }: ErrorStateProps) {
  const ds = useDesignSystem();
  const copy = COPY[offline ? 'offline' : 'error'];
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{ alignItems: 'center', gap: 12, paddingVertical: ds.sizes.bandPaddingY }}
    >
      <Ionicons name={copy.icon} size={ds.sizes.iconXl} color={ds.colors['muted-foreground']} />
      <Text variant="title3" style={{ textAlign: 'center' }}>
        {title ?? copy.title}
      </Text>
      <Text variant="body" tone="muted" style={{ textAlign: 'center' }}>
        {body ?? copy.body}
      </Text>
      {onRetry ? <Button onPress={onRetry}>{STATE_COPY.retry}</Button> : null}
    </View>
  );
}
