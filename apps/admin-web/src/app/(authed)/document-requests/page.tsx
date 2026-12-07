'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  Dialog,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  TextLink,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import { flatLabel, humanizeEnum, personName } from '@/lib/display';
import {
  deliverErrors,
  DOC_REQUEST_STATUSES,
  docRequestStatusView,
  isOpenRequest,
  neededByView,
} from '@/lib/document-requests';
import { useUrlState } from '@/lib/url-state';

/** As GET /document-requests returns it (the row with its resident). */
type DocumentRequest = {
  id: string;
  type: string;
  purpose: string;
  status: string;
  documentUrl: string | null;
  adminNotes: string | null;
  requiredBy: string | null;
  createdAt: string;
  resident: {
    user: { name: string | null } | null;
    flat: { block: string; number: string } | null;
  } | null;
};

type Filter = 'OPEN' | 'ALL' | (typeof DOC_REQUEST_STATUSES)[number];
const FILTERS: readonly Filter[] = ['OPEN', 'ALL', ...DOC_REQUEST_STATUSES];
const FILTER_LABEL: Partial<Record<Filter, string>> = { OPEN: 'Waiting on you', ALL: 'All' };

const TYPE_LABEL: Record<string, string> = {
  NOC: 'No-objection certificate',
  OWNERSHIP_CERT: 'Ownership certificate',
  PAYMENT_CERT: 'Payment certificate',
};
const typeLabel = (t: string) => TYPE_LABEL[t] ?? humanizeEnum(t);

const residentLabel = (r: DocumentRequest) => {
  const flat = flatLabel(r.resident?.flat);
  const name = personName(r.resident, 'A resident');
  return flat === '—' ? name : `${name} · ${flat}`;
};

function DeliverDialog({ request, onClose }: { request: DocumentRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const errors = deliverErrors({ link });

  const deliver = useMutation({
    mutationFn: () =>
      api.patch(`/document-requests/${request.id}/approve`, {
        ...(link.trim() ? { documentUrl: link.trim() } : {}),
        ...(note.trim() ? { adminNotes: note.trim() } : {}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-document-requests'] });
      toast.success('Marked as delivered. The resident has been told.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={`Deliver: ${typeLabel(request.type)}`}
      description={`For ${residentLabel(request)}. They are told it is ready.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={deliver.isPending}
            onPress={() => {
              setTried(true);
              if (!errors.link) deliver.mutate();
            }}
          >
            Mark delivered
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Link to the document (optional)"
          value={link}
          onChangeText={setLink}
          placeholder="https://"
          hint="The resident opens it from the app. Leave blank if you are handing it over."
          error={tried ? errors.link : undefined}
        />
        <TextField
          label="Note for the resident (optional)"
          multiline
          rows={3}
          maxLength={500}
          value={note}
          onChangeText={setNote}
          placeholder="Collect it from the office after 11 am."
        />
      </div>
    </Dialog>
  );
}

function RejectDialog({ request, onClose }: { request: DocumentRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const error = reason.trim() ? undefined : 'Say why, so the resident knows what to do next.';

  const reject = useMutation({
    mutationFn: () =>
      api.patch(`/document-requests/${request.id}/reject`, { reason: reason.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-document-requests'] });
      toast.success('Turned down. The resident has been told why.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={`Turn down: ${typeLabel(request.type)}`}
      description={`For ${residentLabel(request)}. They are sent your reason.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            tone="destructive"
            loading={reject.isPending}
            onPress={() => {
              setTried(true);
              if (!error) reject.mutate();
            }}
          >
            Turn down
          </Button>
        </>
      }
    >
      <TextField
        label="Reason"
        multiline
        rows={3}
        maxLength={500}
        value={reason}
        onChangeText={setReason}
        placeholder="Dues for October are still open."
        error={tried ? error : undefined}
      />
    </Dialog>
  );
}

function RequestCard({
  request,
  onDeliver,
  onReject,
}: {
  request: DocumentRequest;
  onDeliver: () => void;
  onReject: () => void;
}) {
  const status = docRequestStatusView(request.status);
  const open = isOpenRequest(request.status);
  const due = open ? neededByView(request.requiredBy) : null;

  return (
    <Card padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{typeLabel(request.type)}</Badge>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
        {due ? (
          <StatusChip tone={due.overdue ? 'danger' : 'neutral'}>{due.label}</StatusChip>
        ) : null}
      </div>
      <Text>{request.purpose}</Text>
      <Text variant="caption" tone="muted">
        {residentLabel(request)} · asked {formatDate(request.createdAt)}
      </Text>
      {request.adminNotes ? (
        <div className="rounded-control border-l-4 border-primary bg-band-subtle px-4 py-3">
          <Text variant="label">
            {request.status === 'REJECTED' ? 'Reason given' : 'Your note'}
          </Text>
          <Text className="whitespace-pre-line">{request.adminNotes}</Text>
        </div>
      ) : null}
      {request.documentUrl ? (
        <div>
          <TextLink href={request.documentUrl} external>
            <ExternalLink aria-hidden="true" className="size-4" />
            Open the document
          </TextLink>
        </div>
      ) : null}
      {open ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onPress={onDeliver}>
            Mark delivered
          </Button>
          <Button size="sm" tone="outline" onPress={onReject}>
            Turn down
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

export default function DocumentRequestsPage() {
  const [filter, setFilter] = useUrlState<Filter>('status', 'OPEN', FILTERS);
  const [acting, setActing] = useState<{
    request: DocumentRequest;
    action: 'deliver' | 'reject';
  } | null>(null);

  // One request. The page asked for `?status=`, which the API ignores, so
  // every filter showed every request.
  const query = useQuery({
    queryKey: ['admin-document-requests'],
    queryFn: () => api.get<DocumentRequest[]>('/document-requests'),
  });
  const all = query.data ?? [];
  const matches = (f: Filter) => (r: DocumentRequest) =>
    f === 'ALL' || (f === 'OPEN' ? isOpenRequest(r.status) : r.status === f);
  const rows = all.filter(matches(filter));
  const filters: Filter[] = ['OPEN', ...DOC_REQUEST_STATUSES, 'ALL'];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Document requests"
        description="Certificates residents ask the office for. They are told when you decide."
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Show</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Show"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'OPEN')}
          options={filters.map((f) => ({
            value: f,
            label: `${FILTER_LABEL[f] ?? docRequestStatusView(f).label} (${all.filter(matches(f)).length})`,
          }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={140} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <FileText aria-hidden="true" />,
          title: filter === 'OPEN' ? 'Nothing waiting on you' : 'None here',
          body:
            filter === 'OPEN'
              ? 'New requests from residents appear here.'
              : 'Choose another filter to see the rest.',
        }}
      >
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <RequestCard
                request={r}
                onDeliver={() => setActing({ request: r, action: 'deliver' })}
                onReject={() => setActing({ request: r, action: 'reject' })}
              />
            </li>
          ))}
        </ul>
      </AsyncState>

      {acting?.action === 'deliver' ? (
        <DeliverDialog request={acting.request} onClose={() => setActing(null)} />
      ) : null}
      {acting?.action === 'reject' ? (
        <RejectDialog request={acting.request} onClose={() => setActing(null)} />
      ) : null}
    </div>
  );
}
