/** Platform societies: the list, its actions, and the society form. */
import type { StatusTone } from '@marzi/ui-core';

import { adminPhone, adminPhoneError } from '@/lib/admins';
import { humanizeEnum } from '@/lib/display';

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  SUSPENDED: { label: 'Suspended', tone: 'warning' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export function societyStatusView(status: string): { label: string; tone: StatusTone } {
  return STATUS[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export const SOCIETY_FILTERS = ['ALL', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'] as const;
export type SocietyFilter = (typeof SOCIETY_FILTERS)[number];

/** The ?status= in the URL, if it is one the list knows. */
export function societyFilterFrom(param: string | null): SocietyFilter {
  return (SOCIETY_FILTERS as readonly string[]).includes(param ?? '')
    ? (param as SocietyFilter)
    : 'ALL';
}

/** Archived societies are left out unless asked for by name. */
export function societiesPath(filter: SocietyFilter, search: string): string {
  const p = new URLSearchParams();
  if (search.trim()) p.set('search', search.trim());
  if (filter !== 'ALL') p.set('status', filter);
  if (filter === 'ARCHIVED') p.set('includeArchived', 'true');
  const query = p.toString();
  return `/admin/societies${query ? `?${query}` : ''}`;
}

export type SocietyAction = 'suspend' | 'resume' | 'archive' | 'restore';

const ACTIONS: Record<string, SocietyAction[]> = {
  ACTIVE: ['suspend', 'archive'],
  SUSPENDED: ['resume'],
  ARCHIVED: ['restore'],
};

export function societyActions(status: string): SocietyAction[] {
  return ACTIONS[status] ?? [];
}

/** What PATCH /admin/societies/:id/restore returns. */
export type RestoreResult = { restored: boolean; reactivated?: number; accountsRestored?: boolean };

/**
 * Archiving switches every account off; restoring switches back on those who
 * were active then. For a society archived before that list was kept, nobody
 * is switched on, and the admin has to be told rather than left guessing.
 */
export function restoreOutcome(
  name: string,
  r: RestoreResult,
): { tone: 'success' | 'warning'; message: string } {
  if (r.accountsRestored === false) {
    return {
      tone: 'warning',
      message: `${name} is restored, but everyone's account is still switched off: there is no record of who was active when it was archived. Switch people back on from Residents and Staff.`,
    };
  }
  if (!r.reactivated) return { tone: 'success', message: `${name} is restored.` };
  const people = r.reactivated === 1 ? '1 person' : `${r.reactivated} people`;
  return { tone: 'success', message: `${name} is restored. ${people} can sign in again.` };
}

export type SocietyForm = {
  name: string;
  shortCode: string;
  address: string;
  city: string;
  pincode: string;
  contactEmail: string;
  contactPhone: string;
  showInDirectory: boolean;
};

export const EMPTY_SOCIETY: SocietyForm = {
  name: '',
  shortCode: '',
  address: '',
  city: '',
  pincode: '',
  contactEmail: '',
  contactPhone: '',
  // New societies are listed in the app's pre-login directory unless hidden.
  showInDirectory: true,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The limits CreateSocietyDto applies, so a form that passes here saves. */
export function societyErrors(f: SocietyForm): Partial<Record<keyof SocietyForm, string>> {
  const e: Partial<Record<keyof SocietyForm, string>> = {};
  if (f.name.trim().length < 2) e.name = 'Enter the society’s name.';
  if (!f.address.trim()) e.address = 'Enter the address.';
  if (!f.city.trim()) e.city = 'Enter the city.';
  if (!/^\d{4,8}$/.test(f.pincode.trim())) e.pincode = 'Enter the pincode, digits only.';
  if (f.shortCode.trim() && !/^[A-Za-z0-9-]{2,20}$/.test(f.shortCode.trim()))
    e.shortCode = 'Use 2 to 20 letters, numbers or dashes.';
  if (f.contactEmail.trim() && !EMAIL_RE.test(f.contactEmail.trim()))
    e.contactEmail = 'Enter an email address like office@society.in.';
  if (f.contactPhone.trim() && !/^\+?\d[\d\s-]{7,18}$/.test(f.contactPhone.trim()))
    e.contactPhone = 'Enter a phone number, or leave it blank.';
  return e;
}

export type FirstAdminForm = { name: string; phone: string; email: string };

export function firstAdminErrors(a: FirstAdminForm): Partial<Record<keyof FirstAdminForm, string>> {
  const e: Partial<Record<keyof FirstAdminForm, string>> = {};
  if (a.name.trim().length < 2) e.name = 'Enter the admin’s full name.';
  const phone = adminPhoneError(a.phone);
  if (phone) e.phone = phone;
  if (a.email.trim() && !EMAIL_RE.test(a.email.trim()))
    e.email = 'Enter an email address, or leave it blank.';
  return e;
}

const blankToUndefined = (s: string) => s.trim() || undefined;

/**
 * For POST /admin/societies. Blank optional fields are left out: the DTO
 * forbids empty strings, and shortCode is a unique column. The admin's
 * number goes as +91 and ten digits, the form sign-in looks it up by — it
 * was saved as typed, so "+91 98765 43210" could never sign in.
 */
export function createSocietyPayload(
  f: SocietyForm,
  admin: FirstAdminForm,
  csv: { flats: string; residents: string },
) {
  const body = {
    name: f.name.trim(),
    address: f.address.trim(),
    city: f.city.trim(),
    pincode: f.pincode.trim(),
    showInDirectory: f.showInDirectory,
    contactEmail: blankToUndefined(f.contactEmail),
    contactPhone: blankToUndefined(f.contactPhone),
    shortCode: blankToUndefined(f.shortCode)?.toUpperCase(),
    adminName: admin.name.trim(),
    adminPhone: adminPhone(admin.phone),
    adminEmail: blankToUndefined(admin.email),
    flatsCsv: blankToUndefined(csv.flats),
    residentsCsv: blankToUndefined(csv.residents),
  };
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Partial<
    typeof body
  >;
}

/** For PATCH /admin/societies/:id. A contact left blank is cleared. */
export function updateSocietyPayload(f: SocietyForm) {
  return {
    name: f.name.trim(),
    address: f.address.trim(),
    city: f.city.trim(),
    pincode: f.pincode.trim(),
    showInDirectory: f.showInDirectory,
    contactEmail: f.contactEmail.trim() || null,
    contactPhone: f.contactPhone.trim() || null,
  };
}

type SocietyFields = {
  name: string;
  shortCode: string | null;
  address: string;
  city: string;
  pincode: string;
  contactEmail: string | null;
  contactPhone: string | null;
  showInDirectory: boolean;
};

export function societyFormFrom(s: SocietyFields): SocietyForm {
  return {
    name: s.name,
    shortCode: s.shortCode ?? '',
    address: s.address,
    city: s.city,
    pincode: s.pincode,
    contactEmail: s.contactEmail ?? '',
    contactPhone: s.contactPhone ?? '',
    showInDirectory: s.showInDirectory,
  };
}

/** Rows under the header; blank lines, and Windows line ends, don't count. */
export function csvRowCount(text: string): number {
  return Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
}
