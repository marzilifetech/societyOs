import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, EmptyState, ListRow, Skeleton, useDesignSystem } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { RowIcon } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { istDayLabel } from '../../src/lib/ist-time';
import { unwrapList } from '../../src/lib/unwrapped-get';

/** A row of GET /staff/community/groups. */
type Group = {
  id: string;
  name: string;
  memberCount?: number;
  /** Older servers send the ids only. */
  memberIds?: string[];
  lastMessage?: { body: string; createdAt: string; senderName?: string | null } | null;
};

const GROUPS = '/staff/community/groups';

/** "Ravi Kumar: Gate 2 light is out", or "5 members" for a quiet group. */
function preview(g: Group): string | undefined {
  const last = g.lastMessage;
  if (last?.body) return last.senderName ? `${last.senderName}: ${last.body}` : last.body;
  const count = g.memberCount ?? g.memberIds?.length;
  if (count === undefined) return undefined;
  return count === 1 ? '1 member' : `${count} members`;
}

/**
 * Staff → Messages (BRD 4.6): the groups the office put this person in.
 * A failed load says so; the old screen turned every error into "No groups
 * yet", and every group read "undefined members".
 */
export default function MessagesScreen() {
  const ds = useDesignSystem();
  const {
    data: groups = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['msg-groups'],
    queryFn: () => unwrapList<Group>(GROUPS),
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="messages-loading" style={styles.gap}>
        <Skeleton height={72} radius={radiusRoles.card} />
        <Skeleton height={72} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load your groups." onRetry={() => void refetch()} />;
  } else if (groups.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="chatbubbles-outline"
          title="No groups yet"
          body="When the office adds you to a group, it shows here."
        />
      </Card>
    );
  } else {
    body = (
      <Card padding="none">
        {groups.map((g) => (
          <ListRow
            key={g.id}
            testID={`group-${g.id}`}
            leading={<RowIcon icon="people-outline" />}
            title={g.name}
            subtitle={preview(g)}
            meta={g.lastMessage ? istDayLabel(g.lastMessage.createdAt) || undefined : undefined}
            trailing="chevron"
            onPress={() =>
              router.push({
                pathname: '/community/messages/[groupId]',
                params: { groupId: g.id, name: g.name },
              })
            }
          />
        ))}
      </Card>
    );
  }

  return (
    <SafeAreaView
      testID="staff-messages"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Messages" subtitle="Your groups at work" />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => void refetch()} />
        }
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
});
