'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ScrollText, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  DateField,
  PageHeader,
  Skeleton,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { auditActionLabel, auditQuery } from '@/lib/audit';
import { formatDateTime } from '@/lib/datetime';
import { actorLabel, humanizeEnum } from '@/lib/display';

/** As GET /admin/audit-logs returns it (the AuditLog row, with the actor's name). */
interface AuditEntry {
  id: string;
  actorId: string | null;
  /** Looked up by the API; null for a system job or a deleted account. */
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress?: string | null;
  createdAt: string;
}

interface AuditPage {
  items: AuditEntry[];
  nextCursor: string | null;
}

const PAGE_SIZE = 50;

export default function AuditLogPage() {
  // Cursors of the pages visited so far; the last one is the current page.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [actor, setActor] = useState<{ id: string; label: string } | null>(null);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // Typing stays responsive while the list catches up.
  const deferredAction = useDeferredValue(action);
  const deferredEntity = useDeferredValue(entity);
  const cursor = cursors[cursors.length - 1];
  const page = cursors.length;
  const filtered = Boolean(actor || action.trim() || entity.trim() || from || to);

  /** Any filter change starts again from the first page. */
  const refilter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setCursors([null]);
    };

  const query = useQuery({
    queryKey: ['admin-audit-logs', cursor, actor?.id, deferredAction, deferredEntity, from, to],
    queryFn: () =>
      api.get<AuditPage>(
        `/admin/audit-logs?${auditQuery({
          take: PAGE_SIZE,
          cursor,
          actorId: actor?.id,
          action: deferredAction,
          entity: deferredEntity,
          from,
          to,
        })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const rows = query.data?.items ?? [];

  const columns: DataColumn<AuditEntry>[] = [
    { key: 'when', header: 'When', cell: (e) => formatDateTime(e.createdAt) },
    {
      key: 'who',
      header: 'Done by',
      cell: (e) =>
        e.actorId && actor?.id !== e.actorId ? (
          <Button
            size="sm"
            tone="ghost"
            accessibilityLabel={`Show only what ${actorLabel(e)} did`}
            onPress={() => refilter(setActor)({ id: e.actorId!, label: actorLabel(e) })}
          >
            {actorLabel(e)}
          </Button>
        ) : (
          actorLabel(e)
        ),
    },
    { key: 'what', header: 'What', cell: (e) => auditActionLabel(e.action) },
    {
      key: 'record',
      header: 'Record',
      cell: (e) => (
        <div className="flex flex-col">
          <Text>{humanizeEnum(e.entityType) || '—'}</Text>
          {e.entityId ? (
            <Text variant="caption" tone="muted">
              {e.entityId}
            </Text>
          ) : null}
        </div>
      ),
    },
    { key: 'ip', header: 'IP address', cell: (e) => e.ipAddress ?? '—' },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Audit log"
        description="Every change an admin or the system made. Entries cannot be edited or removed."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <TextField
          label="Action contains"
          value={action}
          onChangeText={refilter(setAction)}
          placeholder="approve"
        />
        <TextField
          label="Kind of record"
          value={entity}
          onChangeText={refilter(setEntity)}
          placeholder="Resident"
          hint="The whole name, like Resident or Staff."
        />
        <DateField
          mode="date"
          label="From"
          value={from}
          max={to || undefined}
          onChangeText={refilter(setFrom)}
        />
        <DateField
          mode="date"
          label="To"
          value={to}
          min={from || undefined}
          onChangeText={refilter(setTo)}
        />
      </div>

      {actor || filtered ? (
        <div className="flex flex-wrap items-center gap-3">
          {actor ? (
            <Button
              size="sm"
              tone="outline"
              icon={<X />}
              accessibilityLabel={`Stop showing only ${actor.label}`}
              onPress={() => refilter(setActor)(null)}
            >
              Done by {actor.label}
            </Button>
          ) : null}
          <Button
            size="sm"
            tone="ghost"
            onPress={() => {
              setActor(null);
              setAction('');
              setEntity('');
              setFrom('');
              setTo('');
              setCursors([null]);
            }}
          >
            Clear all filters
          </Button>
        </div>
      ) : null}

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={48} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ScrollText aria-hidden="true" />,
          title: filtered ? 'Nothing matches' : 'Nothing recorded yet',
          body: filtered
            ? 'Change or clear the filters to see more.'
            : 'Changes admins make are recorded here.',
        }}
      >
        <DataTable
          caption="Audit log"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(e) => e.id}
        />
      </AsyncState>

      {page > 1 || query.data?.nextCursor ? (
        <nav
          aria-label="Pages of the audit log"
          className="flex items-center justify-between gap-4"
        >
          <Button
            tone="outline"
            disabled={page === 1}
            onPress={() => setCursors((c) => (c.length > 1 ? c.slice(0, -1) : c))}
          >
            Newer
          </Button>
          <Text tone="muted">Page {page}</Text>
          <Button
            tone="outline"
            disabled={!query.data?.nextCursor}
            onPress={() => {
              const next = query.data?.nextCursor;
              if (next) setCursors((c) => [...c, next]);
            }}
          >
            Older
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
