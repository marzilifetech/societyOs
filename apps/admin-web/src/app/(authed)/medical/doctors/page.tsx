'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { DoctorFormDialog, type DoctorRecord } from '@/components/medical/DoctorFormDialog';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import { initials } from '@/lib/staff';

/** getDay() order: Sunday first. */
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DoctorsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  /** The doctor being edited; null to add one; undefined when the form is shut. */
  const [formFor, setFormFor] = useState<DoctorRecord | null | undefined>(undefined);

  const query = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<DoctorRecord[]>('/medical/staff'),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => api.delete(`/medical/admin/medical/staff/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success('Doctor deactivated');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deactivated. Please try again.'),
  });

  async function confirmDeactivate(doc: DoctorRecord) {
    const ok = await confirm({
      title: `Deactivate ${doc.name}?`,
      body: 'Residents will no longer be able to book them.',
      confirmLabel: 'Deactivate',
      destructive: true,
    });
    if (ok) deactivate.mutate(doc.id);
  }

  const today = WEEKDAY[new Date().getDay()];
  const doctors = query.data ?? [];

  const columns: DataColumn<DoctorRecord>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (d) => (
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-label text-foreground"
          >
            {initials(d.name)}
          </span>
          <div className="flex flex-col">
            <Text variant="bodyStrong">{d.name}</Text>
            <Text variant="caption" tone="muted">
              {d.designation}
            </Text>
          </div>
        </div>
      ),
    },
    { key: 'specialty', header: 'Specialty', cell: (d) => d.specialty || d.designation },
    {
      key: 'today',
      header: 'Today',
      cell: (d) =>
        d.availableDays.includes(today) ? (
          <StatusChip tone="success">Available today</StatusChip>
        ) : (
          <StatusChip tone="neutral">Not today</StatusChip>
        ),
    },
    {
      key: 'appointments',
      header: 'Appointments',
      numeric: true,
      cell: (d) => d.appointmentCount ?? 0,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (d) => (
        <StatusChip tone={d.isAvailable ? 'success' : 'danger'}>
          {d.isAvailable ? 'Active' : 'Inactive'}
        </StatusChip>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (d) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" tone="outline" asChild>
            <Link href={`/medical/doctors/${d.id}`} aria-label={`View ${d.name}`}>
              View
            </Link>
          </Button>
          <Button
            size="sm"
            tone="ghost"
            accessibilityLabel={`Edit ${d.name}`}
            onPress={() => setFormFor(d)}
          >
            Edit
          </Button>
          <Button
            size="sm"
            tone="destructive"
            loading={deactivate.isPending && deactivate.variables === d.id}
            accessibilityLabel={`Deactivate ${d.name}`}
            onPress={() => void confirmDeactivate(d)}
          >
            Deactivate
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Doctors"
        description={
          query.data
            ? `${plural(doctors.length, 'doctor')} on the panel`
            : 'The doctors residents can book.'
        }
        actions={
          <Button icon={<Plus />} onPress={() => setFormFor(null)}>
            Add a doctor
          </Button>
        }
      />
      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Stethoscope aria-hidden="true" />,
          title: 'No doctors yet',
          body: 'Add the doctors residents can book.',
          action: { label: 'Add a doctor', onPress: () => setFormFor(null) },
        }}
      >
        <DataTable
          caption="Doctors"
          density="compact"
          columns={columns}
          rows={doctors}
          rowKey={(d) => d.id}
        />
      </AsyncState>
      {formFor !== undefined ? (
        <DoctorFormDialog doctor={formFor} onClose={() => setFormFor(undefined)} />
      ) : null}
    </div>
  );
}
