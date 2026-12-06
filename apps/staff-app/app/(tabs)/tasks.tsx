import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ChipGroup,
  Skeleton,
  StatusChip,
  Tappable,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { flatLabel, type ServiceRequest } from '@societyos/api-client';

import { ElapsedChip } from '../../src/components/task/ElapsedChip';
import { PriorityBadge } from '../../src/components/task/PriorityBadge';
import { TaskEmptyState } from '../../src/components/task/TaskEmptyState';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';
import { taskStatusKey, taskStatusTone } from '../../src/lib/task-status';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

const FILTER_IDS = ['all', 'pending', 'inProgress', 'completed'] as const;
type FilterId = (typeof FILTER_IDS)[number];
const FILTER_KEY = 'staff:tasks:filter';

/** Migrate from older builds that stored English chip labels. */
const LEGACY_TO_ID: Record<string, FilterId> = {
  All: 'all',
  Pending: 'pending',
  'In Progress': 'inProgress',
  Completed: 'completed',
};

const FILTER_MAP: Record<FilterId, string[]> = {
  all: [],
  pending: ['PENDING', 'ASSIGNED'],
  inProgress: ['IN_PROGRESS'],
  completed: ['COMPLETED', 'CLOSED'],
};

type TaskListItem = ServiceRequest & { scheduledTime?: string | null };

/** en-IN, hi-IN…; before i18n has a language, en-IN (`undefined-IN` throws). */
function localeTag(lang: string | undefined) {
  return !lang || lang === 'en' ? 'en-IN' : `${lang}-IN`;
}

export default function TasksScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const [filter, setFilter] = useState<FilterId>('all');

  useEffect(() => {
    void AsyncStorage.getItem(FILTER_KEY).then((v: string | null) => {
      if (!v) return;
      if ((FILTER_IDS as readonly string[]).includes(v)) setFilter(v as FilterId);
      else if (LEGACY_TO_ID[v]) setFilter(LEGACY_TO_ID[v]);
    });
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(FILTER_KEY, filter).catch((err: unknown) => {
      // Only the remembered filter is lost; the list itself is unaffected.
      console.warn('[tasks] could not remember the filter', err);
    });
  }, [filter]);

  const {
    data: tasks = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['my-tasks'],
    queryFn: () => getUnwrappedArray<TaskListItem>('/service-requests/assigned'),
  });

  const filtered = tasks.filter((task) => {
    const allowed = FILTER_MAP[filter];
    return allowed.length === 0 || allowed.includes(task.status);
  });

  const onRefresh = useCallback(() => void refetch(), [refetch]);
  const renderTask = useCallback(({ item }: { item: TaskListItem }) => <TaskRow item={item} />, []);

  let body;
  if (isLoading) {
    body = (
      <View
        style={[styles.gap, { padding: ds.sizes.screenPadding }]}
        accessibilityLabel="Loading tasks"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={140} radius={radiusRoles.card} />
        ))}
      </View>
    );
  } else if (filtered.length === 0) {
    body = <TaskEmptyState />;
  } else {
    body = (
      <FlatList
        data={filtered}
        keyExtractor={(task) => task.id}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={[
          styles.gap,
          { paddingHorizontal: ds.sizes.screenPadding, paddingBottom: ds.sizes.sectionGap * 2 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        renderItem={renderTask}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-tasks"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title={t('tasks.title')} showBack={false} />
      <View style={{ padding: ds.sizes.screenPadding }}>
        <ChipGroup
          accessibilityLabel={t('tasks.title')}
          options={FILTER_IDS.map((fid) => ({ value: fid, label: t(`tasks.filters.${fid}`) }))}
          value={[filter]}
          onChange={(next) => setFilter(next[0] ?? filter)}
        />
      </View>
      {body}
    </SafeAreaView>
  );
}

/**
 * One task. "Start work" and "Mark complete" open the screens that take the
 * before/after photos: they used to change the status straight from the
 * list, which skipped the proof-of-work photos entirely. The details and the
 * action are separate targets, so a screen reader reaches both.
 */
const TaskRow = memo(function TaskRow({ item }: { item: TaskListItem }) {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const loc = localeTag(i18nInstance.language);
  // CLOSED and CANCELLED keep their own label; they read "Pending" before.
  const statusLabel = t(`tasks.status.${taskStatusKey(item.status)}`);
  const flat = flatLabel(item.resident?.flat);
  const created = new Date(item.createdAt).toLocaleDateString(loc, {
    day: 'numeric',
    month: 'short',
  });

  return (
    <Card>
      <Tappable
        onPress={() => router.push(`/tasks/${item.id}` as never)}
        accessibilityRole="button"
        accessibilityLabel={[item.category, statusLabel, item.description]
          .filter(Boolean)
          .join(', ')}
        style={[styles.gapTight, { minHeight: ds.sizes.touchTarget }]}
      >
        <View style={styles.between}>
          <View style={styles.flex1}>
            <Text variant="bodyStrong">{item.category}</Text>
            {flat ? (
              <Text variant="caption" tone="muted">
                {item.resident?.user?.name ? `${item.resident.user.name} · ` : ''}
                {t('home.flat', { number: flat })}
              </Text>
            ) : null}
          </View>
          <StatusChip tone={taskStatusTone(item.status)}>{statusLabel}</StatusChip>
        </View>

        {item.description ? (
          <Text variant="body" tone="muted" numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}

        <View style={styles.meta}>
          <Text variant="caption" tone="muted">
            {created}
          </Text>
          <PriorityBadge createdAt={item.createdAt} status={item.status} />
          {item.status === 'IN_PROGRESS' ? <ElapsedChip taskId={item.id} /> : null}
        </View>

        {item.scheduledTime ? (
          <Text variant="caption" tone="primary">
            Scheduled:{' '}
            {new Date(item.scheduledTime).toLocaleString(loc, {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        ) : null}
      </Tappable>

      {item.status === 'ASSIGNED' ? (
        <View style={styles.action}>
          <Button
            fullWidth
            icon="play"
            onPress={() => router.push(`/tasks/${item.id}/start` as never)}
          >
            {t('tasks.startWork')}
          </Button>
        </View>
      ) : null}
      {item.status === 'IN_PROGRESS' ? (
        <View style={styles.action}>
          <Button
            fullWidth
            tone="secondary"
            icon="checkmark-done"
            onPress={() => router.push(`/tasks/${item.id}/complete` as never)}
          >
            {t('tasks.markComplete')}
          </Button>
        </View>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 8 },
  between: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  action: { marginTop: 12 },
});
