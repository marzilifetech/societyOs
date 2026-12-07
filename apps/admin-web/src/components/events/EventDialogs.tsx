'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button, DateField, Dialog, Select, TextField } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDateTime, toDateTimeLocalValue } from '@/lib/datetime';
import { humanizeEnum, plural } from '@/lib/display';
import {
  EMPTY_EVENT,
  EVENT_CATEGORIES,
  eventErrors,
  eventFormFrom,
  eventPayload,
  type EventForm,
} from '@/lib/events';

/** An event as both admin pages hold it. */
export interface EventRecord {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  date: string;
  venue: string;
  capacity: number | null;
  /** Confirmed places. */
  registered: number;
}

const invalidate = (qc: ReturnType<typeof useQueryClient>, id?: string) => {
  void qc.invalidateQueries({ queryKey: ['admin-events'] });
  if (id) void qc.invalidateQueries({ queryKey: ['event', id] });
};

/** Publish a new event (no `event`), or edit one. */
export function EventDialog({ event, onClose }: { event?: EventRecord; onClose: () => void }) {
  const qc = useQueryClient();
  const [saved] = useState(() => (event ? eventFormFrom(event) : null));
  const [form, setForm] = useState<EventForm>(saved ?? EMPTY_EVENT);
  const [tried, setTried] = useState(false);
  const errors = eventErrors(form, {
    savedStartAt: saved?.startAt,
    registered: event?.registered ?? 0,
  });
  const shown = tried ? errors : {};
  const set = (key: keyof EventForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = useMutation({
    mutationFn: () =>
      event
        ? api.patch(`/events/admin/${event.id}`, eventPayload(form))
        : api.post('/events', eventPayload(form)),
    onSuccess: () => {
      invalidate(qc, event?.id);
      toast.success(event ? 'Changes saved' : 'Event published. Residents have been told.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={event ? `Edit ${event.title}` : 'New event'}
      description={
        event
          ? 'Residents see the change in the app.'
          : 'Every resident is told as soon as you publish it, and can register in the app.'
      }
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (!Object.keys(errors).length) save.mutate();
            }}
          >
            {event ? 'Save changes' : 'Publish event'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Name"
          value={form.title}
          maxLength={150}
          onChangeText={set('title')}
          placeholder="Diwali dinner"
          error={shown.title}
        />
        <Select<string>
          label="Kind of event"
          value={form.category}
          onChange={set('category')}
          options={EVENT_CATEGORIES.map((c) => ({ value: c, label: humanizeEnum(c) }))}
        />
        <DateField
          mode="datetime"
          label="Starts"
          hint="Society time."
          value={form.startAt}
          min={event ? undefined : toDateTimeLocalValue(new Date())}
          onChangeText={set('startAt')}
          error={shown.startAt}
        />
        <TextField
          label="Where"
          value={form.venue}
          maxLength={150}
          onChangeText={set('venue')}
          placeholder="Clubhouse"
          error={shown.venue}
        />
        <TextField
          label="Places (optional)"
          keyboardType="number-pad"
          value={form.capacity}
          onChangeText={set('capacity')}
          hint="Leave blank for no limit. Once full, residents join a waitlist."
          error={shown.capacity}
        />
        <TextField
          className="sm:col-span-2"
          label="About the event (optional)"
          multiline
          rows={3}
          maxLength={1000}
          value={form.description}
          onChangeText={set('description')}
          hint={event ? undefined : 'This is the message residents are sent.'}
        />
      </div>
    </Dialog>
  );
}

interface NotifyResult {
  recipients: number;
  pushed: number;
}

/** Message everyone holding a confirmed place. */
export function NotifyDialog({
  event,
  onClose,
}: {
  event: Pick<EventRecord, 'id' | 'title' | 'date'>;
  onClose: () => void;
}) {
  const [message, setMessage] = useState(
    `Reminder: ${event.title} is on ${formatDateTime(event.date)}.`,
  );
  const [tried, setTried] = useState(false);
  const error = tried && !message.trim() ? 'Write the message to send.' : undefined;

  const send = useMutation({
    mutationFn: () =>
      api.post<NotifyResult>(`/admin/events/${event.id}/notify`, { message: message.trim() }),
    onSuccess: (res) => {
      const people = plural(res?.recipients ?? 0, 'person', 'people');
      toast.success(
        res?.recipients
          ? `Sent to ${people}. ${res.pushed} got it on their phone; everyone sees it in the app.`
          : 'Nobody holds a confirmed place yet, so nobody was sent it.',
      );
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not sent. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Message the people coming"
      description={`Everyone with a confirmed place at ${event.title}. The waitlist is not sent it.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={send.isPending}
            onPress={() => {
              setTried(true);
              if (message.trim()) send.mutate();
            }}
          >
            Send message
          </Button>
        </>
      }
    >
      <TextField
        label="Message"
        multiline
        rows={4}
        maxLength={500}
        value={message}
        onChangeText={setMessage}
        error={error}
      />
    </Dialog>
  );
}
