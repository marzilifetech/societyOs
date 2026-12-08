'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ArrowLeftRight, Ban, UserX, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';

import {
  Button,
  Card,
  DateField,
  Dialog,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Select,
  Tabs,
  Text,
  TextField,
  TextLink,
  useConfirm,
  type TabItem,
} from '@marzi/ui-web';

import {
  AmountField,
  BackLink,
  FileField,
  LoadingStaffDetail,
  SalarySlipList,
  Section,
  StaffChips,
  StaffDocumentList,
  StaffFacts,
} from '@/components/staff/detail/StaffDetailSections';
import { api } from '@/lib/api';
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

// The same choices, in the same order, as the selects they replace. '' is
// "none": the form keeps it, and the save sends it as before.
const GENDER_OPTIONS = [
  { value: '', label: 'Not specified' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

const DEPARTMENT_OPTIONS = [
  { value: '', label: 'Not assigned' },
  ...Object.entries(DEPT_LABELS).map(([k, v]) => ({ value: k, label: v })),
];

const DOCUMENT_TYPE_OPTIONS = DOCUMENT_TYPES.map((dt) => ({
  value: dt,
  label: dt.replace('_', ' '),
}));

type StaffTab = 'overview' | 'documents' | 'salary' | 'family';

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
    return <LoadingStaffDetail />;
  }

  if (isError)
    return (
      <ErrorState
        onRetry={refetch}
        body="Staff information couldn't be loaded. Your data is safe — please try again."
      />
    );

  if (!staff) {
    return (
      <div className="flex max-w-4xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
        <BackLink onPress={() => router.back()} />
        <Card padding="lg">
          <EmptyState icon={<UserX aria-hidden="true" />} title="Staff member not found." />
        </Card>
      </div>
    );
  }

  const isExStaff = !!staff.leavingDate;
  const age = staff.dateOfBirth ? calcAge(staff.dateOfBirth) : null;
  // Reactivate for an account that is not active; Deactivate otherwise.
  const accountInactive = Boolean(staff?.status && staff.status !== 'ACTIVE');

  const overview = (
    <div className="flex flex-col gap-5">
      <Section id="staff-edit-profile" title="Edit Profile">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Gender"
            value={editForm.gender}
            onChange={(v) => {
              setEditForm((f) => ({ ...f, gender: v }));
              setProfileEdited(true);
            }}
            options={GENDER_OPTIONS}
          />
          <DateField
            label="Date of Birth"
            value={editForm.dateOfBirth}
            onChangeText={(v) => {
              setEditForm((f) => ({ ...f, dateOfBirth: v }));
              setProfileEdited(true);
            }}
          />
          <Select
            label="Department"
            value={editForm.department}
            onChange={(v) => {
              setEditForm((f) => ({ ...f, department: v }));
              setProfileEdited(true);
            }}
            options={DEPARTMENT_OPTIONS}
          />
          <TextField
            label="Designation"
            value={editForm.designation}
            onChangeText={(v) => {
              setEditForm((f) => ({ ...f, designation: v }));
              setProfileEdited(true);
            }}
            placeholder="e.g. Senior Electrician"
          />
          <DateField
            label="Leaving Date"
            value={editForm.leavingDate}
            onChangeText={(v) => {
              setEditForm((f) => ({ ...f, leavingDate: v }));
              setProfileEdited(true);
            }}
          />
        </div>
        <div>
          <Button
            onPress={() => updateProfileMutation.mutate()}
            disabled={!canWrite || !profileEdited}
            loading={updateProfileMutation.isPending}
          >
            {updateProfileMutation.isPending ? 'Saving…' : 'Save Changes'}
          </Button>
        </div>
      </Section>

      {/* Shift assignment. Dropdown is populated from the society's
          templates (Staff -> Shift Timings). If none exist yet, a one-line
          nudge sends the admin there instead. */}
      <Section id="staff-shift" title="Shift">
        {shiftTemplates.length === 0 ? (
          <Text variant="body" tone="muted">
            No shift timings defined yet.{' '}
            <TextLink asChild>
              <Link href="/staff/shift-timings">Define them here</Link>
            </TextLink>{' '}
            first, then assign a shift to this staff member.
          </Text>
        ) : (
          <>
            <Select
              label="Assigned shift"
              value={shiftTemplateId}
              onChange={(v) => {
                setShiftTemplateId(v);
                setShiftEdited(true);
              }}
              options={[
                { value: '', label: 'No shift assigned' },
                ...shiftTemplates.map((t) => ({
                  value: t.id,
                  label: `${t.name} (${t.startTime}–${t.endTime})`,
                })),
              ]}
              className="sm:max-w-md"
            />
            <div className="flex flex-wrap items-center gap-4">
              <Button
                onPress={() => updateShiftMutation.mutate()}
                disabled={!canWrite || !shiftEdited}
                loading={updateShiftMutation.isPending}
              >
                {updateShiftMutation.isPending ? 'Saving…' : 'Save shift'}
              </Button>
              <TextLink asChild chevron className="min-h-12">
                <Link href="/staff/shift-timings">Edit shift timings</Link>
              </TextLink>
            </div>
          </>
        )}
      </Section>

      <Section id="staff-emergency-contact" title="Emergency Contact">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField
            label="Name"
            value={emergencyContact.name}
            onChangeText={(v) => {
              setEmergencyContact((c) => ({ ...c, name: v }));
              setEcEdited(true);
            }}
          />
          <TextField
            label="Phone"
            value={emergencyContact.phone}
            onChangeText={(v) => {
              setEmergencyContact((c) => ({ ...c, phone: v }));
              setEcEdited(true);
            }}
          />
          <TextField
            label="Relation"
            value={emergencyContact.relation}
            onChangeText={(v) => {
              setEmergencyContact((c) => ({ ...c, relation: v }));
              setEcEdited(true);
            }}
          />
        </div>
        <div>
          <Button
            onPress={() => updateEmergencyContactMutation.mutate()}
            disabled={!canWrite || !ecEdited}
            loading={updateEmergencyContactMutation.isPending}
          >
            Save Emergency Contact
          </Button>
        </div>
      </Section>

      <div className="flex flex-wrap gap-3">
        <Button asChild tone="outline">
          <Link href={`/staff/${staffId}/attendance`}>
            <CalendarDays aria-hidden="true" className="size-5" />
            Attendance
          </Link>
        </Button>

        {isSuperAdmin && (
          <Button tone="outline" icon={<ArrowLeftRight />} onPress={() => setShowTransfer(true)}>
            Transfer to Another Society
          </Button>
        )}

        {canDeactivate && !isExStaff && (
          <Button tone="outline" icon={<UserX />} onPress={() => setShowDismiss(true)}>
            Mark as Left Society
          </Button>
        )}

        {canDeactivate && accountInactive && (
          <Button
            tone="outline"
            icon={<Ban />}
            onPress={() => reactivateMutation.mutate()}
            loading={reactivateMutation.isPending}
          >
            {reactivateMutation.isPending ? 'Reactivating…' : 'Reactivate Staff'}
          </Button>
        )}
        {canDeactivate && !accountInactive && (
          <Button tone="destructive" icon={<Ban />} onPress={() => setShowDeactivate(true)}>
            Deactivate Staff
          </Button>
        )}
      </div>
    </div>
  );

  const documentsPanel = (
    <Section
      id="staff-documents"
      title="Documents"
      action={
        canWrite && (
          <Button
            size="sm"
            tone="outline"
            icon={<Plus />}
            onPress={() => setShowDocUpload((v) => !v)}
          >
            Upload
          </Button>
        )
      }
    >
      {canWrite && showDocUpload && (
        <div className="flex flex-col gap-4 rounded-control border border-border bg-band-subtle p-4">
          <Select
            label="Document Type"
            value={docForm.documentType}
            onChange={(v) => setDocForm((f) => ({ ...f, documentType: v }))}
            options={DOCUMENT_TYPE_OPTIONS}
          />
          <FileField
            label="File"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(file) => setDocForm((f) => ({ ...f, file }))}
          />
          <div className="flex flex-wrap gap-3">
            <Button
              onPress={() => uploadDocMutation.mutate()}
              disabled={!docForm.file}
              loading={uploadDocMutation.isPending}
            >
              {uploadDocMutation.isPending ? 'Uploading…' : 'Upload'}
            </Button>
            <Button tone="outline" onPress={() => setShowDocUpload(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <StaffDocumentList
        documents={documents}
        failed={documentsFailed}
        onRetry={() => refetchDocuments()}
        canWrite={canWrite}
        // One verify at a time: a second press while it saves is ignored.
        onVerify={(docId) => {
          if (!verifyDocMutation.isPending) verifyDocMutation.mutate(docId);
        }}
        verifyingId={verifyDocMutation.isPending ? verifyDocMutation.variables : undefined}
        onDelete={async (docId) => {
          if (
            await confirm({
              title: 'Delete this document?',
              body: 'This cannot be undone.',
              confirmLabel: 'Delete',
              destructive: true,
            })
          ) {
            deleteDocMutation.mutate(docId);
          }
        }}
      />
    </Section>
  );

  const familyPanel = (
    <Section
      id="staff-family"
      title="Family Details"
      action={
        // Like Verify and Delete on documents: only for a role that can save.
        canWrite ? (
          <Button
            size="sm"
            tone="outline"
            icon={<Plus />}
            onPress={() => {
              setFamilyMembers((m) => [...m, { name: '', relation: '', phone: '' }]);
              setFamilyEdited(true);
            }}
          >
            Add Member
          </Button>
        ) : undefined
      }
    >
      {familyMembers.length === 0 ? (
        <Text variant="body" tone="muted">
          No family details added.
        </Text>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {familyMembers.map((member, i) => (
            <li
              // Members carry no id; the index is what the list was keyed by.
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              className="flex flex-col gap-3 rounded-control border border-border bg-band-subtle p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <Text as="span" variant="overline" tone="muted">
                  Member {i + 1}
                </Text>
                {canWrite ? (
                  <IconButton
                    icon={<Trash2 />}
                    tone="destructive"
                    accessibilityLabel={`Remove member ${i + 1}`}
                    onPress={() => {
                      setFamilyMembers((m) => m.filter((_, idx) => idx !== i));
                      setFamilyEdited(true);
                    }}
                  />
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TextField
                  label="Name"
                  value={member.name}
                  onChangeText={(v) => {
                    setFamilyMembers((m) => m.map((x, idx) => (idx === i ? { ...x, name: v } : x)));
                    setFamilyEdited(true);
                  }}
                  placeholder="Full name"
                />
                <TextField
                  label="Relation"
                  value={member.relation}
                  onChangeText={(v) => {
                    setFamilyMembers((m) =>
                      m.map((x, idx) => (idx === i ? { ...x, relation: v } : x)),
                    );
                    setFamilyEdited(true);
                  }}
                  placeholder="e.g. Spouse"
                />
                <TextField
                  label="Phone"
                  keyboardType="phone-pad"
                  value={member.phone}
                  onChangeText={(v) => {
                    setFamilyMembers((m) =>
                      m.map((x, idx) => (idx === i ? { ...x, phone: v } : x)),
                    );
                    setFamilyEdited(true);
                  }}
                  placeholder="+91..."
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {familyEdited && (
        <div>
          <Button
            onPress={() => updateFamilyMutation.mutate()}
            disabled={!canWrite}
            loading={updateFamilyMutation.isPending}
          >
            {updateFamilyMutation.isPending ? 'Saving…' : 'Save Family Details'}
          </Button>
        </div>
      )}
    </Section>
  );

  const salaryPanel = (
    <div className="flex flex-col gap-5">
      <Section id="staff-salary-structure" title="Salary Structure">
        <div className="grid grid-cols-2 gap-4">
          {SALARY_FIELDS.map(({ key, label }) => (
            <AmountField
              key={key}
              label={label}
              value={salaryForm[key]}
              onChange={(v) => {
                setSalaryForm((f) => ({ ...f, [key]: v }));
                setSalaryEdited(true);
              }}
            />
          ))}
        </div>
        {(() => {
          const total = SALARY_FIELDS.reduce((sum, f) => {
            const n = Number(salaryForm[f.key]);
            return sum + (Number.isFinite(n) ? n : 0);
          }, 0);
          return total > 0 ? (
            <Text variant="body" tone="muted">
              Gross: ₹{total.toLocaleString('en-IN')}
            </Text>
          ) : null;
        })()}
        {canWrite && (
          <div>
            <Button
              onPress={() => updateSalaryMutation.mutate()}
              disabled={!salaryEdited}
              loading={updateSalaryMutation.isPending}
            >
              {updateSalaryMutation.isPending ? 'Saving…' : 'Save Salary Structure'}
            </Button>
          </div>
        )}
      </Section>

      <Section id="staff-salary-slips" title="Salary Slips">
        <SalarySlipList
          canSeePay={canSeePay}
          slips={salarySlips}
          failed={salarySlipsFailed}
          onRetry={() => refetchSalarySlips()}
        />
      </Section>
    </div>
  );

  const tabs: TabItem<StaffTab>[] = [
    { value: 'overview', label: 'Overview', content: overview },
    { value: 'documents', label: 'Documents', content: documentsPanel },
    { value: 'salary', label: 'Salary', content: salaryPanel },
    { value: 'family', label: 'Family', content: familyPanel },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <div className="flex flex-col gap-3">
        <PageHeader
          back={<BackLink onPress={() => router.back()} />}
          title={staff?.name || 'Unknown'}
          description={staff?.designation || staff?.role}
        />
        <StaffChips
          staff={staff}
          isExStaff={isExStaff}
          departmentLabel={
            staff?.department ? (DEPT_LABELS[staff.department] ?? staff.department) : null
          }
        />
      </div>

      <Card padding="lg">
        <StaffFacts staff={staff} age={age} />
      </Card>

      <Tabs<StaffTab>
        accessibilityLabel={`${staff?.name || 'Staff member'}’s record`}
        items={tabs}
        value={tab}
        onChange={setTab}
      />

      {showTransfer && (
        <Dialog
          open
          onClose={() => setShowTransfer(false)}
          title="Transfer Staff"
          footer={
            <>
              <Button
                onPress={() => transferMutation.mutate()}
                disabled={!transferForm.toSocietyId}
                loading={transferMutation.isPending}
              >
                {transferMutation.isPending ? 'Transferring...' : 'Confirm'}
              </Button>
              <Button tone="outline" onPress={() => setShowTransfer(false)}>
                Cancel
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <TextField
              label="Target Society ID"
              value={transferForm.toSocietyId}
              onChangeText={(v) => setTransferForm((prev) => ({ ...prev, toSocietyId: v }))}
              placeholder="Enter society ID"
            />
            <TextField
              label="Reason (optional)"
              multiline
              rows={2}
              value={transferForm.reason}
              onChangeText={(v) => setTransferForm((prev) => ({ ...prev, reason: v }))}
            />
          </div>
        </Dialog>
      )}

      {showDeactivate && (
        <Dialog
          open
          onClose={() => setShowDeactivate(false)}
          title="Deactivate Staff?"
          description={`This will deactivate ${staff?.name ?? ''}'s account. They will no longer be able to login.`}
          footer={
            <>
              <Button
                tone="destructive"
                onPress={() => deactivateMutation.mutate()}
                loading={deactivateMutation.isPending}
              >
                {deactivateMutation.isPending ? 'Deactivating…' : 'Deactivate'}
              </Button>
              <Button tone="outline" onPress={() => setShowDeactivate(false)}>
                Cancel
              </Button>
            </>
          }
        />
      )}

      {showDismiss && (
        <Dialog
          open
          onClose={() => setShowDismiss(false)}
          title="Mark as Left Society?"
          description={`This will set today as ${staff?.name ?? ''}'s leaving date and suspend their account. This action marks them as ex-staff.`}
          footer={
            <>
              <Button
                tone="destructive"
                onPress={() => dismissMutation.mutate()}
                loading={dismissMutation.isPending}
              >
                {dismissMutation.isPending ? 'Processing…' : 'Confirm'}
              </Button>
              <Button tone="outline" onPress={() => setShowDismiss(false)}>
                Cancel
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}
