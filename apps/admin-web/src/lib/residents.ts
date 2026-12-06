import { plural } from '@marzi/ui-core';
import type { StatusTone } from '@marzi/ui-core';

import { toDateTimeLocalValue } from '@/lib/datetime';
import { flatLabel, humanizeEnum } from '@/lib/display';

/**
 * What the residents pages show, from what `/admin/residents` returns. Pure,
 * so each rule is pinned by a test instead of re-derived in JSX.
 */

export type AdminResident = {
  id: string;
  /** The User behind the resident: admin grants are keyed by it. */
  userId: string;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  status: string;
  type?: string | null;
  createdAt?: string | null;
  appActivatedAt?: string | null;
  documentsStatus?: string | null;
  aadhaarUrl?: string | null;
  panUrl?: string | null;
  addressProof?: string | null;
  isSocietyAdmin?: boolean;
  adminRoleName?: string | null;
  flat?: { block?: string | null; number?: string | null } | null;
  unit?: { flatNumber?: string | null; tower?: string | null } | null;
};

export type ToneView = { label: string; tone: StatusTone };

export type ResidentStatusFilter = 'All' | 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REJECTED';

const STATUS: Record<string, ToneView> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  PENDING: { label: 'Waiting for approval', tone: 'warning' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

/** A resident's status in words. An unknown one is shown as itself, never as "Pending". */
export function residentStatusView(status: string): ToneView {
  return STATUS[status] ?? { label: humanizeEnum(status), tone: 'neutral' };
}

const DOCUMENTS: Record<string, ToneView> = {
  UPLOADED: { label: 'Documents to review', tone: 'info' },
  VERIFIED: { label: 'Documents verified', tone: 'success' },
  REJECTED: { label: 'Documents rejected', tone: 'danger' },
};

/** Where a waiting resident's ID documents stand. */
export function documentsView(status: string | null | undefined): ToneView {
  return DOCUMENTS[status ?? ''] ?? { label: 'No documents yet', tone: 'neutral' };
}

/** Which of the three KYC documents are uploaded; the detail page shows them. */
export function kycPips(r: AdminResident): { label: string; present: boolean }[] {
  return [
    { label: 'Aadhaar', present: !!r.aadhaarUrl },
    { label: 'PAN', present: !!r.panUrl },
    { label: 'Address proof', present: !!r.addressProof },
  ];
}

/** "B-204" from the flat, else the legacy unit's number, else "—". */
export function residentFlat(r: AdminResident): string {
  if (r.flat?.number) return flatLabel(r.flat);
  return r.unit?.flatNumber?.trim() || '—';
}

export function residentTower(r: AdminResident): string {
  return r.flat?.block?.trim() || r.unit?.tower?.trim() || '—';
}

/** The status filter, then a search over name, phone and the flat as shown. */
export function filterResidents(
  list: AdminResident[],
  by: { status: ResidentStatusFilter; search: string },
): AdminResident[] {
  const q = by.search.trim().toLowerCase();
  return list.filter((r) => {
    if (by.status !== 'All' && r.status !== by.status) return false;
    if (!q) return true;
    return (
      (r.name ?? '').toLowerCase().includes(q) ||
      (r.phone ?? '').includes(q) ||
      residentFlat(r).toLowerCase().includes(q)
    );
  });
}

/** "AD" from "Asha Devi Rao"; "?" when there is no name. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** What POST /admin/residents/bulk-message reports. */
export type BulkMessageResult = {
  recipients: number;
  pushed: number;
  inAppOnly: number;
  failed: number;
  notFound: number;
};

/** "Delivered to 40 phones; 12 will see it in the app." — never a bare "sent to 0". */
export function bulkMessageSummary(r: BulkMessageResult): string {
  if (!r.recipients) return 'No active residents to message.';
  const parts = [`Delivered to ${plural(r.pushed, 'phone')}`];
  if (r.inAppOnly) parts.push(`${r.inAppOnly} will see it in the app`);
  if (r.failed) parts.push(`${r.failed} could not be reached yet`);
  if (r.notFound) parts.push(`${r.notFound} no longer active`);
  return `${parts.join('; ')}.`;
}

/**
 * The console's own minimum: the backend takes any reason (an empty one
 * becomes "No reason provided"), but the person reads it to know what to fix.
 */
export const REJECT_REASON_MIN = 10;

/** Why a rejection reason cannot be sent yet, or null. Empty is not an error yet. */
export function rejectReasonError(reason: string): string | null {
  const { length } = reason.trim();
  if (length === 0 || length >= REJECT_REASON_MIN) return null;
  return `Write at least ${REJECT_REASON_MIN} characters so they know what to fix.`;
}

/** Name, phone and flat are required to add a resident. */
export function canAddResident(f: { name: string; phone: string; flatId: string }): boolean {
  return f.name.trim() !== '' && f.phone.trim() !== '' && f.flatId !== '';
}

/** A flat as `/admin/flats` returns it, for the "Add resident" picker. */
export type FlatOption = {
  id: string;
  block?: string | null;
  number?: string | null;
  floor?: number | null;
};

/** "B-204 · Floor 2"; floor 0 is the ground floor, not a missing one. */
export function flatOptionLabel(f: FlatOption): string {
  const flat = flatLabel(f);
  if (f.floor == null) return flat;
  return `${flat} · ${f.floor === 0 ? 'Ground floor' : `Floor ${f.floor}`}`;
}

type ImportRowError = { row: number; reason: string };

/** What POST /admin/residents/import/preview found, before anything is written. */
export type ImportPreview = { valid: unknown[]; errors: ImportRowError[]; skipped: number };

/** What POST /admin/residents/import did. */
export type ImportResult = { created: number; skipped: number; errors: ImportRowError[] };

/** A row is skipped when its phone number already belongs to someone here. */
function alreadyRegistered(n: number, tail: string): string {
  return `${n} already registered${tail}`;
}

export function importPreviewSummary(p: ImportPreview): string {
  const ready = p.valid?.length ?? 0;
  const problems = p.errors?.length ?? 0;
  const skipped = p.skipped ?? 0;
  if (!ready && !problems && !skipped) return 'No residents to add in this file.';
  const parts = [`${plural(ready, 'resident')} ready to add.`];
  if (problems)
    parts.push(`${plural(problems, 'row')} ${problems === 1 ? 'has' : 'have'} a problem.`);
  if (skipped) parts.push(alreadyRegistered(skipped, ' will be left as they are.'));
  return parts.join(' ');
}

export function importOutcome(r: ImportResult): string {
  const parts = [`Added ${plural(r.created, 'resident')}.`];
  if (r.skipped) parts.push(alreadyRegistered(r.skipped, '.'));
  const failed = r.errors?.length ?? 0;
  if (failed) parts.push(`${plural(failed, 'row')} could not be added.`);
  return parts.join(' ');
}

const ymd = (iso: string) => iso.slice(0, 10).split('-').map(Number) as [number, number, number];

/**
 * "76 years". A date of birth is a calendar date (stored at UTC midnight);
 * today is the society's date, so the birthday turns over at midnight IST.
 */
export function ageLabel(dob: string | null | undefined, today: Date = new Date()): string | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const [by, bm, bd] = ymd(birth.toISOString());
  const [ty, tm, td] = ymd(toDateTimeLocalValue(today));
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return `${ty - by - (hadBirthday ? 0 : 1)} years`;
}

/** The backend sends only the last four digits; the rest never leaves it. */
export function aadhaarCaption(last4: string | null | undefined): string {
  return last4 ? `XXXX XXXX ${last4}` : 'Number not given';
}

export type ResidentEditForm = {
  dateOfBirth: string;
  roleNote: string;
  emergencyName: string;
  emergencyPhone: string;
};

/**
 * The PATCH /admin/residents/:id body. An emptied field is sent as null so it
 * is cleared; leaving it out kept the old value, and nothing could be removed.
 */
export function residentEditPayload(f: ResidentEditForm): {
  dateOfBirth: string | null;
  roleNote: string | null;
  emergencyContact: { name?: string; phone?: string } | null;
} {
  const name = f.emergencyName.trim();
  const phone = f.emergencyPhone.trim();
  return {
    dateOfBirth: f.dateOfBirth || null,
    roleNote: f.roleNote.trim() || null,
    emergencyContact:
      name || phone ? { ...(name ? { name } : {}), ...(phone ? { phone } : {}) } : null,
  };
}
