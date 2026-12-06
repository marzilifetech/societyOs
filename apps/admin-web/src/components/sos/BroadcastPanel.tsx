'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useState } from 'react';

import { formatWhen } from '@marzi/ui-core';
import {
  Button,
  Card,
  ConfirmDialog,
  Heading,
  SegmentedControl,
  StatusChip,
  Text,
  TextField,
  showToast,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import {
  broadcastPreview,
  broadcastSeverityView,
  recentBroadcastView,
  type BroadcastSeverity,
} from '@/lib/sos';

type SentBroadcast = {
  id: string;
  title: string;
  body: string;
  isPinned?: boolean | null;
  publishedAt: string;
};

/** Short labels: three long words overflow the control at phone width. */
const SEVERITY_OPTIONS: { value: BroadcastSeverity; label: string }[] = [
  { value: 'INFO', label: 'Info' },
  { value: 'WARNING', label: 'Warning' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

const EMPTY = { title: '', message: '', severity: 'INFO' as BroadcastSeverity };
/**
 * One message to every resident and staff member at once. Nothing is sent
 * until the admin has seen, in a dialog, what it says and how it will arrive.
 */
export function BroadcastPanel() {
  const qc = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [confirming, setConfirming] = useState(false);
  const view = broadcastSeverityView(form.severity);
  const ready = form.title.trim() !== '' && form.message.trim() !== '';

  const recent = useQuery({
    queryKey: ['emergency-broadcasts'],
    queryFn: () => api.get<SentBroadcast[]>('/notices/broadcasts'),
  });

  const send = useMutation({
    mutationFn: () =>
      api.post('/notices/broadcast', {
        severity: form.severity,
        title: form.title.trim(),
        message: form.message.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['emergency-broadcasts'] });
      setForm(EMPTY);
      showToast({ tone: 'success', message: 'Broadcast sent to every resident and staff member.' });
    },
    onError: (err: unknown) =>
      showToast({
        tone: 'danger',
        message: (err as Error)?.message || 'The broadcast was not sent. Please try again.',
      }),
  });

  return (
    <Card padding="lg">
      <section aria-labelledby="broadcast-heading" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Heading level={2} id="broadcast-heading">
            Emergency broadcast
          </Heading>
          <Text tone="muted">Send one message to every resident and staff member at once.</Text>
        </div>

        <div className="flex max-w-md flex-col gap-2">
          <SegmentedControl
            accessibilityLabel="How serious is it?"
            options={SEVERITY_OPTIONS}
            value={form.severity}
            onChange={(severity) => setForm((f) => ({ ...f, severity }))}
          />
          <Text variant="caption" tone="muted">
            {view.reach}
          </Text>
        </div>

        <div className="flex max-w-2xl flex-col gap-4">
          <TextField
            label="Title"
            placeholder="For example: Water supply off until 6 pm"
            value={form.title}
            maxLength={120}
            onChangeText={(title) => setForm((f) => ({ ...f, title }))}
          />
          <TextField
            label="Message"
            placeholder="Say what is happening and what people should do."
            value={form.message}
            maxLength={2000}
            multiline
            rows={4}
            onChangeText={(message) => setForm((f) => ({ ...f, message }))}
          />
          <div>
            <Button
              tone={form.severity === 'EMERGENCY' ? 'destructive' : 'primary'}
              icon={<Send />}
              disabled={!ready}
              loading={send.isPending}
              onPress={() => setConfirming(true)}
            >
              Review and send
            </Button>
          </div>
        </div>

        {(recent.data?.length ?? 0) > 0 ? (
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <Heading level={3} className="text-overline text-muted-foreground">
              Recently sent
            </Heading>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {recent.data!.map((b) => {
                const sent = recentBroadcastView(b);
                return (
                  <li
                    key={b.id}
                    className="flex flex-col gap-1 rounded-control border border-card-border px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Text as="span" variant="bodyStrong">
                        {b.title}
                      </Text>
                      <div className="flex items-center gap-2">
                        <StatusChip tone={sent.tone}>{sent.label}</StatusChip>
                        <Text as="span" variant="caption" tone="muted">
                          {formatWhen(new Date(b.publishedAt))}
                        </Text>
                      </div>
                    </div>
                    <Text as="p" variant="caption" tone="muted" className="whitespace-pre-wrap">
                      {b.body}
                    </Text>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        visible={confirming}
        title={`Send this ${view.label.toLowerCase()} to everyone?`}
        body={`${view.reach} They will read: “${broadcastPreview(form.title, form.message)}”`}
        confirmLabel="Send now"
        cancelLabel="Not yet"
        destructive={form.severity === 'EMERGENCY'}
        onConfirm={() => {
          setConfirming(false);
          send.mutate();
        }}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  );
}
