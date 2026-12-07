'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  Checkbox,
  DataTable,
  DateField,
  Dialog,
  EmptyState,
  Heading,
  IconButton,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDateTime, toDateTimeLocalValue } from '@/lib/datetime';
import { plural } from '@/lib/display';
import {
  EMPTY_POLL,
  pollErrors,
  pollIsClosed,
  pollPayload,
  sortPolls,
  type PollForm,
} from '@/lib/polls';

interface Poll {
  id: string;
  question: string;
  deadline: string;
  totalVotes?: number;
  voteCount?: number;
  status?: 'ACTIVE' | 'CLOSED';
  isClosed?: boolean;
}

interface PollOption {
  text: string;
  count: number;
  percentage: number;
}

// GET /notices/admin/polls/:id/results — the tallies only. The question, id
// and state come from the poll in the list.
interface PollResults {
  options: PollOption[];
}

const votesOf = (p: Poll) => p.totalVotes ?? p.voteCount ?? 0;
const MAX_OPTIONS = 10;

function NewPollDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<PollForm>(EMPTY_POLL);
  /** A stable key per choice row, so removing one does not reshuffle the others. */
  const [rowKeys, setRowKeys] = useState(() => EMPTY_POLL.options.map((_, i) => i));
  const [tried, setTried] = useState(false);
  const errors = pollErrors(form);
  const shown = tried ? errors : {};
  const setOption = (i: number, value: string) =>
    setForm((f) => ({ ...f, options: f.options.map((o, j) => (j === i ? value : o)) }));

  const create = useMutation({
    mutationFn: () => api.post('/notices/admin/polls', pollPayload(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-polls'] });
      toast.success('Poll published');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not published. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="New poll"
      description="Residents vote in the app until it closes."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={create.isPending}
            onPress={() => {
              setTried(true);
              if (!Object.keys(errors).length) create.mutate();
            }}
          >
            Publish poll
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Question"
          multiline
          rows={2}
          maxLength={300}
          value={form.question}
          onChangeText={(v) => setForm((f) => ({ ...f, question: v }))}
          placeholder="Should we repaint the lobby this winter?"
          error={shown.question}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2">
            <Text variant="label">Choices</Text>
          </legend>
          {form.options.map((option, i) => (
            <div key={rowKeys[i]} className="flex items-end gap-2">
              <TextField
                className="flex-1"
                label={`Choice ${i + 1}`}
                value={option}
                maxLength={100}
                onChangeText={(v) => setOption(i, v)}
              />
              {form.options.length > 2 ? (
                <IconButton
                  icon={<X />}
                  accessibilityLabel={`Remove choice ${i + 1}`}
                  onPress={() => {
                    setForm((f) => ({ ...f, options: f.options.filter((_, j) => j !== i) }));
                    setRowKeys((k) => k.filter((_, j) => j !== i));
                  }}
                />
              ) : null}
            </div>
          ))}
          {shown.options ? (
            <div role="alert">
              <Text variant="caption" tone="destructive">
                {shown.options}
              </Text>
            </div>
          ) : null}
          {form.options.length < MAX_OPTIONS ? (
            <div>
              <Button
                tone="ghost"
                icon={<Plus />}
                onPress={() => {
                  setForm((f) => ({ ...f, options: [...f.options, ''] }));
                  setRowKeys((k) => [...k, Math.max(-1, ...k) + 1]);
                }}
              >
                Add a choice
              </Button>
            </div>
          ) : null}
        </fieldset>
        <DateField
          mode="datetime"
          label="Voting closes"
          hint="Society time."
          value={form.deadline}
          min={toDateTimeLocalValue(new Date())}
          onChangeText={(v) => setForm((f) => ({ ...f, deadline: v }))}
          error={shown.deadline}
        />
        <Checkbox
          label="Anonymous"
          description="Nobody, admins included, sees who voted for what."
          value={form.isAnonymous}
          onValueChange={(v) => setForm((f) => ({ ...f, isAnonymous: v }))}
        />
      </div>
    </Dialog>
  );
}

const RESULT_COLUMNS: DataColumn<PollOption>[] = [
  {
    key: 'option',
    header: 'Choice',
    cell: (o) => (
      <div className="flex min-w-48 flex-col gap-1.5">
        <Text>{o.text}</Text>
        <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-pill bg-muted">
          <div className="h-full rounded-pill bg-primary" style={{ width: `${o.percentage}%` }} />
        </div>
      </div>
    ),
  },
  { key: 'votes', header: 'Votes', numeric: true, cell: (o) => o.count },
  { key: 'share', header: 'Share', numeric: true, cell: (o) => `${o.percentage}%` },
];

function Results({ poll, onClose }: { poll: Poll; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['poll-results', poll.id],
    queryFn: () => api.get<PollResults>(`/notices/admin/polls/${poll.id}/results`),
  });
  const closed = pollIsClosed(poll);

  return (
    <Card padding="lg" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Heading level={2}>{poll.question}</Heading>
          <Text tone="muted">
            {plural(votesOf(poll), 'vote')} · {closed ? 'Closed' : 'Closes'}{' '}
            {formatDateTime(poll.deadline)}
          </Text>
        </div>
        {!closed ? (
          <Button tone="destructive" onPress={onClose}>
            Close voting
          </Button>
        ) : null}
      </div>
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => !query.data?.options.length })}
        loading={<Skeleton height={160} />}
        onRetry={() => void query.refetch()}
        empty={{ title: 'No choices on this poll', body: 'It was published without any.' }}
      >
        <DataTable
          caption={`Results: ${poll.question}`}
          density="compact"
          columns={RESULT_COLUMNS}
          rows={query.data?.options ?? []}
          rowKey={(o) => o.text}
        />
      </AsyncState>
    </Card>
  );
}

export default function PollsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useQuery({
    queryKey: ['admin-polls'],
    queryFn: () => api.get<Poll[]>('/notices/admin/polls'),
  });
  const polls = sortPolls(query.data ?? []);
  const selected = polls.find((p) => p.id === selectedId) ?? null;

  const close = useMutation({
    mutationFn: (id: string) => api.patch(`/notices/admin/polls/${id}/close`, {}),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: ['admin-polls'] });
      void qc.invalidateQueries({ queryKey: ['poll-results', id] });
      toast.success('Voting closed');
    },
    onError: (err: Error) => toast.error(err.message || 'Not closed. Please try again.'),
  });

  async function confirmClose(poll: Poll) {
    const ok = await confirm({
      title: 'Close voting now?',
      body: `“${poll.question}” stops taking votes. This cannot be undone.`,
      confirmLabel: 'Close voting',
      destructive: true,
    });
    if (ok) close.mutate(poll.id);
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Polls"
        description="Ask residents, and see how they voted."
        actions={
          <Button icon={<Plus />} onPress={() => setCreating(true)}>
            New poll
          </Button>
        }
      />

      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={80} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <BarChart3 aria-hidden="true" />,
          title: 'No polls yet',
          body: 'Ask residents a question and they can vote in the app.',
          action: { label: 'New poll', onPress: () => setCreating(true) },
        }}
      >
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <ul className="flex flex-col gap-3" aria-label="Polls">
            {polls.map((p) => {
              const closed = pollIsClosed(p);
              const isSelected = p.id === selectedId;
              return (
                <li key={p.id}>
                  <Card
                    padding="md"
                    variant={isSelected ? 'tinted' : 'elevated'}
                    tint="info"
                    onPress={() => setSelectedId(p.id)}
                    accessibilityLabel={`Show results: ${p.question}${isSelected ? ' (showing)' : ''}`}
                    className="flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Text variant="bodyStrong" numberOfLines={2}>
                        {p.question}
                      </Text>
                      <StatusChip tone={closed ? 'neutral' : 'success'}>
                        {closed ? 'Closed' : 'Open'}
                      </StatusChip>
                    </div>
                    <Text variant="caption" tone="muted">
                      {plural(votesOf(p), 'vote')} · {closed ? 'closed' : 'closes'}{' '}
                      {formatDateTime(p.deadline)}
                    </Text>
                  </Card>
                </li>
              );
            })}
          </ul>
          <div>
            {selected ? (
              <Results poll={selected} onClose={() => void confirmClose(selected)} />
            ) : (
              <Card padding="lg">
                <EmptyState
                  icon={<BarChart3 aria-hidden="true" />}
                  title="Choose a poll"
                  body="Its results appear here."
                />
              </Card>
            )}
          </div>
        </div>
      </AsyncState>

      {creating ? <NewPollDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
