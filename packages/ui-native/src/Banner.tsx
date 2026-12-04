import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { STATE_COPY, type BannerProps, type StatusTone } from '@marzi/ui-core';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { TextLink } from './TextLink';
import { useDesignSystem } from './useTokens';

const ICON: Record<
  StatusTone,
  'information-circle' | 'time' | 'checkmark-circle' | 'warning' | 'alert-circle' | 'ellipse'
> = {
  info: 'information-circle',
  progress: 'time',
  success: 'checkmark-circle',
  warning: 'warning',
  danger: 'alert-circle',
  neutral: 'ellipse',
};

/**
 * A message across the top of a screen or section: tone surface, an icon (so
 * colour is never the only signal), an optional action, and a named dismiss.
 * Announced politely when it appears.
 */
export function Banner({ tone, title, body, action, onDismiss, testID }: BannerProps) {
  const ds = useDesignSystem();
  const t = ds.tones[tone];
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: ds.sizes.cardPadding,
        borderRadius: radiusRoles.card,
        borderWidth: 1,
        backgroundColor: t.surface,
        borderColor: t.border,
      }}
    >
      <Ionicons name={ICON[tone]} size={ds.sizes.iconMd} color={t.ink} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="bodyStrong" style={{ color: t.ink }}>
          {title}
        </Text>
        {body ? (
          <Text variant="caption" style={{ color: t.ink }}>
            {body}
          </Text>
        ) : null}
        {action ? <TextLink onPress={action.onPress}>{action.label}</TextLink> : null}
      </View>
      {onDismiss ? (
        <IconButton
          icon="close"
          size="sm"
          accessibilityLabel={STATE_COPY.dismiss}
          onPress={onDismiss}
        />
      ) : null}
    </View>
  );
}
