'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Download, Plus, Upload, Wrench } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DataTable,
  Dialog,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Tabs,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { ImportCsvDialog } from '@/components/admin/ImportCsvDialog';
import { api, downloadAdminFile } from '@/lib/api';
import type { ImportPreview, ImportResult } from '@/lib/csv';
import { formatDate } from '@/lib/datetime';
import { plural } from '@/lib/display';
import {
  EMPTY_INCIDENT,
  EMPTY_ITEM,
  INFRA_TYPES,
  ITEM_STATUSES,
  SEVERITIES,
  incidentErrors,
  incidentPayload,
  infraImportOutcome,
  infraImportSummary,
  infraTypeLabel,
  itemErrors,
  itemStatusView,
  openIncidents,
  severityView,
  type IncidentForm,
  type ItemForm,
} from '@/lib/infrastructure';

/** As GET /infrastructure/status returns it: each item with its open incidents. */
type Incident = {
  id: string;
  title?: string | null;
  description: string;
  severity?: string | null;
  resolvedAt?: string | null;
  createdAt?: string | null;
};

type InfraItem = {
  id: string;
  name: string;
  type: string;
  status: string;
  incidents?: Incident[];
};

const ITEMS = ['infrastructure-items'];

function useRefresh() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ITEMS });
}

function AddItemDialog({ onClose }: { onClose: () => void }) {
  const refresh = useRefresh();
  const [form, setForm] = useState<ItemForm>(EMPTY_ITEM);
  const [tried, setTried] = useState(false);
  const errors = itemErrors(form);
  const set = (key: keyof ItemForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const add = useMutation({
    mutationFn: () => api.post('/admin/infrastructure', { ...form, name: form.name.trim() }),
    onSuccess: () => {
      refresh();
      toast.success('Item added.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not added. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Add an item"
      description="Residents see whether it is working in the app."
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
            Add item
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name"
          value={form.name}
          onChangeText={set('name')}
          placeholder="Block A lift"
          maxLength={120}
          error={tried ? errors.name : undefined}
        />
        <Select label="Type" value={form.type} onChange={set('type')} options={INFRA_TYPES} />
        <Select
          label="Is it working?"
          value={form.status}
          onChange={set('status')}
          options={ITEM_STATUSES}
        />
      </div>
    </Dialog>
  );
}

function ReportDialog({ item, onClose }: { item: InfraItem; onClose: () => void }) {
  const refresh = useRefresh();
  const [form, setForm] = useState<IncidentForm>(EMPTY_INCIDENT);
  const [tried, setTried] = useState(false);
  const errors = incidentErrors(form);
  const set = (key: keyof IncidentForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const report = useMutation({
    mutationFn: () => api.post('/infrastructure/report', incidentPayload(item.id, form)),
    onSuccess: () => {
      refresh();
      toast.success('Problem reported.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not reported. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={`Report a problem with ${item.name}`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={report.isPending}
            onPress={() => {
              setTried(true);
              if (Object.keys(errors).length === 0) report.mutate();
            }}
          >
            Report
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="What is wrong?"
          value={form.title}
          onChangeText={set('title')}
          placeholder="Lift stuck between floors"
          maxLength={160}
          error={tried ? errors.title : undefined}
        />
        <TextField
          label="Details (optional)"
          multiline
          rows={3}
          value={form.details}
          onChangeText={set('details')}
        />
        <Select
          label="How serious is it?"
          value={form.severity}
          onChange={set('severity')}
          options={SEVERITIES}
          hint="High or critical marks the item as not working."
        />
      </div>
    </Dialog>
  );
}

function StatusDialog({ item, onClose }: { item: InfraItem; onClose: () => void }) {
  const refresh = useRefresh();
  const [status, setStatus] = useState(item.status);

  const save = useMutation({
    mutationFn: () => api.patch(`/infrastructure/${item.id}/status`, { status }),
    onSuccess: () => {
      refresh();
      toast.success(`${item.name}: ${itemStatusView(status).label.toLowerCase()}.`);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Is ${item.name} working?`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            disabled={status === item.status}
            onPress={() => save.mutate()}
          >
            Save
          </Button>
        </>
      }
    >
      <Select
        label="Status"
        value={status}
        onChange={setStatus}
        options={ITEM_STATUSES}
        hint="Residents see this in the app."
      />
    </Dialog>
  );
}

function ResolveDialog({
  incident,
  onClose,
}: {
  incident: { id: string; title?: string | null; description: string; itemName: string };
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const [note, setNote] = useState('');

  const resolve = useMutation({
    // `resolution` is optional; the API records a default note without one.
    mutationFn: () =>
      api.patch(
        `/infrastructure/incidents/${incident.id}/resolve`,
        note.trim() ? { resolution: note.trim() } : {},
      ),
    onSuccess: () => {
      refresh();
      toast.success('Marked resolved.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Mark this problem resolved?"
      description={`${incident.itemName}: ${incident.title || incident.description}. Once its last problem is resolved, the item shows as working again.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button loading={resolve.isPending} onPress={() => resolve.mutate()}>
            Mark resolved
          </Button>
        </>
      }
    >
      <TextField
        label="What was done? (optional)"
        value={note}
        onChangeText={setNote}
        multiline
        rows={3}
        maxLength={500}
      />
    </Dialog>
  );
}

type Open = ReturnType<typeof openIncidents<Incident>>[number];

export default function InfrastructurePage() {
  const refresh = useRefresh();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [reporting, setReporting] = useState<InfraItem | null>(null);
  const [changing, setChanging] = useState<InfraItem | null>(null);
  const [resolving, setResolving] = useState<Open | null>(null);

  const query = useQuery({
    queryKey: ITEMS,
    queryFn: () => api.get<InfraItem[]>('/infrastructure/status'),
  });
  const items = query.data ?? [];
  const open = openIncidents(items);

  const itemColumns: DataColumn<InfraItem>[] = [
    {
      key: 'item',
      header: 'Item',
      cell: (it) => (
        <span className="flex flex-col">
          <Text as="span" variant="bodyStrong">
            {it.name}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            {infraTypeLabel(it.type)}
          </Text>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (it) => {
        const s = itemStatusView(it.status);
        return <StatusChip tone={s.tone}>{s.label}</StatusChip>;
      },
    },
    {
      key: 'open',
      header: 'Open problems',
      numeric: true,
      cell: (it) => (it.incidents ?? []).filter((i) => !i.resolvedAt).length,
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (it) => (
        <span className="flex justify-end gap-2">
          <Button size="sm" tone="outline" onPress={() => setReporting(it)}>
            Report a problem
          </Button>
          <Button size="sm" tone="ghost" onPress={() => setChanging(it)}>
            Change status
          </Button>
        </span>
      ),
    },
  ];

  const loading = (
    <div className="flex flex-col gap-3">
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} height={64} />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {adding ? <AddItemDialog onClose={() => setAdding(false)} /> : null}
      {reporting ? <ReportDialog item={reporting} onClose={() => setReporting(null)} /> : null}
      {changing ? <StatusDialog item={changing} onClose={() => setChanging(null)} /> : null}
      {resolving ? <ResolveDialog incident={resolving} onClose={() => setResolving(null)} /> : null}
      <ImportCsvDialog<ImportPreview, ImportResult>
        open={importing}
        onClose={() => setImporting(false)}
        onPreview={(csv) =>
          api.post<ImportPreview>('/admin/infrastructure/import/preview', { csv })
        }
        onImport={async (csv) => {
          const result = await api.post<ImportResult>('/admin/infrastructure/import', { csv });
          refresh();
          return result;
        }}
        title="Import items"
        description="Add many items at once from a spreadsheet saved as CSV."
        columns="One row per item, with these columns: name, type (LIFT, POWER, WATER, GENERATOR or WIFI), status (OPERATIONAL, MAINTENANCE or FAULT)."
        template={{
          path: '/admin/infrastructure/import/template',
          filename: 'infrastructure-import-template.csv',
        }}
        addLabel={(n) => `Add ${plural(n, 'item')}`}
        previewSummary={infraImportSummary}
        outcome={infraImportOutcome}
      />

      <PageHeader
        title="Infrastructure"
        description={
          query.data
            ? `${plural(items.length, 'item')} · ${plural(open.length, 'open problem')}`
            : 'Lifts, power and water, and the problems reported with them.'
        }
        actions={
          <>
            <Button icon={<Plus aria-hidden="true" />} onPress={() => setAdding(true)}>
              Add an item
            </Button>
            <Button
              tone="outline"
              icon={<Upload aria-hidden="true" />}
              onPress={() => setImporting(true)}
            >
              Import CSV
            </Button>
            <Button
              tone="outline"
              icon={<Download aria-hidden="true" />}
              onPress={() =>
                void downloadAdminFile('/admin/infrastructure/export', 'infrastructure.csv').catch(
                  (e: Error) => toast.error(e.message || 'The download failed. Please try again.'),
                )
              }
            >
              Export
            </Button>
          </>
        }
      />

      <Tabs
        accessibilityLabel="Items and problems"
        items={[
          {
            value: 'items',
            label: `Items (${items.length})`,
            content: (
              <AsyncState
                state={resolveAsyncState(query, { isEmpty: () => items.length === 0 })}
                loading={loading}
                onRetry={() => void query.refetch()}
                empty={{
                  icon: <Wrench aria-hidden="true" />,
                  title: 'No items yet',
                  body: 'Add the lifts, pumps and generators residents rely on, one at a time or from a CSV.',
                  action: { label: 'Add an item', onPress: () => setAdding(true) },
                }}
              >
                <DataTable
                  caption="Items"
                  density="compact"
                  columns={itemColumns}
                  rows={items}
                  rowKey={(it) => it.id}
                />
              </AsyncState>
            ),
          },
          {
            value: 'problems',
            label: `Open problems (${open.length})`,
            content: (
              <AsyncState
                state={resolveAsyncState(query, { isEmpty: () => open.length === 0 })}
                loading={loading}
                onRetry={() => void query.refetch()}
                empty={{
                  icon: <CircleCheck aria-hidden="true" />,
                  title: 'No open problems',
                  body: 'Problems reported with any item appear here until they are resolved.',
                  compact: true,
                }}
              >
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {open.map((incident) => {
                    const severity = severityView(incident.severity);
                    const details =
                      incident.title && incident.description !== incident.title
                        ? incident.description
                        : null;
                    return (
                      <li key={incident.id}>
                        <Card padding="md" className="flex flex-col gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusChip tone={severity.tone}>{severity.label}</StatusChip>
                            <Text as="span" variant="label" tone="muted">
                              {incident.itemName}
                            </Text>
                          </div>
                          <Text variant="bodyStrong">{incident.title || incident.description}</Text>
                          {details ? <Text className="whitespace-pre-line">{details}</Text> : null}
                          <Text variant="caption" tone="muted">
                            Reported {formatDate(incident.createdAt ?? '') || '—'}
                          </Text>
                          <div className="pt-1">
                            <Button size="sm" onPress={() => setResolving(incident)}>
                              Mark resolved
                            </Button>
                          </div>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </AsyncState>
            ),
          },
        ]}
      />
    </div>
  );
}
