'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  ArrowLeftRight,
  Ban,
  UserX,
  Plus,
  Trash2,
  Clock,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { useState, useEffect, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { uploadViaMedia } from '@/lib/media-upload';
import { PERMISSIONS } from '@/lib/permissions';
import { useAccess } from '@/lib/useAccess';

const SALARY_FIELDS = [
  { key: 'base', label: 'Basic (₹)' },
  { key: 'hra', label: 'HRA (₹)' },
  { key: 'da', label: 'DA (₹)' },
  { key: 'allowances', label: 'Allowances (₹)' },
] as const;

type SalaryKey = (typeof SALARY_FIELDS)[number]['key'];

const DOCUMENT_TYPES = [
  'AADHAR',
  'PAN',
  'PASSPORT',
  'DRIVING_LICENSE',
  'VOTER_ID',
  'POLICE_VERIFICATION',
  'INSURANCE',
  'OFFER_LETTER',
  'OTHER',
];

const DEPT_LABELS: Record<string, string> = {
  SECURITY: 'Security',
  HOUSEKEEPING: 'Housekeeping',
  MAINTENANCE: 'Maintenance',
  ADMIN: 'Admin',
  MEDICAL: 'Medical',
};

const DEPT_COLORS: Record<string, string> = {
  SECURITY: 'bg-blue-100 text-blue-700',
  HOUSEKEEPING: 'bg-purple-100 text-purple-700',
  MAINTENANCE: 'bg-orange-100 text-orange-700',
  ADMIN: 'bg-gray-100 text-gray-700',
  MEDICAL: 'bg-green-100 text-green-700',
};

function calcAge(dob: string): number | null {
  if (!dob) return null;
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return age >= 0 ? age : null;
}

type FamilyMember = { name: string; relation: string; phone: string };

export default function StaffDetailPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const params = useParams();
  const qc = useQueryClient();
  const staffId = params.id as string;
  // Mirror the server's checks so a role only sees what it can do. A Society
  // Manager has no deactivate or billing permission: the buttons used to 403
  // and the salary tab sat on "Loading…" forever.
  const { can, access } = useAccess();
  const canWrite = can(PERMISSIONS.STAFF_WRITE);
  const canDeactivate = can(PERMISSIONS.STAFF_DEACTIVATE);
  const canSeePay = can(PERMISSIONS.STAFF_READ, PERMISSIONS.BILLING_READ);
  const isSuperAdmin = !!access?.isSuperAdmin;
  const [tab, setTab] = useState<'overview' | 'documents' | 'salary' | 'family'>('overview');
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferForm, setTransferForm] = useState({ toSocietyId: '', reason: '' });
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [showDismiss, setShowDismiss] = useState(false);
  const [salaryForm, setSalaryForm] = useState<Record<SalaryKey, string>>({
    base: '',
    hra: '',
    da: '',
    allowances: '',
  });
  const [salaryEdited, setSalaryEdited] = useState(false);

  // Profile edit state
  const [editForm, setEditForm] = useState<{
    gender: string;
    dateOfBirth: string;
    department: string;
    designation: string;
    leavingDate: string;
  }>({ gender: '', dateOfBirth: '', department: '', designation: '', leavingDate: '' });
  const [profileEdited, setProfileEdited] = useState(false);

  // Document upload state
  const [showDocUpload, setShowDocUpload] = useState(false);
  const [docForm, setDocForm] = useState({ documentType: 'AADHAR', file: null as File | null });

  // Shift assignment — reads templates from /admin/society config; persists
  // via the shared PATCH /admin/staff/:id endpoint. Empty string === "no
  // shift" (backend coerces to null).
  const [shiftTemplateId, setShiftTemplateId] = useState<string>('');
  const [shiftEdited, setShiftEdited] = useState(false);

  // Family state
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [familyEdited, setFamilyEdited] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState({ name: '', phone: '', relation: '' });
  const [ecEdited, setEcEdited] = useState(false);

  const {
    data: staff,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['staff-detail', staffId],
    queryFn: () => api.get<any>(`/admin/staff/${staffId}`),
    enabled: !!staffId,
  });

  useEffect(() => {
    if (!staff) return;
    if (staff.salaryStructure && typeof staff.salaryStructure === 'object') {
      const ss = staff.salaryStructure as Record<string, any>;
      setSalaryForm({
        base: ss.base != null ? String(ss.base) : '',
        hra: ss.hra != null ? String(ss.hra) : '',
        da: ss.da != null ? String(ss.da) : '',
        allowances: ss.allowances != null ? String(ss.allowances) : '',
      });
    }
    setSalaryEdited(false);
    setEditForm({
      gender: staff.gender ?? '',
      dateOfBirth: staff.dateOfBirth ? staff.dateOfBirth.slice(0, 10) : '',
      department: staff.department ?? '',
      designation: staff.designation ?? '',
      leavingDate: staff.leavingDate ? staff.leavingDate.slice(0, 10) : '',
    });
    setProfileEdited(false);
    if (Array.isArray(staff.familyDetails)) {
      setFamilyMembers(staff.familyDetails as FamilyMember[]);
    }
    setFamilyEdited(false);
    const ec = (staff as any).emergencyContact;
    setEmergencyContact({
      name: ec?.name ?? '',
      phone: ec?.phone ?? '',
      relation: ec?.relation ?? '',
    });
    setEcEdited(false);
    setShiftTemplateId((staff as any).shiftTemplateId ?? '');
    setShiftEdited(false);
  }, [staff]);

  // Society shift templates — needed for the dropdown options. Cached briefly
  // since admins rarely tweak them mid-session; sharing the queryKey with the
  // Shift Timings page lets a save there invalidate this list too.
  const { data: society } = useQuery({
    queryKey: ['admin-society-shift-templates'],
    queryFn: () =>
      api.get<{
        config?: {
          shiftTemplates?: Array<{ id: string; name: string; startTime: string; endTime: string }>;
        };
      }>('/admin/society'),
    staleTime: 5 * 60_000,
  });
  const shiftTemplates = society?.config?.shiftTemplates ?? [];

  const updateShiftMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/staff/${staffId}`, {
        shiftTemplateId: shiftTemplateId || null,
      }),
    onSuccess: () => {
      setShiftEdited(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      toast.success('Shift updated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not update shift'),
  });

  const {
    data: documents,
    isError: documentsFailed,
    refetch: refetchDocuments,
  } = useQuery({
    queryKey: ['staff-documents', staffId],
    queryFn: () => api.get<any[]>(`/admin/staff/${staffId}/documents`),
    enabled: tab === 'documents' && !!staffId,
  });

  const {
    data: salarySlips,
    isError: salarySlipsFailed,
    refetch: refetchSalarySlips,
  } = useQuery({
    queryKey: ['staff-salary-slips', staffId],
    queryFn: () => api.get<any[]>(`/admin/staff/${staffId}/salary-slips`),
    enabled: tab === 'salary' && !!staffId && canSeePay,
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/staff/${staffId}/transfer`, {
        toSocietyId: transferForm.toSocietyId,
        reason: transferForm.reason,
      }),
    onSuccess: () => {
      setShowTransfer(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      toast.success('Staff transferred successfully');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deactivateMutation = useMutation({
    mutationFn: () =>
      api.patch<{ alreadyInactive?: boolean }>(`/admin/staff/${staffId}/deactivate`, {}),
    onSuccess: (data) => {
      setShowDeactivate(false);
      toast.success(
        data?.alreadyInactive
          ? 'This staff member was already deactivated.'
          : 'Staff deactivated. They can no longer sign in.',
      );
      // Stay on the record and refresh it, so the new state is visible rather
      // than the operator being bounced to a list that looks unchanged.
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reactivateMutation = useMutation({
    mutationFn: () => api.patch(`/admin/staff/${staffId}/reactivate`, {}),
    onSuccess: () => {
      toast.success('Staff reactivated. They can sign in again.');
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const dismissMutation = useMutation({
    mutationFn: () => api.patch(`/admin/staff/${staffId}/dismiss`, {}),
    onSuccess: () => {
      setShowDismiss(false);
      toast.success('Staff marked as left society');
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      router.push('/staff');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateSalaryMutation = useMutation({
    mutationFn: () => {
      const salaryStructure: Record<string, number | null> = {};
      for (const f of SALARY_FIELDS) {
        const raw = salaryForm[f.key];
        if (raw === '') {
          salaryStructure[f.key] = null;
          continue;
        }
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid value for ${f.label}`);
        salaryStructure[f.key] = n;
      }
      return api.patch(`/admin/staff/${staffId}`, { salaryStructure });
    },
    onSuccess: () => {
      setSalaryEdited(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      toast.success('Salary structure saved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/staff/${staffId}`, {
        gender: editForm.gender || undefined,
        dateOfBirth: editForm.dateOfBirth || null,
        department: editForm.department || undefined,
        designation: editForm.designation || undefined,
        leavingDate: editForm.leavingDate || null,
      }),
    onSuccess: () => {
      setProfileEdited(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
      toast.success('Profile updated');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateFamilyMutation = useMutation({
    mutationFn: () => api.patch(`/admin/staff/${staffId}`, { familyDetails: familyMembers }),
    onSuccess: () => {
      setFamilyEdited(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      toast.success('Family details saved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateEmergencyContactMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/staff/${staffId}`, {
        emergencyContact: emergencyContact.name || emergencyContact.phone ? emergencyContact : null,
      }),
    onSuccess: () => {
      setEcEdited(false);
      qc.invalidateQueries({ queryKey: ['staff-detail', staffId] });
      toast.success('Emergency contact saved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => api.delete(`/admin/staff/${staffId}/documents/${docId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-documents', staffId] });
      toast.success('Document deleted');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const verifyDocMutation = useMutation({
    // Use /review (alias of /verify) — see backend admin.controller.ts comment.
    // Brave + EasyList block URLs with "verify" as a tracking-pixel false-positive.
    mutationFn: (docId: string) =>
      api.patch(`/admin/staff/${staffId}/documents/${docId}/review`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-documents', staffId] });
      toast.success('Document verified');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const uploadDocMutation = useMutation({
    mutationFn: async () => {
      if (!docForm.file) throw new Error('Select a file to upload');
      // Private media upload: the presigned S3 PUT this used was refused in
      // production (and blocked by the CSP), and its response was never
      // checked, so a document row pointing at nothing was saved anyway.
      const uploaded = await uploadViaMedia(api, docForm.file, 'private');
      return api.post(`/admin/staff/${staffId}/documents`, {
        documentType: docForm.documentType,
        fileUrl: uploaded.publicUrl ?? uploaded.s3Key,
      });
    },
    onSuccess: () => {
      setShowDocUpload(false);
      setDocForm({ documentType: 'AADHAR', file: null });
      qc.invalidateQueries({ queryKey: ['staff-documents', staffId] });
      toast.success('Document uploaded');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Close modals on Escape
  useEffect(() => {
    if (!showTransfer && !showDeactivate && !showDismiss) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowTransfer(false);
      setShowDeactivate(false);
      setShowDismiss(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showTransfer, showDeactivate, showDismiss]);

  if (isLoading) {
    return <div className="p-8 text-center text-gray-400">Loading…</div>;
  }

  if (isError)
    return (
      <ErrorState
        onRetry={refetch}
        message="Staff information couldn't be loaded. Your data is safe — please try again."
      />
    );

  if (!staff) {
    return (
      <div className="p-6 lg:p-8">
        <button
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-primary-500 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Staff
        </button>
        <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center text-gray-400 shadow-sm">
          Staff member not found.
        </div>
      </div>
    );
  }

  const isExStaff = !!staff.leavingDate;
  const age = staff.dateOfBirth ? calcAge(staff.dateOfBirth) : null;

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <button
        onClick={() => router.back()}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-primary-500 hover:text-primary-600"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Staff
      </button>

      <div
        className={cn(
          'mb-4 rounded-2xl border border-gray-100 bg-white p-6',
          isExStaff && 'opacity-75',
        )}
      >
        <div className="mb-4 flex items-center gap-4">
          <div
            className={cn(
              'flex h-16 w-16 items-center justify-center rounded-full',
              isExStaff ? 'bg-gray-100' : 'bg-primary-50',
            )}
          >
            <span
              className={cn('text-2xl font-bold', isExStaff ? 'text-gray-400' : 'text-primary-600')}
            >
              {staff?.name?.charAt(0) || '?'}
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-gray-900">{staff?.name || 'Unknown'}</h1>
              {isExStaff && (
                <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-500">
                  Ex-Staff
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500">{staff?.designation || staff?.role}</p>
            {staff?.department && (
              <span
                className={cn(
                  'mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                  DEPT_COLORS[staff.department] ?? 'bg-gray-100 text-gray-600',
                )}
              >
                {DEPT_LABELS[staff.department] ?? staff.department}
              </span>
            )}
            {(staff?.pendingLoansCount ?? 0) > 0 && (
              <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                {staff.pendingLoansCount} pending loan{staff.pendingLoansCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-500">Phone</span>
            <span className="text-gray-900">{staff?.phone}</span>
          </div>
          {staff?.gender && (
            <div className="flex justify-between">
              <span className="text-gray-500">Gender</span>
              <span className="capitalize text-gray-900">{staff.gender.toLowerCase()}</span>
            </div>
          )}
          {age !== null && (
            <div className="flex justify-between">
              <span className="text-gray-500">Age</span>
              <span className="text-gray-900">
                {age} yrs{' '}
                {staff.dateOfBirth
                  ? `(${new Date(staff.dateOfBirth).toLocaleDateString('en-IN')})`
                  : ''}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-gray-500">Categories</span>
            <span className="text-gray-900">{staff?.categories?.join(', ') || '-'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Joining Date</span>
            <span className="text-gray-900">
              {staff?.joiningDate ? new Date(staff.joiningDate).toLocaleDateString('en-IN') : '-'}
            </span>
          </div>
          {staff?.leavingDate && (
            <div className="flex justify-between">
              <span className="text-gray-500">Leaving Date</span>
              <span className="text-red-600">
                {new Date(staff.leavingDate).toLocaleDateString('en-IN')}
              </span>
            </div>
          )}
          {staff?.salary && (
            <div className="flex justify-between">
              <span className="text-gray-500">Monthly Salary</span>
              <span className="text-gray-900">₹{staff.salary.toLocaleString('en-IN')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {(['overview', 'documents', 'salary', 'family'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium capitalize transition-colors',
              tab === t
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {/* Edit profile fields */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="mb-4 font-semibold text-gray-900">Edit Profile</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${fieldId}-gender`} className="mb-1 block text-xs text-gray-500">
                  Gender
                </label>
                <select
                  id={`${fieldId}-gender`}
                  value={editForm.gender}
                  onChange={(e) => {
                    setEditForm((f) => ({ ...f, gender: e.target.value }));
                    setProfileEdited(true);
                  }}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                >
                  <option value="">Not specified</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor={`${fieldId}-date-of-birth`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Date of Birth
                </label>
                <input
                  id={`${fieldId}-date-of-birth`}
                  type="date"
                  value={editForm.dateOfBirth}
                  onChange={(e) => {
                    setEditForm((f) => ({ ...f, dateOfBirth: e.target.value }));
                    setProfileEdited(true);
                  }}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                />
              </div>
              <div>
                <label
                  htmlFor={`${fieldId}-department`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Department
                </label>
                <select
                  id={`${fieldId}-department`}
                  value={editForm.department}
                  onChange={(e) => {
                    setEditForm((f) => ({ ...f, department: e.target.value }));
                    setProfileEdited(true);
                  }}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                >
                  <option value="">Not assigned</option>
                  {Object.entries(DEPT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor={`${fieldId}-designation`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Designation
                </label>
                <input
                  id={`${fieldId}-designation`}
                  type="text"
                  value={editForm.designation}
                  onChange={(e) => {
                    setEditForm((f) => ({ ...f, designation: e.target.value }));
                    setProfileEdited(true);
                  }}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                  placeholder="e.g. Senior Electrician"
                />
              </div>
              <div>
                <label
                  htmlFor={`${fieldId}-leaving-date`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Leaving Date
                </label>
                <input
                  id={`${fieldId}-leaving-date`}
                  type="date"
                  value={editForm.leavingDate}
                  onChange={(e) => {
                    setEditForm((f) => ({ ...f, leavingDate: e.target.value }));
                    setProfileEdited(true);
                  }}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                />
              </div>
            </div>
            <button
              onClick={() => updateProfileMutation.mutate()}
              disabled={!canWrite || !profileEdited || updateProfileMutation.isPending}
              className="mt-4 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {updateProfileMutation.isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>

          {/* Shift assignment. Dropdown is populated from the society's
              templates (Staff -> Shift Timings). If none exist yet, the
              select is disabled and a one-line nudge sends the admin there. */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary-600" />
              <h2 className="font-semibold text-gray-900">Shift</h2>
            </div>
            {shiftTemplates.length === 0 ? (
              <p className="text-sm text-gray-600">
                No shift timings defined yet.{' '}
                <Link
                  href="/staff/shift-timings"
                  className="font-medium text-primary-600 underline"
                >
                  Define them here
                </Link>{' '}
                first, then assign a shift to this staff member.
              </p>
            ) : (
              <>
                <label
                  htmlFor={`${fieldId}-assigned-shift`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Assigned shift
                </label>
                <select
                  id={`${fieldId}-assigned-shift`}
                  value={shiftTemplateId}
                  onChange={(e) => {
                    setShiftTemplateId(e.target.value);
                    setShiftEdited(true);
                  }}
                  className="w-full min-w-[260px] rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50 sm:w-auto"
                >
                  <option value="">No shift assigned</option>
                  {shiftTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.startTime}–{t.endTime})
                    </option>
                  ))}
                </select>
                <div className="mt-4 flex items-center gap-3">
                  <button
                    onClick={() => updateShiftMutation.mutate()}
                    disabled={!canWrite || !shiftEdited || updateShiftMutation.isPending}
                    className="rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {updateShiftMutation.isPending ? 'Saving…' : 'Save shift'}
                  </button>
                  <Link
                    href="/staff/shift-timings"
                    className="text-[12px] text-gray-500 hover:text-primary-600"
                  >
                    Edit shift timings →
                  </Link>
                </div>
              </>
            )}
          </div>

          <div className="mb-4 rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="mb-3 font-semibold text-gray-900">Emergency Contact</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                placeholder="Name"
                value={emergencyContact.name}
                onChange={(e) => {
                  setEmergencyContact((c) => ({ ...c, name: e.target.value }));
                  setEcEdited(true);
                }}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Phone"
                value={emergencyContact.phone}
                onChange={(e) => {
                  setEmergencyContact((c) => ({ ...c, phone: e.target.value }));
                  setEcEdited(true);
                }}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Relation"
                value={emergencyContact.relation}
                onChange={(e) => {
                  setEmergencyContact((c) => ({ ...c, relation: e.target.value }));
                  setEcEdited(true);
                }}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              onClick={() => updateEmergencyContactMutation.mutate()}
              disabled={!canWrite || !ecEdited || updateEmergencyContactMutation.isPending}
              className="mt-3 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Save Emergency Contact
            </button>
          </div>

          <Link
            href={`/staff/${staffId}/attendance`}
            className="flex w-full items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50"
          >
            <CalendarDays className="h-4 w-4 text-gray-500" /> Attendance
          </Link>

          {isSuperAdmin && (
            <button
              onClick={() => setShowTransfer(true)}
              className="flex w-full items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50"
            >
              <ArrowLeftRight className="h-4 w-4 text-gray-500" /> Transfer to Another Society
            </button>
          )}

          {canDeactivate && !isExStaff && (
            <button
              onClick={() => setShowDismiss(true)}
              className="flex w-full items-center gap-2.5 rounded-xl border border-orange-200 bg-white px-4 py-3 text-left text-sm text-orange-600 transition-colors hover:bg-orange-50"
            >
              <UserX className="h-4 w-4" /> Mark as Left Society
            </button>
          )}

          {!canDeactivate ? null : staff?.status && staff.status !== 'ACTIVE' ? (
            <button
              onClick={() => reactivateMutation.mutate()}
              disabled={reactivateMutation.isPending}
              className="flex w-full items-center gap-2.5 rounded-xl border border-green-200 bg-white px-4 py-3 text-left text-sm text-green-700 transition-colors hover:bg-green-50 disabled:opacity-50"
            >
              <Ban className="h-4 w-4" />
              {reactivateMutation.isPending ? 'Reactivating…' : 'Reactivate Staff'}
            </button>
          ) : (
            <button
              onClick={() => setShowDeactivate(true)}
              className="flex w-full items-center gap-2.5 rounded-xl border border-red-200 bg-white px-4 py-3 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
            >
              <Ban className="h-4 w-4" /> Deactivate Staff
            </button>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Documents</h2>
            {canWrite && (
              <button
                onClick={() => setShowDocUpload((v) => !v)}
                className="flex items-center gap-1.5 text-sm font-medium text-primary-500 hover:text-primary-600"
              >
                <Plus className="h-4 w-4" /> Upload
              </button>
            )}
          </div>

          {canWrite && showDocUpload && (
            <div className="mb-5 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div>
                <label
                  htmlFor={`${fieldId}-document-type`}
                  className="mb-1 block text-xs text-gray-500"
                >
                  Document Type
                </label>
                <select
                  id={`${fieldId}-document-type`}
                  value={docForm.documentType}
                  onChange={(e) => setDocForm((f) => ({ ...f, documentType: e.target.value }))}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary-400"
                >
                  {DOCUMENT_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${fieldId}-file`} className="mb-1 block text-xs text-gray-500">
                  File
                </label>
                <input
                  id={`${fieldId}-file`}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setDocForm((f) => ({ ...f, file: e.target.files?.[0] ?? null }))}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowDocUpload(false)}
                  className="flex-1 rounded-xl border border-gray-200 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={() => uploadDocMutation.mutate()}
                  disabled={!docForm.file || uploadDocMutation.isPending}
                  className="flex-1 rounded-xl bg-primary-500 py-2 text-sm text-white disabled:opacity-50"
                >
                  {uploadDocMutation.isPending ? 'Uploading…' : 'Upload'}
                </button>
              </div>
            </div>
          )}

          {documentsFailed ? (
            <ErrorState
              onRetry={() => refetchDocuments()}
              message="Documents couldn't be loaded."
            />
          ) : !documents ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : documents.length === 0 ? (
            <p className="text-sm text-gray-400">No documents uploaded yet.</p>
          ) : (
            <div className="space-y-3">
              {documents.map((doc: any, i: number) => (
                <div
                  key={doc.id ?? i}
                  className="flex items-center justify-between border-b border-gray-50 py-2.5 last:border-0"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-medium text-indigo-700">
                      {(doc.documentType ?? doc.type ?? '').replace('_', ' ')}
                    </span>
                    {doc.verifiedAt && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                        Verified
                      </span>
                    )}
                    {doc.uploadedAt && (
                      <span className="text-xs text-gray-400">
                        {new Date(doc.uploadedAt).toLocaleDateString('en-IN')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {/^https:\/\//i.test(doc.fileUrl ?? doc.url ?? '') ? (
                      <a
                        href={doc.fileUrl ?? doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary-500 hover:underline"
                      >
                        View
                      </a>
                    ) : (doc.fileUrl ?? doc.url) ? (
                      // Private uploads (IDs) have no public address to open.
                      <span className="text-xs text-gray-400">Stored securely</span>
                    ) : null}
                    {canWrite && doc.id && !doc.verifiedAt && (
                      <button
                        onClick={() => verifyDocMutation.mutate(doc.id)}
                        className="text-xs text-green-600"
                      >
                        Verify
                      </button>
                    )}
                    {canWrite && doc.id && (
                      <button
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Delete this document?',
                              body: 'This cannot be undone.',
                              confirmLabel: 'Delete',
                              destructive: true,
                            })
                          ) {
                            deleteDocMutation.mutate(doc.id);
                          }
                        }}
                        className="text-xs text-red-600"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'family' && (
        <div className="rounded-2xl border border-gray-100 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Family Details</h2>
            <button
              onClick={() => {
                setFamilyMembers((m) => [...m, { name: '', relation: '', phone: '' }]);
                setFamilyEdited(true);
              }}
              className="flex items-center gap-1.5 text-sm font-medium text-primary-500 hover:text-primary-600"
            >
              <Plus className="h-4 w-4" /> Add Member
            </button>
          </div>

          {familyMembers.length === 0 ? (
            <p className="text-sm text-gray-400">No family details added.</p>
          ) : (
            <div className="space-y-4">
              {familyMembers.map((member, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Member {i + 1}
                    </span>
                    <button
                      onClick={() => {
                        setFamilyMembers((m) => m.filter((_, idx) => idx !== i));
                        setFamilyEdited(true);
                      }}
                      className="text-red-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`${fieldId}-family-${i}-name`}
                        className="mb-1 block text-xs text-gray-500"
                      >
                        Name
                      </label>
                      <input
                        id={`${fieldId}-family-${i}-name`}
                        type="text"
                        value={member.name}
                        onChange={(e) => {
                          setFamilyMembers((m) =>
                            m.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)),
                          );
                          setFamilyEdited(true);
                        }}
                        placeholder="Full name"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${fieldId}-family-${i}-relation`}
                        className="mb-1 block text-xs text-gray-500"
                      >
                        Relation
                      </label>
                      <input
                        id={`${fieldId}-family-${i}-relation`}
                        type="text"
                        value={member.relation}
                        onChange={(e) => {
                          setFamilyMembers((m) =>
                            m.map((x, idx) => (idx === i ? { ...x, relation: e.target.value } : x)),
                          );
                          setFamilyEdited(true);
                        }}
                        placeholder="e.g. Spouse"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${fieldId}-family-${i}-phone`}
                        className="mb-1 block text-xs text-gray-500"
                      >
                        Phone
                      </label>
                      <input
                        id={`${fieldId}-family-${i}-phone`}
                        type="tel"
                        value={member.phone}
                        onChange={(e) => {
                          setFamilyMembers((m) =>
                            m.map((x, idx) => (idx === i ? { ...x, phone: e.target.value } : x)),
                          );
                          setFamilyEdited(true);
                        }}
                        placeholder="+91..."
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {familyEdited && (
            <button
              onClick={() => updateFamilyMutation.mutate()}
              disabled={!canWrite || updateFamilyMutation.isPending}
              className="mt-4 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {updateFamilyMutation.isPending ? 'Saving…' : 'Save Family Details'}
            </button>
          )}
        </div>
      )}

      {tab === 'salary' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="mb-4 font-semibold text-gray-900">Salary Structure</h2>
            <div className="mb-4 grid grid-cols-2 gap-4">
              {SALARY_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <label className="mb-1 block text-xs text-gray-400">{label}</label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    value={salaryForm[key]}
                    onChange={(e) => {
                      setSalaryForm((f) => ({ ...f, [key]: e.target.value }));
                      setSalaryEdited(true);
                    }}
                    placeholder="0"
                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-800 outline-none transition-colors focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
                  />
                </div>
              ))}
            </div>
            {(() => {
              const total = SALARY_FIELDS.reduce((sum, f) => {
                const n = Number(salaryForm[f.key]);
                return sum + (Number.isFinite(n) ? n : 0);
              }, 0);
              return total > 0 ? (
                <p className="mb-4 text-sm text-gray-500">
                  Gross: ₹{total.toLocaleString('en-IN')}
                </p>
              ) : null;
            })()}
            {canWrite && (
              <button
                onClick={() => updateSalaryMutation.mutate()}
                disabled={!salaryEdited || updateSalaryMutation.isPending}
                className="rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {updateSalaryMutation.isPending ? 'Saving…' : 'Save Salary Structure'}
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="mb-4 font-semibold text-gray-900">Salary Slips</h2>
            {!canSeePay ? (
              <p className="text-sm text-gray-400">Your role can&apos;t view salary slips.</p>
            ) : salarySlipsFailed ? (
              <ErrorState
                onRetry={() => refetchSalarySlips()}
                message="Salary slips couldn't be loaded."
              />
            ) : !salarySlips ? (
              <p className="text-sm text-gray-400">Loading…</p>
            ) : salarySlips.length === 0 ? (
              <p className="text-sm text-gray-400">No salary slips generated yet.</p>
            ) : (
              <div className="space-y-2">
                {salarySlips.map((slip: any) => (
                  <div
                    key={slip.id}
                    className="flex items-center justify-between border-b border-gray-50 py-2 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">{slip.period}</p>
                      <p className="text-xs text-gray-400">
                        Net: ₹{Number(slip.netPay).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500">
                        Gross: ₹{Number(slip.grossPay).toLocaleString('en-IN')}
                      </p>
                      {slip.fileUrl && (
                        <a
                          href={slip.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary-500 hover:underline"
                        >
                          Download
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showTransfer && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowTransfer(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-4 text-lg font-bold">Transfer Staff</h2>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor={`${fieldId}-target-society-id`}
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Target Society ID
                </label>
                <input
                  id={`${fieldId}-target-society-id`}
                  type="text"
                  value={transferForm.toSocietyId}
                  onChange={(e) =>
                    setTransferForm((prev) => ({ ...prev, toSocietyId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-2"
                  placeholder="Enter society ID"
                />
              </div>

              <div>
                <label
                  htmlFor={`${fieldId}-reason-optional`}
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Reason (optional)
                </label>
                <textarea
                  id={`${fieldId}-reason-optional`}
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full rounded-xl border border-gray-200 px-4 py-2"
                  rows={2}
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowTransfer(false)}
                  className="flex-1 rounded-xl border border-gray-200 py-2"
                >
                  Cancel
                </button>
                <button
                  onClick={() => transferMutation.mutate()}
                  disabled={!transferForm.toSocietyId || transferMutation.isPending}
                  className="flex-1 rounded-xl bg-primary-500 py-2 text-white"
                >
                  {transferMutation.isPending ? 'Transferring...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDeactivate && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowDeactivate(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 text-lg font-bold">Deactivate Staff?</h2>
            <p className="mb-4 text-sm text-gray-500">
              This will deactivate {staff?.name}&apos;s account. They will no longer be able to
              login.
            </p>

            <div className="flex gap-2">
              <button
                onClick={() => setShowDeactivate(false)}
                className="flex-1 rounded-xl border border-gray-200 py-2"
              >
                Cancel
              </button>
              <button
                onClick={() => deactivateMutation.mutate()}
                disabled={deactivateMutation.isPending}
                className="flex-1 rounded-xl bg-red-500 py-2 text-white disabled:opacity-50"
              >
                {deactivateMutation.isPending ? 'Deactivating…' : 'Deactivate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDismiss && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowDismiss(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 text-lg font-bold">Mark as Left Society?</h2>
            <p className="mb-4 text-sm text-gray-500">
              This will set today as {staff?.name}&apos;s leaving date and suspend their account.
              This action marks them as ex-staff.
            </p>

            <div className="flex gap-2">
              <button
                onClick={() => setShowDismiss(false)}
                className="flex-1 rounded-xl border border-gray-200 py-2"
              >
                Cancel
              </button>
              <button
                onClick={() => dismissMutation.mutate()}
                disabled={dismissMutation.isPending}
                className="flex-1 rounded-xl bg-orange-500 py-2 text-white disabled:opacity-50"
              >
                {dismissMutation.isPending ? 'Processing…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
