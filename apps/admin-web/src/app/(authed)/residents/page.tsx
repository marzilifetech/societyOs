'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, MessageSquare, Upload, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Checkbox,
  ConfirmDialog,
  PageHeader,
  SegmentedControl,
  Select,
  Skeleton,
  Text,
  TextField,
  showToast,
} from '@marzi/ui-web';

import { ImportResidentsDialog } from '@/components/residents/ImportResidentsDialog';
import {
  AddResidentDialog,
  BulkMessageDialog,
  GrantAdminDialog,
  RejectResidentDialog,
  type AdminRoleOption,
} from '@/components/residents/ResidentDialogs';
import { PendingResidentsTable, ResidentsTable } from '@/components/residents/ResidentTables';
import { useResidentMutations } from '@/components/residents/useResidentMutations';
import { api, downloadAdminFile } from '@/lib/api';
import { plural } from '@/lib/display';
import {
  filterResidents,
  type AdminResident,
  type FlatOption,
  type ResidentStatusFilter,
} from '@/lib/residents';
import { useUrlState } from '@/lib/url-state';

const TABS = ['ALL', 'PENDING'] as const;
type Tab = (typeof TABS)[number];

/**
 * `REJECTED` is not part of the default view: once a request is turned away
 * the person is not a resident. The explicit "Rejected" option asks the server
 * for those rows; nothing is deleted.
 */
const STATUS_OPTIONS: { value: ResidentStatusFilter; label: string }[] = [
  { value: 'All', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PENDING', label: 'Waiting for approval' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'REJECTED', label: 'Rejected (archived)' },
];
const STATUS_VALUES = STATUS_OPTIONS.map((o) => o.value);

function LoadingRows() {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-card-border bg-card p-4">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} height={52} />
      ))}
    </div>
  );
}

export default function ResidentsPage() {
  const [tab, setTab] = useUrlState<Tab>('tab', 'ALL', TABS);
  const [status, setStatus] = useUrlState<ResidentStatusFilter>('status', 'All', STATUS_VALUES);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<'add' | 'import' | 'message' | null>(null);
  const [granting, setGranting] = useState<AdminResident | null>(null);
  const [removing, setRemoving] = useState<AdminResident | null>(null);
  const [rejecting, setRejecting] = useState<AdminResident | null>(null);
  const [exporting, setExporting] = useState(false);

  const archived = status === 'REJECTED';
  const all = useQuery({
    queryKey: ['residents', archived ? 'REJECTED' : 'default'],
    queryFn: () =>
      api.get<AdminResident[]>(archived ? '/admin/residents?status=REJECTED' : '/admin/residents'),
  });
  const pending = useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<AdminResident[]>('/admin/residents/pending'),
    enabled: tab === 'PENDING',
  });
  const flats = useQuery({
    queryKey: ['flats'],
    queryFn: () => api.get<FlatOption[]>('/admin/flats'),
    enabled: dialog === 'add',
  });
  const roles = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => api.get<AdminRoleOption[]>('/admin/roles'),
    enabled: granting !== null,
    staleTime: 5 * 60_000,
  });

  const m = useResidentMutations();

  const query = tab === 'PENDING' ? pending : all;
  const shown = filterResidents(query.data ?? [], {
    status: tab === 'PENDING' ? 'All' : status,
    search,
  });
  const state = resolveAsyncState(query, { isEmpty: () => shown.length === 0 });
  const filtering = search.trim() !== '' || (tab === 'ALL' && status !== 'All');
  const waiting = archived ? 0 : (all.data ?? []).filter((r) => r.status === 'PENDING').length;

  const allShownTicked = shown.length > 0 && shown.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const tickAllShown = (on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of shown) {
        if (on) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });

  async function exportCsv() {
    setExporting(true);
    try {
      await downloadAdminFile('/admin/residents/export', 'residents.csv');
    } catch (err) {
      showToast({ tone: 'danger', message: (err as Error).message || 'The export failed.' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Residents"
        description={
          all.data && !archived
            ? `${plural(all.data.length, 'resident')} on record, and the people waiting to join.`
            : 'Everyone on record, and the people waiting to join.'
        }
        actions={
          <>
            <Button icon={<UserPlus aria-hidden="true" />} onPress={() => setDialog('add')}>
              Add resident
            </Button>
            <Button
              tone="outline"
              icon={<MessageSquare aria-hidden="true" />}
              onPress={() => setDialog('message')}
            >
              Message residents
            </Button>
            <Button
              tone="ghost"
              icon={<Upload aria-hidden="true" />}
              onPress={() => setDialog('import')}
            >
              Import
            </Button>
            <Button
              tone="ghost"
              icon={<Download aria-hidden="true" />}
              loading={exporting}
              onPress={() => void exportCsv()}
            >
              Export
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-4">
        <div className="max-w-md">
          <SegmentedControl<Tab>
            accessibilityLabel="Show"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'ALL', label: 'All residents' },
              { value: 'PENDING', label: waiting ? `To approve (${waiting})` : 'To approve' },
            ]}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,28rem)_minmax(0,16rem)]">
          <TextField
            label="Search residents"
            placeholder="Name, phone or flat"
            value={search}
            onChangeText={setSearch}
          />
          {tab === 'ALL' ? (
            <Select
              label="Status"
              value={status}
              onChange={(v) => {
                setStatus(v);
                setSelected(new Set());
              }}
              options={STATUS_OPTIONS}
            />
          ) : null}
        </div>
        {tab === 'ALL' && shown.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Checkbox
              label="Tick everyone shown"
              value={allShownTicked}
              onValueChange={tickAllShown}
            />
            <Text as="span" variant="caption" tone="muted" aria-live="polite">
              {selected.size
                ? `${plural(selected.size, 'person', 'people')} ticked for a message`
                : `Showing ${plural(shown.length, 'resident')}`}
            </Text>
            {selected.size ? (
              <Button size="sm" tone="ghost" onPress={() => setSelected(new Set())}>
                Clear ticks
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <AsyncState
        state={state}
        loading={<LoadingRows />}
        onRetry={() => void query.refetch()}
        empty={{
          title: (() => {
            if (filtering) return 'No residents match';
            return tab === 'PENDING' ? 'No one is waiting' : 'No residents yet';
          })(),
          body: (() => {
            if (filtering) return 'Try another search or status.';
            return tab === 'PENDING'
              ? 'People who sign up in the app appear here for you to approve.'
              : 'Add residents one by one, import a spreadsheet, or let them sign up in the app.';
          })(),
          icon: <Users />,
        }}
      >
        {tab === 'PENDING' ? (
          <PendingResidentsTable
            rows={shown}
            approving={m.approve.isPending ? (m.approve.variables?.id ?? null) : null}
            onApprove={(r) => m.approve.mutate(r)}
            onReject={setRejecting}
          />
        ) : (
          <ResidentsTable
            rows={shown}
            selected={selected}
            onToggle={toggle}
            onMakeAdmin={setGranting}
            onRemoveAdmin={setRemoving}
            removingAdminFor={
              m.removeAdmin.isPending ? (m.removeAdmin.variables?.userId ?? null) : null
            }
          />
        )}
      </AsyncState>

      <AddResidentDialog
        open={dialog === 'add'}
        flats={flats.isError ? [] : flats.data}
        saving={m.add.isPending}
        onClose={() => setDialog(null)}
        onSave={(form) => m.add.mutate(form, { onSuccess: () => setDialog(null) })}
      />
      <ImportResidentsDialog
        open={dialog === 'import'}
        onClose={() => setDialog(null)}
        onPreview={m.preview}
        onImport={m.importCsv}
      />
      <BulkMessageDialog
        open={dialog === 'message'}
        selectedCount={selected.size}
        sending={m.message.isPending}
        onClose={() => setDialog(null)}
        onSend={(target, message) =>
          m.message.mutate(
            { residentIds: target === 'SELECTED' ? [...selected] : null, message },
            {
              onSuccess: () => {
                setDialog(null);
                setSelected(new Set());
              },
            },
          )
        }
      />
      <GrantAdminDialog
        name={granting ? (granting.name ?? 'this resident') : null}
        roles={roles.isError ? [] : roles.data}
        saving={m.grantAdmin.isPending}
        onClose={() => setGranting(null)}
        onGrant={(roleKey) => {
          if (!granting) return;
          m.grantAdmin.mutate(
            { resident: granting, roleKey },
            { onSuccess: () => setGranting(null) },
          );
        }}
      />
      <RejectResidentDialog
        name={rejecting ? (rejecting.name ?? 'this request') : null}
        saving={m.reject.isPending}
        onClose={() => setRejecting(null)}
        onReject={(reason) => {
          if (!rejecting) return;
          m.reject.mutate({ resident: rejecting, reason }, { onSuccess: () => setRejecting(null) });
        }}
      />
      <ConfirmDialog
        visible={removing !== null}
        title={`Remove admin access from ${removing?.name ?? 'this resident'}?`}
        body="They can no longer use the admin console. They stay a resident, with their flat, bills and app unchanged."
        confirmLabel="Remove admin access"
        cancelLabel="Keep access"
        destructive
        onConfirm={() => {
          if (removing) m.removeAdmin.mutate(removing);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
