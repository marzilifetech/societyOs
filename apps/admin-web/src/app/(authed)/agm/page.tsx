'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Vote } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DateField,
  Dialog,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  TextLink,
  useConfirm,
} from '@marzi/ui-web';

import {
  agendaItems,
  agmStatusView,
  EMPTY_MEETING,
  EMPTY_RESOLUTION,
  meetingErrors,
  meetingFormFrom,
  meetingPayload,
  nextAgmStep,
  resolutionErrors,
  resolutionPayload,
  tallyLabel,
  type MeetingForm,
  type ResolutionForm,
} from '@/lib/agm';
import { api } from '@/lib/api';
import { formatDateTime, toDateTimeLocalValue } from '@/lib/datetime';
import { plural } from '@/lib/display';

/** As GET /agm/meetings returns it (AgmService.decorateMeeting). */
type Resolution = {
  id: string;
  title: string;
  description: string;
  /** Kept in the `votes` JSON under a reserved key; surfaced by the service. */
  votingDeadline: string | null;
  voteSummary?: { FOR: number; AGAINST: number; ABSTAIN: number; total: number };
};

type Meeting = {
  id: string;
  title: string;
  date: string;
  status: string;
  agenda?: unknown;
  minutesUrl?: string | null;
  resolutions: Resolution[];
};

const MEETINGS = ['agm-meetings-admin'];

/** `meeting` set: editing it. Unset: scheduling one. */
function MeetingDialog({ meeting, onClose }: { meeting?: Meeting; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<MeetingForm>(meeting ? meetingFormFrom(meeting) : EMPTY_MEETING);
  const [tried, setTried] = useState(false);
  const errors = meetingErrors(form);
  const set = (key: keyof MeetingForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const shown = (e?: string) => (tried ? e : undefined);

  const save = useMutation({
    mutationFn: () => {
      const body = meetingPayload(form);
      if (meeting) return api.patch(`/agm/meetings/${meeting.id}`, body);
      // A new meeting has no minutes yet.
      const { minutesUrl: _none, ...create } = body;
      return api.post('/agm/meetings', create);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEETINGS });
      toast.success(meeting ? 'Meeting saved.' : 'Meeting scheduled.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={meeting ? `Edit ${meeting.title}` : 'Schedule a meeting'}
      description="Residents see the meeting and its agenda in the app."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (Object.keys(errors).length === 0) save.mutate();
            }}
          >
            {meeting ? 'Save' : 'Schedule'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Title"
          value={form.title}
          onChangeText={set('title')}
          placeholder="Annual general meeting 2026"
          maxLength={200}
          error={shown(errors.title)}
        />
        <DateField
          mode="datetime"
          label="Day and time"
          hint="Society time."
          value={form.date}
          min={meeting ? undefined : toDateTimeLocalValue(new Date())}
          onChangeText={set('date')}
          error={shown(errors.date)}
        />
        <TextField
          label="Agenda (optional)"
          multiline
          rows={4}
          value={form.agenda}
          onChangeText={set('agenda')}
          placeholder={'Adoption of accounts\nElection of office bearers'}
          hint="One item per line."
        />
        {meeting ? (
          <TextField
            label="Link to the minutes (optional)"
            value={form.minutesUrl}
            onChangeText={set('minutesUrl')}
            placeholder="https://"
            hint="Residents open it from the app once the meeting has been held."
            error={shown(errors.minutesUrl)}
          />
        ) : null}
      </div>
    </Dialog>
  );
}

function ResolutionDialog({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<ResolutionForm>(EMPTY_RESOLUTION);
  const [tried, setTried] = useState(false);
  const errors = resolutionErrors(form);
  const set = (key: keyof ResolutionForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const shown = (e?: string) => (tried ? e : undefined);

  const add = useMutation({
    mutationFn: () =>
      api.post('/agm/resolutions', { meetingId: meeting.id, ...resolutionPayload(form) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEETINGS });
      toast.success('Resolution added. Residents can vote on it in the app.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not added. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Add a resolution"
      description={`For ${meeting.title}. Residents vote for, against, or abstain in the app.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={add.isPending}
            onPress={() => {
              setTried(true);
              if (Object.keys(errors).length === 0) add.mutate();
            }}
          >
            Add resolution
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Resolution"
          value={form.title}
          onChangeText={set('title')}
          placeholder="Repaint the building exterior"
          maxLength={200}
          error={shown(errors.title)}
        />
        <TextField
          label="Details (optional)"
          multiline
          rows={3}
          value={form.description}
          onChangeText={set('description')}
          placeholder="Three quotes received; the lowest is ₹4,20,000."
        />
        <DateField
          mode="datetime"
          label="Voting closes"
          hint="Society time."
          value={form.votingDeadline}
          min={toDateTimeLocalValue(new Date())}
          onChangeText={set('votingDeadline')}
          error={shown(errors.votingDeadline)}
        />
      </div>
    </Dialog>
  );
}

function ResolutionRow({ r }: { r: Resolution }) {
  const closes = r.votingDeadline ? new Date(r.votingDeadline) : null;
  const closed = closes ? closes.getTime() <= Date.now() : false;
  return (
    <li className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0">
      <Text variant="bodyStrong">{r.title}</Text>
      {r.description ? (
        <Text tone="muted" className="whitespace-pre-line">
          {r.description}
        </Text>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Text variant="caption">{tallyLabel(r.voteSummary)}</Text>
        {closes ? (
          <Text variant="caption" tone="muted">
            {`Voting ${closed ? 'closed' : 'closes'} ${formatDateTime(r.votingDeadline)}`}
          </Text>
        ) : null}
      </div>
    </li>
  );
}

function MeetingCard({
  meeting,
  onEdit,
  onAddResolution,
  onStep,
}: {
  meeting: Meeting;
  onEdit: () => void;
  onAddResolution: () => void;
  onStep: (step: { status: string; label: string }) => void;
}) {
  const status = agmStatusView(meeting.status);
  const step = nextAgmStep(meeting.status);
  const agenda = agendaItems(meeting.agenda);

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Heading level={2} className="text-headline">
            {meeting.title}
          </Heading>
          <Text tone="muted">{formatDateTime(meeting.date)}</Text>
        </div>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </div>

      {agenda.length ? (
        <div className="flex flex-col gap-1">
          <Text variant="label">Agenda</Text>
          <ol className="m-0 list-decimal pl-6">
            {agenda.map((item) => (
              <li key={item}>
                <Text>{item}</Text>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {meeting.minutesUrl ? (
        <div>
          <TextLink href={meeting.minutesUrl} external>
            <ExternalLink aria-hidden="true" className="size-4" />
            Open the minutes
          </TextLink>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <Text variant="label">
          {meeting.resolutions.length
            ? `Resolutions (${meeting.resolutions.length})`
            : 'Resolutions'}
        </Text>
        {meeting.resolutions.length ? (
          <ul className="m-0 list-none p-0">
            {meeting.resolutions.map((r) => (
              <ResolutionRow key={r.id} r={r} />
            ))}
          </ul>
        ) : (
          <Text tone="muted">
            {meeting.status === 'COMPLETED'
              ? 'None were put to a vote.'
              : 'None yet. Add one for residents to vote on.'}
          </Text>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {meeting.status === 'COMPLETED' ? null : (
          <Button
            size="sm"
            tone="outline"
            icon={<Plus aria-hidden="true" />}
            onPress={onAddResolution}
          >
            Add a resolution
          </Button>
        )}
        {step ? (
          <Button size="sm" tone="outline" onPress={() => onStep(step)}>
            {step.label}
          </Button>
        ) : null}
        <Button size="sm" tone="ghost" onPress={onEdit}>
          {meeting.status === 'COMPLETED' && !meeting.minutesUrl
            ? 'Add the minutes'
            : 'Edit details'}
        </Button>
      </div>
    </Card>
  );
}

export default function AgmPage() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [editing, setEditing] = useState<Meeting | 'new' | null>(null);
  const [resolutionFor, setResolutionFor] = useState<Meeting | null>(null);

  const query = useQuery({
    queryKey: MEETINGS,
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
  });
  const meetings = query.data ?? [];

  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/agm/meetings/${id}`, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEETINGS });
      toast.success('Meeting updated.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const askStep = async (meeting: Meeting, step: { status: string; label: string }) => {
    const ok = await confirm({
      title: `${step.label}: ${meeting.title}?`,
      body:
        step.status === 'COMPLETED'
          ? 'It is shown as held. You can add the link to the minutes afterwards.'
          : 'Residents see that the meeting is under way.',
      confirmLabel: step.label,
    });
    if (ok) move.mutate({ id: meeting.id, status: step.status });
  };

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="AGM and resolutions"
        description={
          meetings.length
            ? `${plural(meetings.length, 'meeting')}. Residents vote on resolutions in the app.`
            : 'Residents vote on resolutions in the app.'
        }
        actions={
          <Button icon={<Plus aria-hidden="true" />} onPress={() => setEditing('new')}>
            Schedule a meeting
          </Button>
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => meetings.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} height={180} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Vote aria-hidden="true" />,
          title: 'No meetings yet',
          body: 'Schedule a meeting, then add the resolutions residents vote on.',
          action: { label: 'Schedule a meeting', onPress: () => setEditing('new') },
        }}
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {meetings.map((m) => (
            <li key={m.id}>
              <MeetingCard
                meeting={m}
                onEdit={() => setEditing(m)}
                onAddResolution={() => setResolutionFor(m)}
                onStep={(step) => void askStep(m, step)}
              />
            </li>
          ))}
        </ul>
      </AsyncState>

      {editing ? (
        <MeetingDialog
          meeting={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {resolutionFor ? (
        <ResolutionDialog meeting={resolutionFor} onClose={() => setResolutionFor(null)} />
      ) : null}
    </div>
  );
}
