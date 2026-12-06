import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { timeAgo } from '@marzi/ui-core';
import { Badge, Card, Text, useDesignSystem } from '@marzi/ui-native';

import { noticeAuthor } from '@societyos/mobile-core';

import { noticeIcon, type Notice } from '../../lib/notice-board';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** One notice on the board: who posted it, when, and the start of what it says. */
export function NoticeCard({ notice, onPress }: { notice: Notice; onPress: () => void }) {
  const ds = useDesignSystem();
  const when = timeAgo(notice.publishedAt ?? notice.createdAt);
  const byline = when ? `${noticeAuthor(notice)} · ${when}` : noticeAuthor(notice);
  const pinned = notice.isPinned === true;

  return (
    <Card
      padding="lg"
      onPress={onPress}
      accessibilityLabel={`${pinned ? 'Pinned: ' : ''}${notice.title}, ${byline}`}
    >
      <View style={styles.row}>
        <View
          style={[
            styles.icon,
            {
              width: ds.sizes.touchTarget,
              height: ds.sizes.touchTarget,
              backgroundColor: pinned ? ds.tones.warning.surface : ds.colors.band,
            },
          ]}
        >
          <Ionicons
            name={(pinned ? 'pin-outline' : noticeIcon(notice.category)) as IoniconName}
            size={ds.sizes.iconMd}
            color={pinned ? ds.tones.warning.ink : ds.colors['primary-ink']}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </View>
        <View style={styles.text}>
          {pinned ? <Badge tone="warning">Pinned</Badge> : null}
          <Text variant="headline">{notice.title}</Text>
          {notice.body ? (
            <Text variant="body" tone="muted" numberOfLines={2}>
              {notice.body}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {byline}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  icon: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 6 },
});
