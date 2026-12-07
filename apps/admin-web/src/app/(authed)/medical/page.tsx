'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Stethoscope, Calendar, Siren } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { humanizeEnum } from '@/lib/display';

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

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-red-100 text-red-700',
  ACKNOWLEDGED: 'bg-amber-100 text-amber-700',
  RESOLVED: 'bg-green-100 text-green-700',
};

const APPT_STATUS_BADGE: Record<string, string> = {
  SCHEDULED: 'bg-blue-100 text-blue-700',
  COMPLETED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-gray-100 text-gray-500',
};

export default function MedicalPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ActiveTab>('doctors');
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [doctorForm, setDoctorForm] = useState(defaultDoctorForm);
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptDoctorFilter, setApptDoctorFilter] = useState('');

  const {
    data: doctors,
    isLoading: doctorsLoading,
    isError: doctorsError,
    refetch: refetchDoctors,
  } = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<Doctor[]>('/medical/staff'),
  });

  const {
    data: appointments,
    isLoading: apptLoading,
    isError: apptError,
    refetch: refetchAppt,
  } = useQuery({
    queryKey: ['medical-appointments', apptDateFilter, apptDoctorFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (apptDateFilter) params.set('date', apptDateFilter);
      if (apptDoctorFilter) params.set('doctorId', apptDoctorFilter);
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
  const {
    data: sosLog,
    isLoading: sosLoading,
    isError: sosError,
    refetch: refetchSos,
  } = useQuery({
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

  const addDoctorMutation = useMutation({
    mutationFn: () =>
      api.post('/medical/admin/medical/staff', {
        name: doctorForm.name.trim(),
        designation: doctorForm.designation.trim(),
        availableDays: doctorForm.availableDays,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical-staff'] });
      setShowDoctorModal(false);
      setDoctorForm(defaultDoctorForm);
      toast.success('Doctor added');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to add doctor'),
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
      qc.invalidateQueries({ queryKey: ['medical-staff'] });
      setShowDoctorModal(false);
      setEditingDoctor(null);
      setDoctorForm(defaultDoctorForm);
      toast.success('Doctor updated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to update doctor'),
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/medical/admin/medical/staff/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success('Doctor deactivated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to deactivate'),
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

  function toggleDay(day: string) {
    setDoctorForm((f) => ({
      ...f,
      availableDays: f.availableDays.includes(day)
        ? f.availableDays.filter((d) => d !== day)
        : [...f.availableDays, day],
    }));
  }

  const TABS: { key: ActiveTab; label: string }[] = [
    { key: 'doctors', label: 'Doctors' },
    { key: 'appointments', label: 'Appointments' },
    { key: 'sos', label: activeSos.length ? `SOS Log (${activeSos.length})` : 'SOS Log' },
  ];

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      {/* An active medical SOS is the most urgent thing on this screen; it must
          not be hidden behind a tab the operator has to know to open. */}
      {activeSos.length > 0 && (
        <div className="mb-5 flex items-center justify-between rounded-2xl bg-red-500 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <Siren className="h-6 w-6 animate-pulse" />
            <div>
              <p className="font-bold">
                {activeSos.length} active SOS alert{activeSos.length > 1 ? 's' : ''}
              </p>
              <p className="text-sm text-red-100">
                {activeSos
                  .slice(0, 2)
                  .map((a) => `${a.residentName} (${a.flat})`)
                  .join(', ')}
                {activeSos.length > 2 ? ` +${activeSos.length - 2} more` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('sos')}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
          >
            View log
          </button>
        </div>
      )}

      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Medical</h1>
        {activeTab === 'doctors' && (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
          >
            <Plus className="h-5 w-5" />
            Add Doctor
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-primary-500 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Doctors tab */}
      {activeTab === 'doctors' && (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
          {doctorsLoading ? (
            <div className="py-16 text-center text-gray-400">Loading…</div>
          ) : doctorsError ? (
            <ErrorState
              onRetry={refetchDoctors}
              message="Doctors couldn't be loaded. Your data is safe — please try again."
            />
          ) : !doctors?.length ? (
            <div className="py-16 text-center">
              <Stethoscope className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p className="font-medium text-gray-700">No doctors yet</p>
              <p className="mb-4 mt-1 text-sm text-gray-400">Add the first doctor to your panel.</p>
              <button
                onClick={openAddModal}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
              >
                <Plus className="h-5 w-5" />
                Add Doctor
              </button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500">
                  <th className="px-5 py-3 text-left font-medium">Name</th>
                  <th className="px-5 py-3 text-left font-medium">Designation</th>
                  <th className="px-5 py-3 text-left font-medium">Available Days</th>
                  <th className="px-5 py-3 text-left font-medium">Status</th>
                  <th className="px-5 py-3 text-left font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {doctors.map((doc) => (
                  <tr key={doc.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900">{doc.name}</td>
                    <td className="px-5 py-3 text-gray-600">{doc.designation}</td>
                    <td className="px-5 py-3 text-gray-600">{doc.availableDays.join(', ')}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-xs font-medium',
                          doc.isAvailable
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-500',
                        )}
                      >
                        {doc.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
                    </td>
                    <td className="flex gap-2 px-5 py-3">
                      <button
                        onClick={() => openEditModal(doc)}
                        className="rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-100"
                      >
                        Edit
                      </button>
                      <button
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Deactivate this doctor?',
                              confirmLabel: 'Deactivate',
                              destructive: true,
                            })
                          )
                            toggleAvailabilityMutation.mutate(doc.id);
                        }}
                        disabled={toggleAvailabilityMutation.isPending}
                        className="rounded-lg border border-amber-200 px-3 py-1 text-xs text-amber-600 hover:bg-amber-50 disabled:opacity-40"
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Appointments tab */}
      {activeTab === 'appointments' && (
        <div>
          {appointments && appointments.length > 0 && (
            <div className="mb-5 flex gap-3">
              {[
                {
                  label: 'Total Today',
                  value: appointments.length,
                  color: 'bg-primary-50 text-primary-700',
                },
                {
                  label: 'Completed',
                  value: appointments.filter((a) => a.status === 'COMPLETED').length,
                  color: 'bg-green-50 text-green-700',
                },
                {
                  label: 'Pending',
                  value: appointments.filter((a) => a.status === 'SCHEDULED').length,
                  color: 'bg-blue-50 text-blue-700',
                },
              ].map((badge) => (
                <div
                  key={badge.label}
                  className={cn(
                    'flex min-w-[100px] flex-col items-center rounded-2xl px-5 py-3',
                    badge.color,
                  )}
                >
                  <span className="text-2xl font-bold">{badge.value}</span>
                  <span className="mt-0.5 text-xs font-medium">{badge.label}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mb-4 flex gap-3">
            <input
              type="date"
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
              value={apptDateFilter}
              onChange={(e) => setApptDateFilter(e.target.value)}
            />
            <select
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              value={apptDoctorFilter}
              onChange={(e) => setApptDoctorFilter(e.target.value)}
            >
              <option value="">All Doctors</option>
              {doctors?.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
            {apptLoading ? (
              <div className="py-16 text-center text-gray-400">Loading…</div>
            ) : apptError ? (
              <ErrorState
                onRetry={refetchAppt}
                message="Appointments couldn't be loaded. Your data is safe — please try again."
              />
            ) : !appointments?.length ? (
              <div className="py-16 text-center">
                <Calendar className="mx-auto mb-3 h-10 w-10 text-gray-300" />
                <p className="font-medium text-gray-700">No appointments yet</p>
                <p className="mt-1 text-sm text-gray-400">Try a different date or doctor filter.</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="px-5 py-3 text-left font-medium">Resident</th>
                    <th className="px-5 py-3 text-left font-medium">Flat</th>
                    <th className="px-5 py-3 text-left font-medium">Doctor</th>
                    <th className="px-5 py-3 text-left font-medium">Date</th>
                    <th className="px-5 py-3 text-left font-medium">Slot</th>
                    <th className="px-5 py-3 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 font-medium text-gray-900">{appt.residentName}</td>
                      <td className="px-5 py-3 text-gray-600">{appt.flat}</td>
                      <td className="px-5 py-3 text-gray-600">{appt.doctorName}</td>
                      <td className="px-5 py-3 text-gray-600">
                        {new Date(appt.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </td>
                      <td className="px-5 py-3 text-gray-600">{appt.slot}</td>
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-xs font-medium',
                            APPT_STATUS_BADGE[appt.status] ?? 'bg-gray-100 text-gray-500',
                          )}
                        >
                          {humanizeEnum(appt.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SOS Log tab */}
      {activeTab === 'sos' && (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
          {sosLoading ? (
            <div className="py-16 text-center text-gray-400">Loading…</div>
          ) : sosError ? (
            <ErrorState
              onRetry={refetchSos}
              message="SOS alerts couldn't be loaded. Your data is safe — please try again."
            />
          ) : !sosLog?.length ? (
            <div className="py-16 text-center">
              <Siren className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p className="font-medium text-gray-700">No SOS alerts</p>
              <p className="mt-1 text-sm text-gray-400">
                Recent emergency alerts will appear here.
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500">
                  <th className="px-5 py-3 text-left font-medium">Resident</th>
                  <th className="px-5 py-3 text-left font-medium">Flat</th>
                  <th className="px-5 py-3 text-left font-medium">Alert Time</th>
                  <th className="px-5 py-3 text-left font-medium">Acknowledged</th>
                  <th className="px-5 py-3 text-left font-medium">Resolved</th>
                  <th className="px-5 py-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sosLog.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900">{log.residentName}</td>
                    <td className="px-5 py-3 text-gray-600">{log.flat}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {new Date(log.alertTime).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          log.acknowledged
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-500',
                        )}
                      >
                        {log.acknowledged ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          log.resolved
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-500',
                        )}
                      >
                        {log.resolved ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-xs font-medium',
                          STATUS_BADGE[log.status] ?? 'bg-gray-100 text-gray-500',
                        )}
                      >
                        {humanizeEnum(log.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Doctor modal */}
      {showDoctorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-4 font-semibold text-gray-900">
              {editingDoctor ? 'Edit Doctor' : 'Add Doctor'}
            </h2>
            <div className="space-y-4">
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                placeholder="Name *"
                value={doctorForm.name}
                onChange={(e) => setDoctorForm((f) => ({ ...f, name: e.target.value }))}
              />
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                placeholder="Designation *"
                value={doctorForm.designation}
                onChange={(e) => setDoctorForm((f) => ({ ...f, designation: e.target.value }))}
              />
              <div>
                <p className="mb-2 text-sm text-gray-700">Available Days</p>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={cn(
                        'rounded-lg border px-3 py-1 text-sm font-medium transition-colors',
                        doctorForm.availableDays.includes(day)
                          ? 'border-primary-500 bg-primary-500 text-white'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50',
                      )}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => {
                  if (editingDoctor) {
                    updateDoctorMutation.mutate(editingDoctor.id);
                  } else {
                    addDoctorMutation.mutate();
                  }
                }}
                disabled={
                  !doctorForm.name ||
                  !doctorForm.designation ||
                  addDoctorMutation.isPending ||
                  updateDoctorMutation.isPending
                }
                className="flex-1 rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {addDoctorMutation.isPending || updateDoctorMutation.isPending ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => {
                  setShowDoctorModal(false);
                  setEditingDoctor(null);
                  setDoctorForm(defaultDoctorForm);
                }}
                className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
