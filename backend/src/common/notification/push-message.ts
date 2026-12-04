import { createHash } from 'node:crypto';

import {
  getCategory,
  getNotificationType,
  type NotificationType,
  type SendableCategory,
} from './notification-categories';

/**
 * Provider-neutral rendering of a push, and its APNs form.
 *
 * `renderPush` decides everything that does not depend on the provider —
 * clamped text, coarse type, Android channel, priority, collapse tag, gate
 * prompt expiry, the data dictionary the app receives. `PushService` turns it
 * into an FCM message (Android) and `toApns` into a direct APNs request (iOS).
 */

export interface PushNotificationAction {
  id: string;
  title: string;
  destructive?: boolean;
}

export interface PushNotification {
  title: string;
  body: string;
  /**
   * Registered category (see CATEGORY_KEYS): drives channel, priority, quiet
   * hours and the user's opt-out. An unregistered key does not compile.
   */
  category?: SendableCategory;
  /** Critical messages (e.g. SOS) bypass quiet hours and category opt-out. */
  critical?: boolean;
  /** Optional rich image (Android BigPicture / iOS NSE attachment). */
  imageUrl?: string;
  /** Optional action buttons; rendered client-side from a data-only payload. */
  actions?: PushNotificationAction[];
  /** FCM collapse key (Android) / apns-collapse-id (iOS) for deduping. */
  collapseKey?: string;
  /**
   * When true (or when `actions` are present) the message is sent data-only and
   * high-priority — no top-level `notification` block — so the client builds the
   * notification + action buttons itself.
   */
  dataOnly?: boolean;
}

/**
 * NotificationLog statuses the inbox lists and the unread badge counts:
 * everything sent to the user, whatever happened to the push. FAILED used to
 * be left out, so a failed push vanished from the app as well. SKIPPED rows
 * are categories the user muted. The OS badge uses the same set, so the
 * number on the icon matches the inbox.
 */
export const INBOX_VISIBLE_STATUSES = ['SENT', 'DEFERRED', 'QUEUED', 'FAILED'] as const;

/** A gate approval prompt is pointless after ~30 min — let FCM/APNs drop it. */
export const GATE_PROMPT_TTL_MS = 30 * 60 * 1000;

/** Categories whose action buttons answer someone waiting at the gate. */
const GATE_PROMPT_CATEGORIES = new Set(['visitors_gate', 'deliveries']);

/** Anything that is not a gate prompt stays deliverable for a day (APNs keeps it while offline). */
const DEFAULT_APNS_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * What a push carries of the title/body. FCM rejects messages over 4 KB, and
 * the body travels twice in data-only mode (data + notification). The full
 * text stays in the inbox row; the tray only ever shows a couple of lines.
 */
export const PUSH_TITLE_MAX = 120;
export const PUSH_BODY_MAX = 900;

export function clampForPush(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * A push that asks the recipient to DECIDE something (it carries action
 * buttons: approve a visitor, accept a task). Someone is waiting on the
 * answer, so it is never held for quiet hours and never suppressed by a
 * category mute.
 */
export function requiresResponse(notification: PushNotification): boolean {
  return !!notification.actions && notification.actions.length > 0;
}

export interface RenderedPush {
  title: string;
  body: string;
  type: NotificationType;
  /** Android channel; also the iOS thread-id. */
  channelId: string;
  dataOnly: boolean;
  hasActions: boolean;
  highPriority: boolean;
  /** Collapse tag: newer push for the same record replaces the older one. */
  tag?: string;
  imageUrl?: string;
  /** iOS action group (`aps.category`). */
  apnsCategory?: string;
  /** Sound for iOS; undefined for MARKETING (silent). */
  sound?: 'default';
  /** Epoch ms after which the push is useless (gate prompts only). */
  expiresAt?: number;
  /** The data dictionary the app receives, exactly as FCM sends it. */
  data: Record<string, string>;
}

/** The Android channel a coarse type falls back to when its category names none. */
const CHANNEL_FOR_TYPE: Record<NotificationType, string> = {
  EMERGENCY: 'emergency_sos',
  DELIVERY: 'deliveries',
  MARKETING: 'community',
};

export function renderPush(
  full: PushNotification,
  data?: Record<string, string>,
  now: number = Date.now(),
): RenderedPush {
  const title = clampForPush(full.title, PUSH_TITLE_MAX);
  const body = clampForPush(full.body, PUSH_BODY_MAX);
  // `critical` is a hard override: route through the EMERGENCY pipeline
  // regardless of category.
  const type: NotificationType = full.critical
    ? 'EMERGENCY'
    : getNotificationType(full.category ?? data?.type);

  // Channel ids mirror the apps' channel registrations. The channel owns the
  // Android sound + vibration + importance.
  const category = full.category ? getCategory(full.category) : undefined;
  const channelId: string = full.critical
    ? 'emergency_sos'
    : (category?.channelId ?? CHANNEL_FOR_TYPE[type]);

  const hasActions = requiresResponse(full);
  const dataOnly = !!full.dataOnly || hasActions;
  // High priority for anything except MARKETING — DELIVERY + EMERGENCY need
  // to wake the device instead of being batched in doze.
  const highPriority = type !== 'MARKETING' || dataOnly;

  // Time-boxed relevance applies to gate approval prompts only; a parcel
  // notice or a task assignment must survive an offline half hour.
  const expiresAt =
    hasActions && full.category && GATE_PROMPT_CATEGORIES.has(full.category)
      ? now + GATE_PROMPT_TTL_MS
      : undefined;

  let appData: Record<string, string>;
  if (dataOnly) {
    appData = { ...(data ?? {}), title, body, channelId, group: channelId };
    if (full.imageUrl) appData.imageUrl = full.imageUrl;
    if (hasActions) appData.actions = JSON.stringify(full.actions);
  } else {
    appData = { ...(data ?? {}), group: channelId };
  }

  return {
    title,
    body,
    type,
    channelId,
    dataOnly,
    hasActions,
    highPriority,
    tag: full.collapseKey,
    imageUrl: full.imageUrl,
    apnsCategory: (data?.actionGroup as string | undefined) ?? full.category,
    sound: type === 'MARKETING' ? undefined : 'default',
    expiresAt,
    data: appData,
  };
}

/** Apple's limit for a regular notification payload. */
const APNS_MAX_PAYLOAD_BYTES = 4096;
const APNS_COLLAPSE_ID_MAX_BYTES = 64;

/** Keys the app routes on; never trimmed to make a payload fit. */
const ROUTING_KEYS = new Set([
  'type',
  'entityId',
  'actionGroup',
  'actions',
  'route',
  'group',
  'channelId',
]);

export interface ApnsPayload {
  aps: {
    alert: { title: string; body: string };
    badge?: number;
    sound?: string;
    'thread-id': string;
    category?: string;
    'interruption-level': 'critical' | 'time-sensitive' | 'active';
    'mutable-content'?: 1;
  };
  /** Read by expo-notifications on iOS as `content.data`. */
  body: Record<string, string>;
  [key: string]: unknown;
}

export interface ApnsMessage {
  payload: ApnsPayload;
  headers: Record<string, string>;
}

/**
 * The direct-APNs request for a rendered push.
 *
 * - `body` holds the data dictionary: expo-notifications reads remote
 *   notification data from `userInfo["body"]`. A top-level copy is added for
 *   any other reader, and dropped first if the payload is too large.
 * - `critical` interruption needs Apple's critical-alerts entitlement; without
 *   it the system refuses the level, so emergencies use `time-sensitive` until
 *   `criticalAlerts` is switched on.
 * - `content-available` is not sent: nothing on the phone handles background
 *   wakes, and the resident app lacks the remote-notification background mode.
 */
/**
 * How hard an iPhone interrupts: an emergency is `critical` only once Apple has
 * granted the entitlement, else `time-sensitive`, as is a delivery; the rest
 * are `active`.
 */
function interruptionLevel(
  type: NotificationType,
  criticalAlerts: boolean,
): ApnsPayload['aps']['interruption-level'] {
  if (type === 'EMERGENCY') return criticalAlerts ? 'critical' : 'time-sensitive';
  return type === 'DELIVERY' ? 'time-sensitive' : 'active';
}

export function toApns(
  push: RenderedPush,
  opts: { badge?: number; criticalAlerts: boolean; now?: number },
): ApnsMessage {
  const now = opts.now ?? Date.now();
  const level = interruptionLevel(push.type, opts.criticalAlerts);

  const headers: Record<string, string> = {
    'apns-push-type': 'alert',
    'apns-priority': push.highPriority ? '10' : '5',
    'apns-expiration': String(Math.floor((push.expiresAt ?? now + DEFAULT_APNS_TTL_MS) / 1000)),
  };
  if (push.tag) headers['apns-collapse-id'] = collapseId(push.tag);

  const data: Record<string, string> = { ...push.data };
  let alertBody = push.body;
  const build = (withTopLevelCopy: boolean): ApnsPayload => ({
    ...(withTopLevelCopy ? data : {}),
    aps: {
      alert: { title: push.title, body: alertBody },
      ...(push.sound ? { sound: push.sound } : {}),
      ...(opts.badge !== undefined ? { badge: opts.badge } : {}),
      'thread-id': push.channelId,
      ...(push.apnsCategory ? { category: push.apnsCategory } : {}),
      'interruption-level': level,
      ...(push.imageUrl ? { 'mutable-content': 1 as const } : {}),
    },
    // Last, so a data key named `body` or `aps` can never replace these.
    body: data,
  });
  const size = (p: ApnsPayload) => Buffer.byteLength(JSON.stringify(p));

  let payload = build(true);
  if (size(payload) <= APNS_MAX_PAYLOAD_BYTES) return { payload, headers };

  payload = build(false);
  // Still too big: halve the longest non-routing data value, then the alert
  // body, until it fits. The full text is in the inbox either way.
  for (let i = 0; i < 40 && size(payload) > APNS_MAX_PAYLOAD_BYTES; i += 1) {
    const longest = Object.keys(data)
      .filter((k) => !ROUTING_KEYS.has(k) && data[k].length > 32)
      .sort((a, b) => data[b].length - data[a].length)[0];
    if (longest) data[longest] = clampForPush(data[longest], Math.floor(data[longest].length / 2));
    else alertBody = clampForPush(alertBody, Math.max(32, Math.floor(alertBody.length / 2)));
    payload = build(false);
  }
  return { payload, headers };
}

function collapseId(tag: string): string {
  if (Buffer.byteLength(tag) <= APNS_COLLAPSE_ID_MAX_BYTES) return tag;
  return createHash('sha256').update(tag).digest('hex'); // 64 ASCII bytes
}
