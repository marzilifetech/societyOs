import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, View } from 'react-native';

import { Card, Skeleton, Text, useDesignSystem } from '@marzi/ui-native';

import { inboxTime, inboxVisual, type InboxItem } from '../../utils/inbox';

/**
 * One notification. Unread rows are raised white cards with a dot and a bold
 * title; read rows sit flat. The tone circle says what kind it is without
 * relying on colour alone: each kind has its own icon too.
 */
export function InboxRow({ item, onPress }: { item: InboxItem; onPress: () => void }) {
  const ds = useDesignSystem();
  const unread = !item.readAt;
  const visual = inboxVisual(item);
  const tone = ds.tones[visual.tone];
  const when = inboxTime(item.createdAt);
  const imageUrl = typeof item.data?.imageUrl === 'string' ? item.data.imageUrl : null;
  const size = ds.sizes.touchTarget;

  return (
    <Card
      padding="md"
      variant={unread ? 'elevated' : 'flat'}
      onPress={onPress}
      accessibilityLabel={[unread ? 'Unread' : null, item.title, item.body, when]
        .filter(Boolean)
        .join('. ')}
    >
      <View style={[styles.row, { gap: ds.sizes.cardPadding * 0.75 }]}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: ds.colors.band,
            }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : (
          <View
            style={[
              styles.circle,
              { width: size, height: size, borderRadius: size / 2, backgroundColor: tone.surface },
            ]}
          >
            <Ionicons
              name={visual.icon as keyof typeof Ionicons.glyphMap}
              size={ds.sizes.iconMd}
              color={tone.ink}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        )}
        <View style={styles.text}>
          <View style={styles.titleLine}>
            {unread ? (
              <View
                style={[styles.dot, { backgroundColor: ds.colors.primary }]}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            ) : null}
            <Text
              variant={unread ? 'headline' : 'bodyStrong'}
              numberOfLines={2}
              style={styles.grow}
            >
              {item.title}
            </Text>
          </View>
          {item.body ? (
            <Text variant="body" tone="muted" numberOfLines={3}>
              {item.body}
            </Text>
          ) : null}
          {when ? (
            <Text variant="caption" tone="muted">
              {when}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

export function InboxRowSkeleton() {
  const ds = useDesignSystem();
  const size = ds.sizes.touchTarget;
  return (
    <View
      style={[
        styles.skeleton,
        {
          padding: ds.sizes.cardPadding,
          gap: ds.sizes.cardPadding * 0.75,
          backgroundColor: ds.colors.card,
          borderColor: ds.colors['card-border'],
        },
      ]}
    >
      <Skeleton width={size} height={size} radius={size / 2} />
      <View style={[styles.text, styles.skeletonText]}>
        <Skeleton width="70%" height={ds.sizes.iconSm} />
        <Skeleton width="95%" height={ds.sizes.iconSm} />
        <Skeleton width="30%" height={ds.sizes.iconSm} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 4 },
  // Top-aligned so the dot sits on the first line of a title that wraps.
  titleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 8 },
  grow: { flex: 1 },
  skeleton: { flexDirection: 'row', borderRadius: 16, borderWidth: 1 },
  skeletonText: { gap: 8 },
});
