'use client';

import { useQuery } from '@tanstack/react-query';
import { Calendar, Download } from 'lucide-react';
import { useState } from 'react';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/display';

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

const STATUS_META: Record<string, { label: string; color: string }> = {
  SCHEDULED: { label: 'Scheduled', color: 'bg-blue-100 text-blue-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-red-100 text-red-700' },
  NO_SHOW: { label: 'No Show', color: 'bg-amber-100 text-amber-700' },
};

function exportCSV(rows: Appointment[]) {
  const headers = ['Resident', 'Flat', 'Doctor', 'Date', 'Slot', 'Status'];
  const data = rows.map((r) => [
    r.residentName,
    r.flat,
    r.doctorName,
    new Date(r.date).toLocaleDateString('en-IN'),
    r.slot,
    r.status,
  ]);
  const csv = [headers, ...data].map((r) => r.join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'appointments.csv';
  a.click();
}

export default function AppointmentsPage() {
  const [dateFilter, setDateFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: doctors } = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<Doctor[]>('/medical/staff'),
  });

  const {
    data: appointments,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['all-appointments', dateFilter, doctorFilter, statusFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (dateFilter) p.set('date', dateFilter);
      if (doctorFilter) p.set('doctorId', doctorFilter);
      if (statusFilter) p.set('status', statusFilter);
      return api.get<Appointment[]>(`/medical/admin/medical/appointments?${p.toString()}`);
    },
  });

  // TODO: backend has no admin appointment-status mutation; status is driven by
  // /medical/appointments/:id/{cancel,complete} from the resident/doctor sides.
  // Surface as read-only here until an admin endpoint exists.

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Appointments</h1>
          <p className="mt-1 text-sm text-gray-500">
            {plural(appointments?.length ?? 0, 'appointment')}
          </p>
        </div>
        <button
          onClick={() => appointments && exportCSV(appointments)}
          disabled={!appointments?.length}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
        />
        <select
          value={doctorFilter}
          onChange={(e) => setDoctorFilter(e.target.value)}
          className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
        >
          <option value="">All Doctors</option>
          {doctors?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Appointments couldn't be loaded. Your data is safe — please try again."
          />
        ) : !appointments?.length ? (
          <div className="py-16 text-center">
            <Calendar className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No appointments found</p>
            <p className="mt-1 text-sm text-gray-400">
              Try clearing filters or pick a different date.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                {['Resident', 'Flat', 'Doctor', 'Date', 'Slot', 'Status'].map((h) => (
                  <th
                    key={h}
                    className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {appointments.map((appt) => {
                const meta = STATUS_META[appt.status] ?? STATUS_META.SCHEDULED;
                return (
                  <tr key={appt.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900">{appt.residentName}</td>
                    <td className="px-5 py-3 text-gray-600">{appt.flat}</td>
                    <td className="px-5 py-3 text-gray-600">{appt.doctorName}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {new Date(appt.date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{appt.slot}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                      >
                        {meta.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
