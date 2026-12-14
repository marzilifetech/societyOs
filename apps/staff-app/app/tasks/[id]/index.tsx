import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Banner,
  Button,
  Card,
  StatusChip,
  Tappable,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import type { ServiceRequest } from '@societyos/api-client';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { DeclineTaskSheet } from '../../../src/components/task/DeclineTaskSheet';
import { PhotoViewer } from '../../../src/components/task/PhotoViewer';
import { TaskNotes } from '../../../src/components/task/TaskNotes';
import { TaskSummaryCard } from '../../../src/components/task/TaskSummaryCard';
import { AppHeader } from '../../../src/components/ui/AppHeader';
import { useProgressPhoto } from '../../../src/hooks/useProgressPhoto';
import { useTask } from '../../../src/hooks/useTask';
import { taskStatusTone, taskTone } from '../../../src/lib/task-status';

const TIMELINE = [
  { status: 'PENDING', label: 'Pending' },
  { status: 'ASSIGNED', label: 'Assigned' },
  { status: 'IN_PROGRESS', label: 'In progress' },
  { status: 'COMPLETED', label: 'Completed' },
] as const;

const PHASE_LABEL = { BEFORE: 'before', DURING: 'during', AFTER: 'after' } as const;
/** Photos read as the job went: before, during, after (each by time within). */
const PHASE_ORDER: Record<string, number> = { BEFORE: 0, DURING: 1, AFTER: 2 };

const DATE_TIME: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useTask(id);

  return (
    <QueryScreen query={query} title="Task">
      {(task) => <TaskDetail id={id} task={task} />}
    </QueryScreen>
  );
}

function TaskDetail({ id, task }: { id: string; task: ServiceRequest }) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);

  const photos = [...(task.photos ?? [])].sort(
    (a, b) => (PHASE_ORDER[a.phase ?? ''] ?? 3) - (PHASE_ORDER[b.phase ?? ''] ?? 3),
  );
  const progressPhoto = useProgressPhoto(id);
  const isPending = task.status === 'PENDING' || task.status === 'ASSIGNED';
  const isInProgress = task.status === 'IN_PROGRESS';
  // A job the office closed has reached the end of the timeline too.
  const timelineStep = TIMELINE.findIndex(
    (s) => s.status === (task.status === 'CLOSED' ? 'COMPLETED' : task.status),
  );
  const statusLabel = taskTone(task.status).label ?? 'Pending';

  let action = null;
  if (task.disputeReason) {
    action = (
      <Button
        tone="destructive"
        size="lg"
        fullWidth
        icon="chatbubble-ellipses"
        onPress={() => router.push(`/tasks/${id}/dispute` as never)}
      >
        Respond to dispute
      </Button>
    );
  } else if (isInProgress) {
    action = (
      <Button
        size="lg"
        fullWidth
        icon="checkmark-done"
        onPress={() => router.push(`/tasks/${id}/complete` as never)}
      >
        Complete work
      </Button>
    );
  } else if (isPending) {
    action = (
      <View style={styles.gapButtons}>
        <Button
          size="lg"
          fullWidth
          icon="play"
          onPress={() => router.push(`/tasks/${id}/start` as never)}
          accessibilityLabel="Accept and start"
        >
          Accept & start
        </Button>
        {/* The server lets a task go back only while it is assigned. */}
        {task.status === 'ASSIGNED' ? (
          <Button
            tone="outline"
            fullWidth
            icon="hand-left-outline"
            onPress={() => setDeclining(true)}
          >
            Can&apos;t do this
          </Button>
        ) : null}
      </View>
    );
  }

  return (
    <SafeAreaView
      testID="staff-task-detail"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title={task.category}
        right={<StatusChip tone={taskStatusTone(task.status)}>{statusLabel}</StatusChip>}
      />

      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
      >
        {/* A resident's dispute comes first: it is what needs answering. */}
        {task.disputeReason ? (
          <Banner tone="danger" title="Resident dispute" body={task.disputeReason} />
        ) : null}

        <TaskSummaryCard task={task} />

        {task.scheduledTime ? (
          <Card variant="tinted" tint="info">
            <View style={styles.gapTight}>
              <Text variant="overline" tone="muted">
                Scheduled arrival
              </Text>
              <Text variant="title3">
                {new Date(task.scheduledTime).toLocaleString('en-IN', DATE_TIME)}
              </Text>
            </View>
          </Card>
        ) : null}

        <Card padding="lg">
          <Text variant="overline" tone="muted" style={styles.cardTitle}>
            Progress
          </Text>
          <View style={styles.timeline}>
            {TIMELINE.map((step, idx) => {
              const done = idx < timelineStep;
              const now = idx === timelineStep;
              const reached = done || now;
              let state = 'to do';
              if (done) state = 'done';
              else if (now) state = 'now';
              return (
                <View
                  key={step.status}
                  style={styles.step}
                  accessible
                  accessibilityLabel={`${step.label}: ${state}`}
                >
                  {idx < TIMELINE.length - 1 ? (
                    <View
                      style={[
                        styles.rail,
                        { backgroundColor: done ? ds.colors.success : ds.colors.border },
                      ]}
                    />
                  ) : null}
                  <View
                    style={[
                      styles.dot,
                      styles.centred,
                      reached ? null : styles.dotTodo,
                      reached
                        ? { backgroundColor: ds.colors.success }
                        : { backgroundColor: ds.colors.muted, borderColor: ds.colors.border },
                    ]}
                  >
                    {done ? (
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={ds.colors['success-foreground']}
                      />
                    ) : (
                      <Text
                        variant="label"
                        style={{
                          color: reached
                            ? ds.colors['success-foreground']
                            : ds.colors['muted-foreground'],
                        }}
                      >
                        {idx + 1}
                      </Text>
                    )}
                  </View>
                  <Text
                    variant="caption"
                    tone={reached ? 'default' : 'muted'}
                    weight={now ? 700 : undefined}
                    style={styles.centredText}
                  >
                    {step.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        {photos.length > 0 || isInProgress ? (
          <Card padding="lg">
            <Text variant="overline" tone="muted" style={styles.cardTitle}>
              Photos
            </Text>
            {photos.length === 0 ? (
              <Text variant="body" tone="muted" style={styles.cardTitle}>
                Show the office how the work is going.
              </Text>
            ) : null}
            <FlatList
              data={photos}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(p) => p.id}
              contentContainerStyle={styles.photoRow}
              renderItem={({ item, index }) => {
                const phase = item.phase ? PHASE_LABEL[item.phase] : null;
                return (
                  <Tappable
                    onPress={() => setViewerUri(item.url)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open photo ${index + 1}${phase ? `, ${phase}` : ''}`}
                  >
                    <Image source={{ uri: item.url }} style={styles.thumb} resizeMode="cover" />
                    {phase ? (
                      <View style={styles.phase}>
                        <Badge onMedia>{phase}</Badge>
                      </View>
                    ) : null}
                  </Tappable>
                );
              }}
            />
            {isInProgress ? (
              <View style={styles.photoAction}>
                <Button
                  tone="outline"
                  icon="camera-outline"
                  loading={progressPhoto.busy}
                  disabled={progressPhoto.busy}
                  onPress={() => void progressPhoto.add()}
                >
                  Add progress photo
                </Button>
              </View>
            ) : null}
          </Card>
        ) : null}

        <TaskNotes task={task} />
      </ScrollView>

      {action ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: ds.colors.card,
              borderTopColor: ds.colors.border,
              paddingHorizontal: ds.sizes.screenPadding,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          {action}
        </View>
      ) : null}

      {viewerUri ? (
        <PhotoViewer visible uri={viewerUri} onClose={() => setViewerUri(null)} />
      ) : null}
      {task.status === 'ASSIGNED' ? (
        <DeclineTaskSheet taskId={id} visible={declining} onClose={() => setDeclining(false)} />
      ) : null}
    </SafeAreaView>
  );
}

const DOT = 32;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gapTight: { gap: 4 },
  gapButtons: { gap: 8 },
  photoAction: { marginTop: 12 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  cardTitle: { marginBottom: 12 },
  timeline: { flexDirection: 'row', justifyContent: 'space-between' },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  rail: { position: 'absolute', top: DOT / 2 - 1, left: '50%', width: '100%', height: 2 },
  dot: { width: DOT, height: DOT, borderRadius: radiusRoles.pill },
  dotTodo: { borderWidth: 1 },
  photoRow: { gap: 8 },
  thumb: { width: 140, aspectRatio: 16 / 9, borderRadius: radiusRoles.control },
  phase: { position: 'absolute', left: 6, top: 6 },
  footer: { borderTopWidth: 1, paddingTop: 12 },
});
