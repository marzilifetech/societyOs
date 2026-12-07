'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Plus, Siren, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatWhen, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  DataTable,
  DateField,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  StatusChip,
  Tabs,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { DoctorFormDialog, type DoctorRecord } from '@/components/medical/DoctorFormDialog';
import { api } from '@/lib/api';
import { dayLabel, plural } from '@/lib/display';
import { appointmentCounts, appointmentStatusView } from '@/lib/medical-admin';
import { sosStatusView } from '@/lib/sos';

type ActiveTab = 'doctors' | 'appointments' | 'sos';

interface Appointment {
  id: string;
  residentName: string;
  flat: string;
  doctorId: string;
  doctorName: string;
  date: string;
  slot: string;
  status: string;
}

interface SosLog {
  id: string;
  residentName: string;
  flat: string;
  alertTime: string;
  /** Server-derived booleans; the table renders these directly. */
  acknowledged: boolean;
  resolved: boolean;
  acknowledgedBy?: string | null;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
}

/** The appointment filter's "every doctor"; a Select needs a value for it. */
const ALL_DOCTORS = 'ALL';

const TABLE_LOADING = (
  <div className="flex flex-col gap-3">
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} height={56} />
    ))}
  </div>
);

export default function MedicalPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ActiveTab>('doctors');
  /** The doctor being edited; null to add one; undefined when the form is shut. */
  const [doctorForm, setDoctorForm] = useState<DoctorRecord | null | undefined>(undefined);
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptDoctorFilter, setApptDoctorFilter] = useState(ALL_DOCTORS);

  const doctorsQuery = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<DoctorRecord[]>('/medical/staff'),
  });

  const apptQuery = useQuery({
    queryKey: ['medical-appointments', apptDateFilter, apptDoctorFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (apptDateFilter) params.set('date', apptDateFilter);
      if (apptDoctorFilter !== ALL_DOCTORS) params.set('doctorId', apptDoctorFilter);
      return api.get<Appointment[]>(`/medical/admin/medical/appointments?${params.toString()}`);
    },
    enabled: activeTab === 'appointments',
  });

  /**
   * SOS alert log.
   *
   * Two things kept this looking empty. The `.catch()` swallowed any real
   * failure and silently substituted `/sos/active`, which returns raw SosAlert
   * rows with none of the fields this table reads (no residentName, no flat, no
   * alertTime) — so a failure rendered as blank rows rather than an error. And
   * with no polling, an alert raised while the tab was open never appeared.
   */
  const sosQuery = useQuery({
    queryKey: ['sos-log'],
    queryFn: () => api.get<SosLog[]>('/medical/admin/sos/log'),
    enabled: activeTab === 'sos',
    refetchInterval: activeTab === 'sos' ? 20_000 : false,
    staleTime: 10_000,
  });

  /** Active alerts drive the banner, so they surface on every Medical tab. */
  const { data: activeSos = [] } = useQuery({
    queryKey: ['sos-log-active'],
    queryFn: () =>
      api
        .get<SosLog[]>('/medical/admin/sos/log')
        .then((rows) => rows.filter((r) => r.status === 'ACTIVE')),
    refetchInterval: 20_000,
    staleTime: 10_000,
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/medical/admin/medical/staff/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success('Doctor deactivated');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deactivated. Please try again.'),
  });

  const openAddModal = () => setDoctorForm(null);

  async function deactivateDoctor(doc: DoctorRecord) {
    const ok = await confirm({
      title: `Deactivate ${doc.name}?`,
      body: 'Residents will no longer be able to book them.',
      confirmLabel: 'Deactivate',
      destructive: true,
    });
    if (ok) toggleAvailabilityMutation.mutate(doc.id);
  }

  const doctors = doctorsQuery.data ?? [];
  const appointments = apptQuery.data ?? [];
  const counts = appointmentCounts(appointments);

  const doctorColumns: DataColumn<DoctorRecord>[] = [
    { key: 'name', header: 'Name', cell: (d) => d.name },
    { key: 'designation', header: 'Designation', cell: (d) => d.designation },
    {
      key: 'days',
      header: 'Days available',
      cell: (d) => (d.availableDays.length ? d.availableDays.join(', ') : '—'),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (d) => (
        <StatusChip tone={d.isAvailable ? 'success' : 'neutral'}>
          {d.isAvailable ? 'Available' : 'Not available'}
        </StatusChip>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (d) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            tone="ghost"
            accessibilityLabel={`Edit ${d.name}`}
            onPress={() => setDoctorForm(d)}
          >
            Edit
          </Button>
          <Button
            size="sm"
            tone="destructive"
            loading={
              toggleAvailabilityMutation.isPending && toggleAvailabilityMutation.variables === d.id
            }
            accessibilityLabel={`Deactivate ${d.name}`}
            onPress={() => void deactivateDoctor(d)}
          >
            Deactivate
          </Button>
        </div>
      ),
    },
  ];

  const apptColumns: DataColumn<Appointment>[] = [
    { key: 'resident', header: 'Resident', cell: (a) => a.residentName },
    { key: 'flat', header: 'Flat', cell: (a) => a.flat },
    { key: 'doctor', header: 'Doctor', cell: (a) => a.doctorName },
    { key: 'date', header: 'Date', cell: (a) => dayLabel(a.date) },
    { key: 'slot', header: 'Time', cell: (a) => a.slot },
    {
      key: 'status',
      header: 'Status',
      cell: (a) => {
        const view = appointmentStatusView(a.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
  ];

  const sosColumns: DataColumn<SosLog>[] = [
    { key: 'resident', header: 'Resident', cell: (l) => l.residentName },
    { key: 'flat', header: 'Flat', cell: (l) => l.flat },
    { key: 'time', header: 'Raised', cell: (l) => formatWhen(new Date(l.alertTime)) },
    {
      key: 'responded',
      header: 'Responded',
      cell: (l) => (l.acknowledged ? (l.acknowledgedBy ?? 'Yes') : 'No'),
    },
    { key: 'resolved', header: 'Resolved', cell: (l) => (l.resolved ? 'Yes' : 'No') },
    {
      key: 'status',
      header: 'Status',
      cell: (l) => {
        const view = sosStatusView(l.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
  ];

  const doctorsTab = (
    <AsyncState
      state={resolveAsyncState(doctorsQuery)}
      loading={TABLE_LOADING}
      onRetry={() => void doctorsQuery.refetch()}
      empty={{
        icon: <Stethoscope aria-hidden="true" />,
        title: 'No doctors yet',
        body: 'Add the doctors residents can book.',
        action: { label: 'Add a doctor', onPress: openAddModal },
      }}
    >
      <DataTable
        caption="Doctors"
        density="compact"
        columns={doctorColumns}
        rows={doctors}
        rowKey={(d) => d.id}
      />
    </AsyncState>
  );

  const appointmentsTab = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <DateField label="Date" value={apptDateFilter} onChangeText={setApptDateFilter} />
        <Select
          className="min-w-56"
          label="Doctor"
          value={apptDoctorFilter}
          onChange={setApptDoctorFilter}
          options={[
            { value: ALL_DOCTORS, label: 'Every doctor' },
            ...doctors.map((d) => ({ value: d.id, label: d.name })),
          ]}
        />
        {apptDateFilter || apptDoctorFilter !== ALL_DOCTORS ? (
          <Button
            tone="ghost"
            onPress={() => {
              setApptDateFilter('');
              setApptDoctorFilter(ALL_DOCTORS);
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>
      {appointments.length ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Shown" value={counts.shown} hint={plural(counts.shown, 'appointment')} />
          <Stat label="Completed" value={counts.completed} />
          <Stat label="Still to come" value={counts.upcoming} />
        </div>
      ) : null}
      <AsyncState
        state={resolveAsyncState(apptQuery)}
        loading={TABLE_LOADING}
        onRetry={() => void apptQuery.refetch()}
        empty={{
          icon: <Calendar aria-hidden="true" />,
          title: 'No appointments',
          body: 'Try another date or doctor.',
        }}
      >
        <DataTable
          caption="Appointments"
          density="compact"
          columns={apptColumns}
          rows={appointments}
          rowKey={(a) => a.id}
        />
      </AsyncState>
    </div>
  );

  const sosTab = (
    <AsyncState
      state={resolveAsyncState(sosQuery)}
      loading={TABLE_LOADING}
      onRetry={() => void sosQuery.refetch()}
      empty={{
        icon: <Siren aria-hidden="true" />,
        title: 'No SOS alerts',
        body: 'Emergency alerts residents raise will appear here.',
      }}
    >
      <DataTable
        caption="SOS alerts"
        density="compact"
        columns={sosColumns}
        rows={sosQuery.data ?? []}
        rowKey={(l) => l.id}
      />
    </AsyncState>
  );

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      {/* An active medical SOS is the most urgent thing on this screen; it must
          not be hidden behind a tab the operator has to know to open. */}
      {activeSos.length > 0 ? (
        <Banner
          tone="danger"
          title={`${plural(activeSos.length, 'SOS alert')} waiting for a response`}
          body={
            activeSos
              .slice(0, 2)
              .map((a) => `${a.residentName} (${a.flat})`)
              .join(', ') + (activeSos.length > 2 ? ` and ${activeSos.length - 2} more` : '')
          }
          action={{ label: 'See the SOS log', onPress: () => setActiveTab('sos') }}
        />
      ) : null}

      <PageHeader
        title="Medical"
        description="Doctors on the panel, the appointments residents book, and medical SOS alerts."
        actions={
          <Button icon={<Plus />} onPress={openAddModal}>
            Add a doctor
          </Button>
        }
      />

      <Tabs<ActiveTab>
        accessibilityLabel="Medical"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { value: 'doctors', label: 'Doctors', content: doctorsTab },
          { value: 'appointments', label: 'Appointments', content: appointmentsTab },
          {
            value: 'sos',
            label: activeSos.length ? `SOS log (${activeSos.length})` : 'SOS log',
            content: sosTab,
          },
        ]}
      />

      {doctorForm !== undefined ? (
        <DoctorFormDialog doctor={doctorForm} onClose={() => setDoctorForm(undefined)} />
      ) : null}
    </div>
  );
}
