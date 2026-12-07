'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dumbbell, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  DateField,
  Dialog,
  IconButton,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import {
  amenityErrors,
  amenityFormFrom,
  amenityPayload,
  EMPTY_AMENITY,
  type AmenityForm,
} from '@/lib/amenities';
import { api } from '@/lib/api';
import { formatCurrency } from '@/lib/datetime';
import { durationLabel } from '@/lib/display';

/**
 * As GET /admin/amenities returns it: the hours, slot length and price come
 * from the amenity's `rules`, so any of them may be missing on an old row.
 */
type Amenity = {
  id: string;
  name: string;
  description?: string | null;
  capacity: number;
  isActive: boolean;
  openTime?: string;
  closeTime?: string;
  slotDurationMin?: number;
  pricePerSlot?: number;
};

/** Add one (no `amenity`) or edit one. */
function AmenityDialog({ amenity, onClose }: { amenity?: Amenity; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<AmenityForm>(() =>
    amenity ? amenityFormFrom(amenity) : EMPTY_AMENITY,
  );
  const [tried, setTried] = useState(false);
  const errors = amenityErrors(form);
  const shown = tried ? errors : {};
  const set = (key: keyof AmenityForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = useMutation({
    mutationFn: () =>
      amenity
        ? api.patch(`/admin/amenities/${amenity.id}`, amenityPayload(form))
        : api.post('/admin/amenities', amenityPayload(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-amenities'] });
      toast.success(amenity ? 'Changes saved' : `${form.name.trim()} added`);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={amenity ? `Edit ${amenity.name}` : 'Add an amenity'}
      description="Residents book it in the app, one slot at a time."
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
            {amenity ? 'Save changes' : 'Add amenity'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Name"
          value={form.name}
          maxLength={100}
          onChangeText={set('name')}
          placeholder="Swimming pool"
          error={shown.name}
        />
        <TextField
          className="sm:col-span-2"
          label="Description (optional)"
          multiline
          rows={2}
          maxLength={1000}
          value={form.description}
          onChangeText={set('description')}
          placeholder="Ground floor, beside the garden"
        />
        <DateField
          mode="time"
          label="Opens at"
          value={form.openTime}
          onChangeText={set('openTime')}
          error={shown.openTime}
        />
        <DateField
          mode="time"
          label="Closes at"
          value={form.closeTime}
          onChangeText={set('closeTime')}
          error={shown.closeTime}
        />
        <TextField
          label="Slot length (minutes)"
          keyboardType="number-pad"
          value={form.slotDurationMin}
          onChangeText={set('slotDurationMin')}
          hint="How long one booking lasts."
          error={shown.slotDurationMin}
        />
        <TextField
          label="People per slot"
          keyboardType="number-pad"
          value={form.capacity}
          onChangeText={set('capacity')}
          error={shown.capacity}
        />
        <TextField
          label="Price per slot"
          prefix="₹"
          value={form.pricePerSlot}
          onChangeText={set('pricePerSlot')}
          hint="0 for free."
          error={shown.pricePerSlot}
        />
      </div>
    </Dialog>
  );
}

export default function AmenitiesPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  // `null`: closed; `'new'`: adding; an amenity: editing it.
  const [editing, setEditing] = useState<Amenity | 'new' | null>(null);

  const query = useQuery({
    queryKey: ['admin-amenities'],
    queryFn: () => api.get<Amenity[]>('/admin/amenities'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/admin/amenities/${id}`, { isActive }),
    onSuccess: (_, { isActive }) => {
      void qc.invalidateQueries({ queryKey: ['admin-amenities'] });
      toast.success(isActive ? 'Open for booking again' : 'Turned off');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function setActive(a: Amenity, isActive: boolean) {
    if (
      !isActive &&
      !(await confirm({
        title: `Turn off ${a.name}?`,
        body: 'Residents cannot book it until you turn it back on. Bookings already made stay.',
        confirmLabel: 'Turn off',
        destructive: true,
      }))
    )
      return;
    toggle.mutate({ id: a.id, isActive });
  }

  const columns: DataColumn<Amenity>[] = [
    {
      key: 'name',
      header: 'Amenity',
      cell: (a) => (
        <div className="flex max-w-80 flex-col">
          <Text variant="bodyStrong">{a.name}</Text>
          {a.description ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {a.description}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      key: 'hours',
      header: 'Open',
      cell: (a) => (a.openTime && a.closeTime ? `${a.openTime}–${a.closeTime}` : 'Not set'),
    },
    {
      key: 'slot',
      header: 'Slot',
      cell: (a) => (a.slotDurationMin ? durationLabel(a.slotDurationMin) : 'Not set'),
    },
    { key: 'capacity', header: 'People per slot', numeric: true, cell: (a) => a.capacity },
    {
      key: 'price',
      header: 'Price per slot',
      numeric: true,
      cell: (a) => (Number(a.pricePerSlot ?? 0) > 0 ? formatCurrency(a.pricePerSlot) : 'Free'),
    },
    {
      key: 'status',
      header: 'Booking',
      cell: (a) =>
        a.isActive ? (
          <StatusChip tone="success">Open</StatusChip>
        ) : (
          <StatusChip tone="neutral">Turned off</StatusChip>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (a) => (
        <div className="flex items-center justify-end gap-2">
          <IconButton
            icon={<Pencil />}
            tone="outline"
            accessibilityLabel={`Edit ${a.name}`}
            onPress={() => setEditing(a)}
          />
          <Button
            size="sm"
            tone="outline"
            disabled={toggle.isPending}
            accessibilityLabel={`${a.isActive ? 'Turn off' : 'Turn on'} ${a.name}`}
            onPress={() => void setActive(a, !a.isActive)}
          >
            {a.isActive ? 'Turn off' : 'Turn on'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Amenities"
        description="The gym, pool, clubhouse and more: what residents can book in the app."
        actions={
          <Button icon={<Plus />} onPress={() => setEditing('new')}>
            Add an amenity
          </Button>
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => !query.data?.length })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Dumbbell aria-hidden="true" />,
          title: 'No amenities yet',
          body: 'Add the gym, pool or clubhouse, and residents can book them.',
          action: { label: 'Add an amenity', onPress: () => setEditing('new') },
        }}
      >
        <DataTable
          caption="Amenities"
          columns={columns}
          rows={query.data ?? []}
          rowKey={(a) => a.id}
        />
      </AsyncState>

      {editing ? (
        <AmenityDialog
          amenity={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
