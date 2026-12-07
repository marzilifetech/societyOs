import type { StatusTone } from '@marzi/ui-core';

import { flatLabel, humanizeEnum } from '@/lib/display';

/**
 * What the SOS page shows, from the shapes `/sos/active`,
 * `/notices/broadcasts` and `/admin/society` return. Pure, so each rule is
 * pinned by a test rather than re-derived in JSX.
 */

/**
 * New and changed alerts arrive on the realtime connection (`sos:new`, see
 * useLiveRefresh); this poll only covers a dropped connection. The backend's
 * `sos` throttler allows 5 requests a minute — 10 s polling hit 429 in under
 * a minute — so a minute leaves the bucket for acknowledging and resolving.
 */
export const SOS_FALLBACK_POLL_SECONDS = 60;

const FALLBACK_PERIOD =
  SOS_FALLBACK_POLL_SECONDS === 60 ? 'minute' : `${SOS_FALLBACK_POLL_SECONDS} seconds`;

/** The page's description, from the same constant, so it cannot over-promise. */
export const SOS_PAGE_DESCRIPTION =
  'When someone presses SOS, every admin, building admin and staff member is alerted. ' +
  `A new alert appears here as soon as it is raised, and the page checks again every ${FALLBACK_PERIOD} in case it missed one.`;

export type SosAlert = {
  id: string;
  status: string;
  createdAt: string;
  lat?: number | null;
  lng?: number | null;
  note?: string | null;
  acknowledgedAt?: string | null;
  responseTimeSecs?: number | null;
  resident?: {
    id: string;
    name?: string | null;
    phone?: string | null;
    role?: string | null;
    resident?: { flat?: { block?: string | null; number?: string | null } | null } | null;
    staffMember?: { designation?: string | null } | null;
  } | null;
};

export type ToneView = { label: string; tone: StatusTone };

/** ACTIVE has had no response yet; ACKNOWLEDGED has, but is not over. */
export function sosStatusView(status: string): ToneView {
  switch (status) {
    case 'ACTIVE':
      return { label: 'No one has responded', tone: 'danger' };
    case 'ACKNOWLEDGED':
      return { label: 'Someone is responding', tone: 'warning' };
    default:
      return { label: humanizeEnum(status), tone: 'neutral' };
  }
}

export type RaisedBy = { name: string; kind: string; flat: string; phone: string };

/** Who pressed SOS. A staff profile makes them staff whatever their role says. */
export function sosRaisedBy(alert: SosAlert): RaisedBy {
  const person = alert.resident;
  const isStaff = person?.role === 'STAFF' || person?.staffMember != null;
  const designation = person?.staffMember?.designation?.trim();
  let kind = 'Resident';
  if (isStaff) kind = designation ? `Staff · ${designation}` : 'Staff';
  return {
    name: person?.name?.trim() || 'Unknown',
    kind,
    flat: flatLabel(person?.resident?.flat),
    phone: person?.phone?.trim() || '—',
  };
}

function coordinates(alert: SosAlert): [number, number] | null {
  return typeof alert.lat === 'number' && typeof alert.lng === 'number'
    ? [alert.lat, alert.lng]
    : null;
}

/** "12.971600, 77.594600", or null when the phone sent no location. 0 is a location. */
export function sosLocation(alert: SosAlert): string | null {
  const c = coordinates(alert);
  return c ? `${c[0].toFixed(6)}, ${c[1].toFixed(6)}` : null;
}

/** A Google Maps search for the alert's location, for whoever goes to help. */
export function mapsUrl(alert: SosAlert): string | null {
  const c = coordinates(alert);
  return c
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c[0]},${c[1]}`)}`
    : null;
}

/** "45 sec", "2 min 5 sec", "2 min"; null when no one has responded. */
export function responseTimeLabel(secs: number | null | undefined): string | null {
  if (secs == null || Number.isNaN(secs)) return null;
  const minutes = Math.floor(secs / 60);
  const seconds = Math.round(secs % 60);
  if (minutes === 0) return `${seconds} sec`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} sec`;
}

export type BroadcastSeverity = 'INFO' | 'WARNING' | 'EMERGENCY';

/**
 * Each severity, and what it does on residents' and staff phones (see
 * notice.service broadcastEmergency): only EMERGENCY uses the SOS channel and
 * takes over the screen.
 */
export function broadcastSeverityView(severity: BroadcastSeverity): ToneView & { reach: string } {
  switch (severity) {
    case 'EMERGENCY':
      return {
        label: 'Emergency',
        tone: 'danger',
        reach:
          'Rings on every resident’s and staff member’s phone like an SOS alarm, and is pinned to the top of notices.',
      };
    case 'WARNING':
      return {
        label: 'Warning',
        tone: 'warning',
        reach: 'Sent to every resident’s and staff member’s phone as an urgent notice.',
      };
    default:
      return {
        label: 'Information',
        tone: 'info',
        reach: 'Sent to every resident’s and staff member’s phone as an urgent notice.',
      };
  }
}

/** How much of the message the confirm dialog quotes; the full text is on screen behind it. */
const PREVIEW_CHARS = 160;

/** "Title. Message…" as residents will read it, for the confirm dialog. */
export function broadcastPreview(title: string, message: string): string {
  const head = title.trim();
  const body = message.trim();
  const clipped = body.length > PREVIEW_CHARS ? `${body.slice(0, PREVIEW_CHARS)}…` : body;
  return /[.!?]$/.test(head) ? `${head} ${clipped}` : `${head}. ${clipped}`;
}

/**
 * A sent broadcast's severity. The backend keeps it only as `isPinned`
 * (EMERGENCY ⇒ pinned), so information and warnings cannot be told apart.
 */
export function recentBroadcastView(notice: { isPinned?: boolean | null }): ToneView {
  return notice.isPinned
    ? { label: 'Emergency', tone: 'danger' }
    : { label: 'Information or warning', tone: 'info' };
}

export type EmergencyContact = { id: string; label: string; phone: string };

export const CONTACT_LABELS = ['Medical', 'Security', 'Admin', 'Police', 'Fire'] as const;

/** `society.config.emergencyContacts`, with anything malformed dropped. */
export function parseEmergencyContacts(
  config: Record<string, unknown> | null | undefined,
): EmergencyContact[] {
  const raw = config?.emergencyContacts;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c: unknown, idx) => {
    if (!c || typeof c !== 'object') return [];
    const { id, label, phone } = c as Record<string, unknown>;
    if (typeof label !== 'string' || typeof phone !== 'string') return [];
    return [{ id: typeof id === 'string' ? id : `c-${idx}-${phone}`, label, phone }];
  });
}

const PHONE = /^\+?[\d\s-]{3,20}$/;

/**
 * Why a contact's number cannot be saved, or null. Short service numbers
 * (100, 101, 108) are valid: they are what an emergency list holds.
 */
export function contactError(phone: string): string | null {
  const value = phone.trim();
  if (!value) return 'Enter a phone number.';
  if (!PHONE.test(value)) return 'Enter a phone number using digits only, like 108.';
  return null;
}

/** A recipient needs a name and a phone; email and role are optional. */
export function canAddRecipient(draft: { name: string; phone: string }): boolean {
  return draft.name.trim() !== '' && draft.phone.trim() !== '';
}
