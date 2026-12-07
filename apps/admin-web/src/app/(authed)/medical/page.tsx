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
  ChipGroup,
  DataTable,
  DateField,
  Dialog,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  StatusChip,
  Tabs,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { dayLabel, plural } from '@/lib/display';
import { appointmentCounts, appointmentStatusView } from '@/lib/medical-admin';
import { sosStatusView } from '@/lib/sos';

type ActiveTab = 'doctors' | 'appointments' | 'sos';

interface Doctor {
  id: string;
  name: string;
  designation: string;
  availableDays: string[];
  isAvailable: boolean;
}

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

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const defaultDoctorForm = {
  name: '',
  designation: '',
  availableDays: [] as string[],
};

/** The appointment filter's "every doctor"; a Select needs a value for it. */
const ALL_DOCTORS = 'ALL';

const TABLE_LOADING = (
  <div className="flex flex-col gap-3">
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} height={56} />
    ))}
  </div>
);

function DoctorDialog({
  editing,
  form,
  setForm,
  saving,
  onSave,
  onClose,
}: {
  editing: Doctor | null;
  form: typeof defaultDoctorForm;
  setForm: (update: (f: typeof defaultDoctorForm) => typeof defaultDoctorForm) => void;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const [tried, setTried] = useState(false);
  const errors = {
    name: form.name.trim() ? undefined : 'Enter the doctor’s name.',
    designation: form.designation.trim() ? undefined : 'Enter what they practise, like Physician.',
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Add a doctor'}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={saving}
            onPress={() => {
              setTried(true);
              if (!errors.name && !errors.designation) onSave();
            }}
          >
            {editing ? 'Save changes' : 'Add doctor'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name"
          value={form.name}
          onChangeText={(name) => setForm((f) => ({ ...f, name }))}
          placeholder="Dr Meera Iyer"
          error={tried ? errors.name : undefined}
        />
        <TextField
          label="Designation"
          value={form.designation}
          onChangeText={(designation) => setForm((f) => ({ ...f, designation }))}
          placeholder="Physician"
          error={tried ? errors.designation : undefined}
        />
        <div className="flex flex-col gap-2">
          <Text variant="label">Days available</Text>
          <ChipGroup
            multiple
            accessibilityLabel="Days available"
            value={form.availableDays}
            onChange={(availableDays) => setForm((f) => ({ ...f, availableDays }))}
            options={DAYS.map((d) => ({ value: d, label: d }))}
          />
        </div>
      </div>
    </Dialog>
  );
}

export default function MedicalPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ActiveTab>('doctors');
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [doctorForm, setDoctorForm] = useState(defaultDoctorForm);
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptDoctorFilter, setApptDoctorFilter] = useState(ALL_DOCTORS);

  const doctorsQuery = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<Doctor[]>('/medical/staff'),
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

  function closeDoctorForm() {
    setShowDoctorModal(false);
    setEditingDoctor(null);
    setDoctorForm(defaultDoctorForm);
  }

  const addDoctorMutation = useMutation({
    mutationFn: () =>
      api.post('/medical/admin/medical/staff', {
        name: doctorForm.name.trim(),
        designation: doctorForm.designation.trim(),
        availableDays: doctorForm.availableDays,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      closeDoctorForm();
      toast.success('Doctor added');
    },
    onError: (err: Error) => toast.error(err.message || 'Doctor not added. Please try again.'),
  });

  const updateDoctorMutation = useMutation({
    // `availableDays` is not a column — it lives inside the `schedule` JSON.
    // The API used to pass this body straight to Prisma, which threw
    // "Unknown argument `availableDays`" and made every edit fail.
    mutationFn: (id: string) =>
      api.patch(`/medical/admin/medical/staff/${id}`, {
        name: doctorForm.name.trim(),
        designation: doctorForm.designation.trim(),
        availableDays: doctorForm.availableDays,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      closeDoctorForm();
      toast.success('Doctor updated');
    },
    onError: (err: Error) => toast.error(err.message || 'Changes not saved. Please try again.'),
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/medical/admin/medical/staff/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success('Doctor deactivated');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deactivated. Please try again.'),
  });

  function openAddModal() {
    setEditingDoctor(null);
    setDoctorForm(defaultDoctorForm);
    setShowDoctorModal(true);
  }

  function openEditModal(doc: Doctor) {
    setEditingDoctor(doc);
    setDoctorForm({
      name: doc.name,
      designation: doc.designation,
      availableDays: doc.availableDays,
    });
    setShowDoctorModal(true);
  }

  async function deactivateDoctor(doc: Doctor) {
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

  const doctorColumns: DataColumn<Doctor>[] = [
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
            onPress={() => openEditModal(d)}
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
    <div className="flex flex-col gap-6 p-6 lg:p-8">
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

      {showDoctorModal ? (
        <DoctorDialog
          editing={editingDoctor}
          form={doctorForm}
          setForm={setDoctorForm}
          saving={addDoctorMutation.isPending || updateDoctorMutation.isPending}
          onSave={() =>
            editingDoctor
              ? updateDoctorMutation.mutate(editingDoctor.id)
              : addDoctorMutation.mutate()
          }
          onClose={closeDoctorForm}
        />
      ) : null}
    </div>
  );
}
