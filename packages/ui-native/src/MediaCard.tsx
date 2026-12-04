import { Ionicons } from '@expo/vector-icons';
import { Image, View } from 'react-native';

import { motionPresets, radiusRoles, shadows } from '@marzi/tokens/native';
import type { MediaCardProps } from '@marzi/ui-core';

import { Badge } from './Badge';
import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * The website's media card: a 3:2 photo (with an optional maroon pill), a
 * bold title, a maroon tagline, a line of body text and "Explore →". The
 * whole card is one button; the photo is described for screen readers.
 */
export function MediaCard({
  image,
  imageAlt,
  title,
  tagline,
  body,
  badge,
  actionLabel,
  onPress,
  testID,
}: MediaCardProps) {
  const ds = useDesignSystem();
  const name = [title, tagline].filter(Boolean).join(', ');
  const content = (
    <>
      <View style={{ aspectRatio: 3 / 2, overflow: 'hidden', borderRadius: radiusRoles.media }}>
        <Image
          source={{ uri: String(image) }}
          accessible={imageAlt !== ''}
          accessibilityLabel={imageAlt || undefined}
          accessibilityIgnoresInvertColors
          style={{ width: '100%', height: '100%', backgroundColor: ds.colors.muted }}
          resizeMode="cover"
        />
        {badge ? (
          <View style={{ position: 'absolute', top: 12, left: 12 }}>
            <Badge onMedia>{badge}</Badge>
          </View>
        ) : null}
      </View>
      <View style={{ padding: ds.sizes.cardPadding, gap: 4 }}>
        <Text variant="title3">{title}</Text>
        {tagline ? (
          <Text variant="bodyStrong" style={{ color: ds.colors['primary-ink'] }}>
            {tagline}
          </Text>
        ) : null}
        {body ? (
          <Text variant="body" tone="muted" numberOfLines={3}>
            {body}
          </Text>
        ) : null}
        {actionLabel ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 8 }}>
            <Text variant="label" style={{ color: ds.colors.link }}>
              {actionLabel}
            </Text>
            <Ionicons name="chevron-forward" size={ds.sizes.iconSm} color={ds.colors.link} />
          </View>
        ) : null}
      </View>
    </>
  );
  const frame = {
    borderRadius: radiusRoles.card,
    borderWidth: 1,
    borderColor: ds.colors['card-border'],
    backgroundColor: ds.colors.card,
    padding: 8,
    ...shadows.card,
  };
  if (!onPress) {
    return (
      <View testID={testID} style={frame}>
        {content}
      </View>
    );
  }
  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={frame}
      pressedStyle={[shadows.cardRaised, { transform: [{ scale: motionPresets.pressScale }] }]}
    >
      {content}
    </Tappable>
  );
}
