'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Download, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  Dialog,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { ImportCsvDialog } from '@/components/admin/ImportCsvDialog';
import { api, downloadAdminFile } from '@/lib/api';
import { plural } from '@/lib/display';
import {
  areaLabel,
  EMPTY_FLAT,
  flatErrors,
  flatFormFrom,
  flatImportOutcome,
  flatImportSummary,
  flatPayload,
  floorLabel,
  totalFlats,
  type FlatForm,
  type FlatImportPreview,
  type FlatImportResult,
} from '@/lib/flats';

/** As GET /admin/flats returns it. */
type FlatRow = {
  id: string;
  block: string;
  floor: number;
  number: string;
  areaSqft: number | null;
  residentCount: number;
  occupied: boolean;
};

type BlockRow = { block: string; flatCount: number; occupiedCount: number };

const ALL = '__all__';

const flatName = (f: { block: string; number: string }) => `${f.block}-${f.number}`;

/** `flat` set: editing it. Unset: adding one. */
function FlatDialog({ flat, onClose }: { flat?: FlatRow; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FlatForm>(flat ? flatFormFrom(flat) : EMPTY_FLAT);
  const [tried, setTried] = useState(false);
  const errors = flatErrors(form);
  const set = (patch: Partial<FlatForm>) => setForm((f) => ({ ...f, ...patch }));
  const shown = (e?: string) => (tried ? e : undefined);

  const save = useMutation({
    mutationFn: () =>
      flat
        ? api.patch(`/admin/flats/${flat.id}`, flatPayload(form, { editing: true }))
        : api.post('/admin/flats', flatPayload(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-flats'] });
      void qc.invalidateQueries({ queryKey: ['admin-blocks'] });
      toast.success(flat ? 'Flat saved.' : `Flat ${flatName(flatPayload(form))} added.`);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={flat ? `Edit flat ${flatName(flat)}` : 'Add a flat'}
      description={
        flat?.occupied
          ? `${plural(flat.residentCount, 'resident')} live here; they move with the flat.`
          : 'Residents can be added to it once it exists.'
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
              if (Object.keys(errors).length === 0) save.mutate();
            }}
          >
            {flat ? 'Save' : 'Add flat'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Block"
          value={form.block}
          onChangeText={(block) => set({ block })}
          placeholder="A"
          maxLength={20}
          error={shown(errors.block)}
        />
        <TextField
          label="Flat number"
          value={form.number}
          onChangeText={(number) => set({ number })}
          placeholder="304"
          maxLength={20}
          error={shown(errors.number)}
        />
        <TextField
          label="Floor"
          keyboardType="number-pad"
          value={form.floor}
          onChangeText={(floor) => set({ floor })}
          placeholder="3"
          hint="0 for the ground floor, -1 for a basement."
          error={shown(errors.floor)}
        />
        <TextField
          label="Area in sq ft (optional)"
          keyboardType="number-pad"
          value={form.areaSqft}
          onChangeText={(areaSqft) => set({ areaSqft })}
          placeholder="1250"
          error={shown(errors.areaSqft)}
        />
      </div>
    </Dialog>
  );
}

export default function FlatsPage() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [block, setBlock] = useState(ALL);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<FlatRow | 'new' | null>(null);
  const [importing, setImporting] = useState(false);

  // Search when typing pauses, not on every key: each is a request.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams();
  if (block !== ALL) params.set('block', block);
  if (query) params.set('search', query);
  const flatsQuery = useQuery({
    queryKey: ['admin-flats', block, query],
    queryFn: () => api.get<FlatRow[]>(`/admin/flats?${params.toString()}`),
  });
  const flats = flatsQuery.data ?? [];
  const { data: blocks = [] } = useQuery({
    queryKey: ['admin-blocks'],
    queryFn: () => api.get<BlockRow[]>('/admin/blocks'),
  });
  const filtered = block !== ALL || query !== '';

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-flats'] });
    void qc.invalidateQueries({ queryKey: ['admin-blocks'] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/flats/${id}`),
    onSuccess: () => {
      refresh();
      toast.success('Flat deleted.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deleted. Please try again.'),
  });

  const askRemove = async (f: FlatRow) => {
    const ok = await confirm({
      title: `Delete flat ${flatName(f)}?`,
      body: 'It is removed from the society. This cannot be undone.',
      confirmLabel: 'Delete flat',
      destructive: true,
    });
    if (ok) remove.mutate(f.id);
  };

  const columns: DataColumn<FlatRow>[] = [
    { key: 'block', header: 'Block', cell: (f) => f.block },
    { key: 'floor', header: 'Floor', cell: (f) => floorLabel(f.floor) },
    {
      key: 'number',
      header: 'Flat',
      cell: (f) => <Text variant="bodyStrong">{f.number}</Text>,
    },
    { key: 'area', header: 'Area', numeric: true, cell: (f) => areaLabel(f.areaSqft) },
    {
      key: 'status',
      header: 'Who lives here',
      cell: (f) =>
        f.occupied ? (
          <StatusChip tone="success">{plural(f.residentCount, 'resident')}</StatusChip>
        ) : (
          <StatusChip tone="neutral">Vacant</StatusChip>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (f) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            tone="outline"
            accessibilityLabel={`Edit flat ${flatName(f)}`}
            onPress={() => setEditing(f)}
          >
            Edit
          </Button>
          {/* A flat with residents can't be deleted: the API refuses, so the
              button isn't offered. */}
          {f.occupied ? null : (
            <Button
              size="sm"
              tone="ghost"
              disabled={remove.isPending}
              accessibilityLabel={`Delete flat ${flatName(f)}`}
              onPress={() => void askRemove(f)}
            >
              Delete
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Flats and blocks"
        description="Every flat in the society, by block."
        actions={
          <>
            <Button icon={<Plus aria-hidden="true" />} onPress={() => setEditing('new')}>
              Add a flat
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
                void downloadAdminFile('/admin/flats/export', 'flats.csv').catch((e: Error) =>
                  toast.error(e.message || 'The download failed. Please try again.'),
                )
              }
            >
              Export
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-2">
          <Text variant="label">Block</Text>
          <ChipGroup<string>
            accessibilityLabel="Block"
            value={[block]}
            onChange={(v) => setBlock(v[0] ?? ALL)}
            options={[
              { value: ALL, label: `All (${totalFlats(blocks)})` },
              ...blocks.map((b) => ({ value: b.block, label: `${b.block} (${b.flatCount})` })),
            ]}
          />
        </div>
        <TextField
          label="Find a flat"
          value={search}
          onChangeText={setSearch}
          placeholder="Flat number or block"
          className="lg:w-72"
        />
      </div>

      <AsyncState
        state={resolveAsyncState(flatsQuery, { isEmpty: () => flats.length === 0 })}
        loading={<Skeleton height={240} />}
        onRetry={() => void flatsQuery.refetch()}
        empty={
          filtered
            ? {
                icon: <Building2 aria-hidden="true" />,
                title: 'No flats match',
                body: 'Try another block, or clear the search.',
              }
            : {
                icon: <Building2 aria-hidden="true" />,
                title: 'No flats yet',
                body: 'Add them one by one, or all at once from a spreadsheet.',
                action: { label: 'Import CSV', onPress: () => setImporting(true) },
              }
        }
      >
        <DataTable
          caption="Flats"
          columns={columns}
          rows={flats}
          rowKey={(f) => f.id}
          density="compact"
        />
      </AsyncState>

      {editing ? (
        <FlatDialog
          flat={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ImportCsvDialog<FlatImportPreview, FlatImportResult>
        open={importing}
        onClose={() => setImporting(false)}
        onPreview={(csv) => api.post<FlatImportPreview>('/admin/flats/import/preview', { csv })}
        onImport={async (csv) => {
          const result = await api.post<FlatImportResult>('/admin/flats/import', { csv });
          refresh();
          return result;
        }}
        title="Import flats"
        description="Add many flats at once from a spreadsheet saved as CSV."
        columns="One row per flat, with these columns: block, floor, number, areaSqft (optional)."
        template={{ path: '/admin/flats/import/template', filename: 'flats-import-template.csv' }}
        addLabel={(n) => `Add ${plural(n, 'flat')}`}
        previewSummary={flatImportSummary}
        outcome={flatImportOutcome}
      />
    </div>
  );
}
