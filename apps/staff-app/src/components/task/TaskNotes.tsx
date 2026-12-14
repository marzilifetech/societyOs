import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Banner, Button, Card, Text, TextField, useDesignSystem, useToast } from '@marzi/ui-native';

import type { ServiceRequest } from '@societyos/api-client';

import { useRefreshTask } from '../../hooks/useTask';
import { istDateTimeLabel } from '../../lib/ist-time';
import { performOrQueue } from '../../lib/offline-queue';

/** The server keeps 1000 characters of a note. */
const MAX_NOTE = 1000;

/** Notes can be added while the task is this staff member's to do. */
const OPEN_STATUSES = new Set(['ASSIGNED', 'IN_PROGRESS']);

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

type Note = NonNullable<ServiceRequest['notes']>[number];

/** "Ramesh Kumar · Mon 14 Dec · 9:05 pm", or the time alone when the author is unknown. */
function byline(note: Note): string {
  const when = istDateTimeLabel(note.createdAt);
  const who = note.staff?.user?.name?.trim();
  return who ? `${who} · ${when}` : when;
}

/**
 * The task's notes, oldest first, and — while the task is open — a box to
 * add one: "Waiting for the washer", "Resident not home". The office reads
 * them in Admin → Service requests.
 */
export function TaskNotes({ task }: { task: ServiceRequest }) {
  const ds = useDesignSystem();
  const toast = useToast();
  const refreshTask = useRefreshTask(task.id);
  const [draft, setDraft] = useState('');

  const notes = task.notes ?? [];
  const canAdd = OPEN_STATUSES.has(task.status);
  const text = draft.trim();

  // Through the offline queue: with no signal (or a server error) the note is
  // kept and sent later; a refusal comes back here, to show.
  const add = useMutation({
    mutationFn: () =>
      performOrQueue({
        method: 'POST',
        path: `/service-requests/${encodeURIComponent(task.id)}/notes`,
        body: { body: text },
        label: `Your note “${text.length > 40 ? `${text.slice(0, 40)}…` : text}”`,
      }),
    onSuccess: (sent) => {
      setDraft('');
      if (sent) {
        refreshTask();
        toast.show({ message: 'Note added', tone: 'success' });
      } else {
        toast.show({
          message: 'No signal. Your note will be sent when you’re back online.',
          tone: 'info',
        });
      }
    },
  });

  if (!notes.length && !canAdd) return null;

  return (
    <Card padding="lg">
      <View style={styles.gap}>
        <Text variant="overline" tone="muted">
          Notes
        </Text>
        {notes.map((n) => (
          <View key={n.id} style={[styles.note, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Text variant="body">{n.body}</Text>
            <Text variant="caption" tone="muted">
              {byline(n)}
            </Text>
          </View>
        ))}
        {canAdd ? (
          <>
            <TextField
              label="Add a note"
              value={draft}
              onChangeText={setDraft}
              placeholder="e.g. Waiting for a part"
              multiline
              lines={2}
              maxLength={MAX_NOTE}
            />
            {add.isError ? (
              <Banner
                tone="danger"
                title="Note not added"
                body={errorText(add.error, 'Please try again.')}
              />
            ) : null}
            <Button
              tone="outline"
              icon="create-outline"
              disabled={!text || add.isPending}
              loading={add.isPending}
              onPress={() => add.mutate()}
            >
              Add note
            </Button>
          </>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  note: { borderRadius: radiusRoles.control, padding: 12, gap: 4 },
});
