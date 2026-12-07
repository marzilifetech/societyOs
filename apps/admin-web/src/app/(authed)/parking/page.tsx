'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  ChipGroup,
  DataTable,
  Dialog,
  Heading,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { durationLabel, flatLabel, personName } from '@/lib/display';
import {
  filterSlots,
  guestErrors,
  SLOT_TYPES,
  slotTypeLabel,
  type SlotStateFilter,
  type SlotTypeFilter,
} from '@/lib/parking';

interface ParkingSlot {
  id: string;
  slotNumber: string;
  type: string;
  isOccupied: boolean;
  // As GET /parking/slots returns it: the allotted resident, and their active
  // vehicles' plates (joined).
  vehicleNo?: string | null;
  assignedResident?: {
    id: string;
    name: string | null;
    flat: { block: string; number: string } | null;
  } | null;
}

/** Visitor bays only. */
interface ParkingAvailability {
  total: number;
  occupied: number;
  available: number;
}

interface GuestVehicle {
  id: string;
  vehiclePlate: string;
  visitorName: string | null;
  flatLabel: string | null;
  slot: { slotNumber: string } | null;
  entryAt: string;
  durationMinutes: number;
}

const GUEST_KEYS = [['parking-slots'], ['parking-availability'], ['parking-guest-log']];

/**
 * Guest vehicles on site. Logging a guest used to write nothing anyone could
 * see; occupancy has a lifecycle, so the gate can mark one departed and free
 * the bay.
 */
function GuestsOnSite() {
  const qc = useQueryClient();
  const { data: guests = [] } = useQuery({
    queryKey: ['parking-guest-log'],
    queryFn: () => api.get<GuestVehicle[]>('/parking/admin/guest?active=true'),
    refetchInterval: 60_000,
  });

  const depart = useMutation({
    mutationFn: (id: string) => api.patch(`/parking/admin/guest/${id}/exit`, {}),
    onSuccess: () => {
      for (const queryKey of GUEST_KEYS) void qc.invalidateQueries({ queryKey });
      toast.success('Marked as gone. The bay is free again.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  if (!guests.length) return null;

  const columns: DataColumn<GuestVehicle>[] = [
    { key: 'plate', header: 'Vehicle', cell: (g) => g.vehiclePlate },
    { key: 'visitor', header: 'Visitor', cell: (g) => g.visitorName ?? '—' },
    { key: 'flat', header: 'Visiting', cell: (g) => g.flatLabel ?? '—' },
    { key: 'bay', header: 'Bay', cell: (g) => g.slot?.slotNumber ?? 'None free' },
    { key: 'for', header: 'Parked for', cell: (g) => durationLabel(g.durationMinutes) },
    {
      key: 'action',
      header: 'Actions',
      hideHeader: true,
      cell: (g) => (
        <Button
          size="sm"
          tone="outline"
          loading={depart.isPending && depart.variables === g.id}
          disabled={depart.isPending}
          accessibilityLabel={`Mark ${g.vehiclePlate} as gone`}
          onPress={() => depart.mutate(g.id)}
        >
          Mark as gone
        </Button>
      ),
    },
  ];

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <Heading level={2}>Guest vehicles on site ({guests.length})</Heading>
      <DataTable
        caption="Guest vehicles on site"
        density="compact"
        columns={columns}
        rows={guests}
        rowKey={(g) => g.id}
      />
    </Card>
  );
}

function LogGuestDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ vehiclePlate: '', visitorName: '', flatLabel: '', notes: '' });
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const errors = guestErrors(form);

  const log = useMutation({
    // `/parking/admin/guest` is the gate-side endpoint; `/parking/guest` is
    // resident-only and 403'd for every admin.
    mutationFn: () =>
      api.post<{ slot: { slotNumber: string } | null }>('/parking/admin/guest', {
        vehiclePlate: form.vehiclePlate.trim(),
        visitorName: form.visitorName.trim() || undefined,
        flatLabel: form.flatLabel.trim() || undefined,
        notes: form.notes.trim() || undefined,
      }),
    onSuccess: (res) => {
      for (const queryKey of GUEST_KEYS) void qc.invalidateQueries({ queryKey });
      toast.success(
        res?.slot?.slotNumber
          ? `Logged. Park in bay ${res.slot.slotNumber}.`
          : 'Logged. No visitor bay was free, so none was given.',
      );
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not logged. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Log a guest vehicle"
      description="A free visitor bay is given if there is one."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={log.isPending}
            onPress={() => {
              setTried(true);
              if (!errors.vehiclePlate) log.mutate();
            }}
          >
            Log vehicle
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Number plate"
          value={form.vehiclePlate}
          onChangeText={(v) => set('vehiclePlate', v.toUpperCase())}
          placeholder="MH01AB1234"
          error={tried ? errors.vehiclePlate : undefined}
        />
        <TextField
          label="Visitor’s name (optional)"
          value={form.visitorName}
          onChangeText={(v) => set('visitorName', v)}
        />
        <TextField
          label="Visiting flat (optional)"
          value={form.flatLabel}
          onChangeText={(v) => set('flatLabel', v)}
          placeholder="A-402"
        />
        <TextField
          label="Notes (optional)"
          value={form.notes}
          onChangeText={(v) => set('notes', v)}
        />
      </div>
    </Dialog>
  );
}

const SLOT_COLUMNS: DataColumn<ParkingSlot>[] = [
  { key: 'bay', header: 'Bay', cell: (s) => s.slotNumber },
  { key: 'type', header: 'Kind', cell: (s) => slotTypeLabel(s.type) },
  {
    key: 'resident',
    header: 'Allotted to',
    cell: (s) =>
      s.assignedResident ? (
        <div className="flex flex-col">
          <Text>{personName(s.assignedResident)}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(s.assignedResident.flat)}
          </Text>
        </div>
      ) : (
        '—'
      ),
  },
  { key: 'vehicles', header: 'Vehicles', cell: (s) => s.vehicleNo || '—' },
  {
    key: 'state',
    header: 'Now',
    cell: (s) =>
      s.isOccupied ? (
        <StatusChip tone="warning">Taken</StatusChip>
      ) : (
        <StatusChip tone="success">Free</StatusChip>
      ),
  },
];

export default function ParkingPage() {
  const [logging, setLogging] = useState(false);
  const [type, setType] = useState<SlotTypeFilter>('ALL');
  const [state, setState] = useState<SlotStateFilter>('ALL');

  const query = useQuery({
    queryKey: ['parking-slots'],
    queryFn: () => api.get<ParkingSlot[]>('/parking/slots'),
  });
  const { data: availability } = useQuery({
    queryKey: ['parking-availability'],
    queryFn: () => api.get<ParkingAvailability>('/parking/availability'),
  });
  const rows = filterSlots(query.data ?? [], type, state);
  const filtered = type !== 'ALL' || state !== 'ALL';

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Parking"
        description="The society’s bays, and guests parked now."
        actions={
          <Button icon={<Plus />} onPress={() => setLogging(true)}>
            Log a guest vehicle
          </Button>
        }
      />

      {availability ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Visitor bays" value={availability.total} />
          <Stat label="Taken" value={availability.occupied} />
          <Stat label="Free" value={availability.available} />
        </div>
      ) : null}

      <GuestsOnSite />

      <div className="flex flex-wrap gap-6">
        <div className="flex flex-col gap-2">
          <Text variant="label">Kind of bay</Text>
          <ChipGroup<SlotTypeFilter>
            accessibilityLabel="Kind of bay"
            value={[type]}
            onChange={(v) => setType(v[0] ?? 'ALL')}
            options={(['ALL', ...SLOT_TYPES] as SlotTypeFilter[]).map((t) => ({
              value: t,
              label: t === 'ALL' ? 'All' : slotTypeLabel(t),
            }))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Text variant="label">Now</Text>
          <ChipGroup<SlotStateFilter>
            accessibilityLabel="Free or taken"
            value={[state]}
            onChange={(v) => setState(v[0] ?? 'ALL')}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'FREE', label: 'Free' },
              { value: 'TAKEN', label: 'Taken' },
            ]}
          />
        </div>
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Car aria-hidden="true" />,
          title: filtered ? 'No bays match' : 'No parking bays yet',
          body: filtered
            ? 'Choose other filters.'
            : 'Bays set up for the society will appear here.',
          ...(filtered
            ? {
                action: {
                  label: 'Clear filters',
                  onPress: () => {
                    setType('ALL');
                    setState('ALL');
                  },
                },
              }
            : {}),
        }}
      >
        <DataTable
          caption="Parking bays"
          density="compact"
          columns={SLOT_COLUMNS}
          rows={rows}
          rowKey={(s) => s.id}
        />
      </AsyncState>

      {logging ? <LogGuestDialog onClose={() => setLogging(false)} /> : null}
    </div>
  );
}
