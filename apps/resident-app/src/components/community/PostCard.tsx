import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { plural } from '@marzi/ui-core';
import { Card, Divider, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { authorName, postedAt, type CommunityPost } from './post';

/**
 * One community post: who wrote it and when, what they wrote, and its likes
 * and comments. In the feed (`onOpen` set) the body opens the post and the
 * text is clipped; on the post itself it is shown in full.
 *
 * The body, the like and the comments are separate controls: inside one
 * pressable card a screen reader could reach only the card.
 */
export function PostCard({
  post,
  liked,
  onLike,
  onOpen,
  testID,
}: {
  post: CommunityPost;
  liked: boolean;
  onLike: () => void;
  onOpen?: () => void;
  testID?: string;
}) {
  const ds = useDesignSystem();
  const name = authorName(post);
  const flat = post.isAnonymous ? null : post.resident?.flatNumber;
  const comments = post._count?.comments ?? 0;
  const likes = post.reactions ?? 0;
  const initial = post.isAnonymous ? '?' : (name[0] ?? '?').toUpperCase();

  const body = (
    <View style={styles.body}>
      <View style={styles.author}>
        <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
          <Text variant="bodyStrong" style={{ color: ds.colors['primary-ink'] }}>
            {initial}
          </Text>
        </View>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{name}</Text>
          <Text variant="caption" tone="muted">
            {[flat, postedAt(post.createdAt)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <Text variant="body" numberOfLines={onOpen ? 4 : undefined}>
        {post.content}
      </Text>
    </View>
  );

  const action = (icon: keyof typeof Ionicons.glyphMap, label: string, active = false) => (
    <View style={styles.action}>
      <Ionicons
        name={icon}
        size={20}
        color={active ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
      />
      <Text variant="label" style={{ color: active ? ds.colors['primary-ink'] : undefined }}>
        {label}
      </Text>
    </View>
  );

  return (
    <Card padding="none" testID={testID}>
      {onOpen ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`Open the post by ${name}. ${post.content.slice(0, 80)}`}
          onPress={onOpen}
          style={{ padding: ds.sizes.cardPadding }}
        >
          {body}
        </Tappable>
      ) : (
        <View style={{ padding: ds.sizes.cardPadding }}>{body}</View>
      )}
      <Divider />
      <View style={[styles.actions, { paddingHorizontal: ds.sizes.cardPadding }]}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`${liked ? 'Liked' : 'Like'}. ${plural(likes, 'like')}`}
          accessibilityState={{ disabled: liked }}
          disabled={liked}
          onPress={onLike}
          style={[styles.actionTap, { minHeight: ds.sizes.touchTarget }]}
        >
          {action(liked ? 'heart' : 'heart-outline', plural(likes, 'like'), liked)}
        </Tappable>
        {onOpen ? (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={plural(comments, 'comment')}
            onPress={onOpen}
            style={[styles.actionTap, { minHeight: ds.sizes.touchTarget }]}
          >
            {action('chatbubble-outline', plural(comments, 'comment'))}
          </Tappable>
        ) : (
          <View style={[styles.actionTap, { minHeight: ds.sizes.touchTarget }]}>
            {action('chatbubble-outline', plural(comments, 'comment'))}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  actions: { flexDirection: 'row', gap: 16 },
  actionTap: { justifyContent: 'center', paddingRight: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
