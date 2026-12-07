'use client';

import { useQuery } from '@tanstack/react-query';
import { Calendar, Download } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  DateField,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { saveCsv, toCsv } from '@/lib/csv';
import { dayLabel, plural } from '@/lib/display';
import { appointmentStatusView } from '@/lib/medical-admin';

interface Doctor {
  id: string;
  name: string;
}

interface Appointment {
  id: string;
  residentName: string;
  flat: string;
  doctorName: string;
  date: string;
  slot: string;
  status: string;
}

/** A Select needs a value for "any"; the API takes no parameter for it. */
const ANY = 'ANY';

const STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

function exportCsv(rows: Appointment[]) {
  saveCsv(
    toCsv([
      ['Resident', 'Flat', 'Doctor', 'Date', 'Time', 'Status'],
      ...rows.map((r) => [
        r.residentName,
        r.flat,
        r.doctorName,
        dayLabel(r.date),
        r.slot,
        appointmentStatusView(r.status).label,
      ]),
    ]),
    'appointments.csv',
  );
}

const COLUMNS: DataColumn<Appointment>[] = [
  { key: 'resident', header: 'Resident', cell: (a) => a.residentName },
  { key: 'flat', header: 'Flat', cell: (a) => a.flat },
  { key: 'doctor', header: 'Doctor', cell: (a) => a.doctorName },
  { key: 'date', header: 'Date', cell: (a) => dayLabel(a.date) },
  { key: 'slot', header: 'Time', cell: (a) => a.slot },
  {
    key: 'status',
    header: 'Status',
    cell: (a) => {
      // An unknown status reads as itself; the old page called it Scheduled.
      const view = appointmentStatusView(a.status);
      return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
    },
  },
];

export default function AppointmentsPage() {
  const [date, setDate] = useState('');
  const [doctorId, setDoctorId] = useState(ANY);
  const [status, setStatus] = useState(ANY);
  const filtered = Boolean(date) || doctorId !== ANY || status !== ANY;

  const { data: doctors = [] } = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<Doctor[]>('/medical/staff'),
  });

  const query = useQuery({
    queryKey: ['all-appointments', date, doctorId, status],
    queryFn: () => {
      const p = new URLSearchParams();
      if (date) p.set('date', date);
      if (doctorId !== ANY) p.set('doctorId', doctorId);
      if (status !== ANY) p.set('status', status);
      return api.get<Appointment[]>(`/medical/admin/medical/appointments?${p.toString()}`);
    },
  });
  const appointments = query.data ?? [];

  // Read-only: the backend has no admin appointment-status mutation; status
  // moves through /medical/appointments/:id/{cancel,complete} from the
  // resident and doctor sides.

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Appointments"
        description={
          query.data ? plural(appointments.length, 'appointment') : 'What residents have booked.'
        }
        actions={
          <Button
            tone="outline"
            icon={<Download />}
            disabled={!appointments.length}
            onPress={() => exportCsv(appointments)}
          >
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <DateField label="Date" value={date} onChangeText={setDate} />
        <Select
          className="min-w-56"
          label="Doctor"
          value={doctorId}
          onChange={setDoctorId}
          options={[
            { value: ANY, label: 'Every doctor' },
            ...doctors.map((d) => ({ value: d.id, label: d.name })),
          ]}
        />
        <Select
          className="min-w-48"
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: ANY, label: 'Any status' },
            ...STATUSES.map((s) => ({ value: s, label: appointmentStatusView(s).label })),
          ]}
        />
        {filtered ? (
          <Button
            tone="ghost"
            onPress={() => {
              setDate('');
              setDoctorId(ANY);
              setStatus(ANY);
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Calendar aria-hidden="true" />,
          title: filtered ? 'No appointments match' : 'No appointments yet',
          body: filtered
            ? 'Clear the filters or choose another date.'
            : 'Appointments residents book will appear here.',
        }}
      >
        <DataTable
          caption="Appointments"
          density="compact"
          columns={COLUMNS}
          rows={appointments}
          rowKey={(a) => a.id}
        />
      </AsyncState>
    </div>
  );
}
