# Notifications — the reliability contract

For this product a notification is not a nicety: a visitor waits at the gate
on one, an SOS reaches the guards through one. This file is how notifications
work end to end, the rules that keep them working, and the tests that hold
each rule in place. If you touch a push, read §1 and §10.

- [1. The contract](#1-the-contract)
- [2. How a push travels](#2-how-a-push-travels)
- [3. Categories](#3-categories)
- [4. Channels, priority and quiet hours](#4-channels-priority-and-quiet-hours)
- [5. iPhones: straight to Apple](#5-iphones-straight-to-apple)
- [6. Device tokens](#6-device-tokens)
- [7. Asking for permission](#7-asking-for-permission)
- [8. Tapping a notification](#8-tapping-a-notification)
- [9. The push doctor](#9-the-push-doctor)
- [10. Sending one: the rules for callers](#10-sending-one-the-rules-for-callers)
- [11. Words](#11-words)
- [12. The tests that pin each rule](#12-the-tests-that-pin-each-rule)
- [13. Operating it](#13-operating-it)

## 1. The contract

1. **Every notification gets an inbox row** (`NotificationLog`) — written
   before any send is attempted, and kept whether or not a phone is reached.
   The one exception: a reader who muted the category (a mutable one) gets
   neither a push nor a row.
2. **The inbox shows it whatever happens to the push** — `SENT`, `QUEUED`,
   `DEFERRED` and `FAILED` are all visible (`INBOX_VISIBLE_STATUSES`). A
   resident whose phone never got the push still finds the message.
3. **Every failure is recorded with its reason** in the row's `error`
   (`provider:code`, e.g. `apns:BadDeviceToken(sandbox)`) — or `no_device` when
   the reader has no phone registered, so "in the inbox only" is visible too.
4. **A temporary failure is retried**; a lost job is found by the sweep.
5. **Sending never breaks the caller.** `PushService.send` and `sendToSociety`
   never reject: a database or provider failure is logged and returned as
   counts, never thrown into the request that triggered it.

Before this, failed pushes vanished from the inbox, society-wide sends wrote no
rows when Firebase was down, nothing retried, and every iPhone token was
rejected — all invisible to tests that mocked the senders.

## 2. How a push travels

```
caller ─► PushService.send / sendToSociety
            │  recipients + preferences, in one batched query each
            │  quiet hours? (§4) ─► DEFERRED row + delayed job
            │  inbox row: QUEUED  (a muted category: no push, no row)
            ▼
          devices ─► classifyToken():  64–200 hex chars ─► APNs (§5)
                                        anything else    ─► FCM
            ▼
          outcome per device ─► row SENT, or FAILED with provider:code
            │  transient failure ─► retry job (same row)
            ▼
          orphan sweep, every 60 s ─► lost QUEUED / overdue DEFERRED rows resent
```

| Status     | Means                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| `QUEUED`   | Written, being sent or waiting for a retry                                                                  |
| `DEFERRED` | Held for quiet hours; sent after 07:00 IST                                                                  |
| `SENT`     | At least one phone accepted it — or the reader has none (`error: no_device`) and it is in their inbox       |
| `FAILED`   | No device accepted it; `error` says why                                                                     |
| `SKIPPED`  | A held quiet-hours push not sent after all: by 07:00 the reader had muted the category, or no longer exists |

**Retries.** After a transient failure (provider outage, throttling, a
network error) the same row is retried: emergencies at 1, 2, 4, 8 and 16
seconds; everything else at 5 s, 15 s, 45 s, 2¼ min and 6¾ min — about ten
minutes in all. A dead token is never retried; with no queue available the row
is marked `FAILED` at once.

**The sweep** runs every 60 seconds in one process at a time (a Redis lock).
It resends `QUEUED` rows older than two minutes whose job was lost, and
`DEFERRED` rows whose 07:00 has passed — on the same row, so nothing is sent
twice.

The queue is BullMQ (`push-deferred`) on Redis, configured for append-only
persistence (`infra/instance/docker-compose.yml`) so a restart does not drop
held pushes. Production takes that setting when its Redis is recreated (§13).

## 3. Categories

Every push carries a **category** from the registry in
`backend/src/common/notification/notification-categories.ts`:

`visitors_gate`, `deliveries`, `daily_help`, `family_vehicle`, `complaints`,
`notices`, `notices_urgent`, `community`, `payments_dues`, `emergency_sos`,
`staff_tasks`, `staff_help_requests`, `approval_results`, `account_auth`.

Each entry sets its Android channel, its coarse type (`MARKETING`, `DELIVERY`,
`EMERGENCY`), the label and description residents see in their settings,
whether it is on by default, whether it can be muted (`mutable: false` is
force-on — `emergency_sos`, `account_auth`), whether it carries action buttons,
and which audiences receive it.

- **An unregistered key is a compile error** (`category: SendableCategory`).
  Unregistered keys used to fall back to the lowest priority, be held
  overnight, and be impossible to mute.
- `billing` is accepted as an alias of `payments_dues`, because the payment
  reminder that sends it is not changed without approval.
- **Adding a category**: an entry in `CATEGORY_KEYS` and in the registry (a spec
  checks they match), on a channel both apps create, with a label a resident
  would understand.

## 4. Channels, priority and quiet hours

**Android channels.** Seven, created by **both apps at launch, before sign-in**
— a push that arrives before its channel exists is filed under a fallback
channel whose importance the app does not control:

| Channel          | For                                                       | Importance                   |
| ---------------- | --------------------------------------------------------- | ---------------------------- |
| `emergency_sos`  | SOS                                                       | Max; bypasses Do Not Disturb |
| `approvals`      | Visitor, delivery, help and task approvals; their results | High                         |
| `deliveries`     | Parcels and delivery agents                               | High                         |
| `notices_urgent` | Admin broadcasts about water, power, safety               | High                         |
| `community`      | Notices, events, polls, welfare — and FCM's default       | Default                      |
| `payments`       | Dues                                                      | Default                      |
| `system`         | Sign-in, app updates                                      | Default / low                |

**iPhones** get an interruption level instead: `time-sensitive` for SOS and
deliveries; `critical` only once Apple grants the Critical Alerts entitlement
and `APNS_CRITICAL_ALERTS=true`.

**Quiet hours, 22:00–07:00 IST.** Ordinary pushes are held (`DEFERRED`) and sent
at 07:00. **Never held**: anything critical, anything asking for a decision
(it has action buttons), an actionable category, or a force-on one. If the
queue is unavailable, a held push is sent at once — a late-night buzz is better
than a lost message.

## 5. iPhones: straight to Apple

The backend sends iPhone pushes **directly to APNs** (HTTP/2, a token-signed
ES256 JWT from the team's `.p8` key), not through Firebase, which rejected the
apps' raw APNs tokens. Existing installs start receiving pushes with no app
update.

- **Topic per app**: the resident or the staff bundle id, from the device's app
  type; if Apple says the token belongs to the other app, the other topic is
  tried once.
- **Production and sandbox**: tried in `APNS_ENV_ORDER`, and the environment
  that accepted a token is remembered for 30 days (Redis,
  `apns:env:<sha256 of the token>`). A token is dead only when Apple says
  `Unregistered`, or both environments reject it.
- **Never delete a token over our own mistake**: payload and configuration
  errors leave tokens alone; throttling and Apple outages are transient.
- **The payload carries `data` under a top-level `body` key**: expo-notifications
  on iOS reads a remote push's data from `userInfo["body"]`, so without it a tap
  on an existing install routes nowhere.
- A gate prompt expires after 30 minutes (nobody is still waiting); anything
  else after a day. The provider JWT is cached and re-signed once when Apple
  says it expired.
- **Switches**: `APNS_KEY_P8_BASE64`, `APNS_KEY_ID`, `APNS_TEAM_ID`, the two
  topics, `APNS_ENV_ORDER`, `APNS_CRITICAL_ALERTS`, and `PUSH_APNS_ENABLED`
  (`false` is the rollback). The secret is installed with
  `infra/instance/set-apns-secret.sh`.

## 6. Device tokens

- **Registered after permission is granted**, to `POST /notifications/devices`
  (keyed on the token: a token that moves to another user moves with it).
- **Re-registered** on every return to the foreground (resident-app) and when
  Firebase rotates the token (staff-app), de-duplicated so it costs nothing when
  nothing changed. resident-app retries a failed registration at 2, 10 and 30
  seconds.
- **Released on sign-out** — every kind of sign-out, including a forced one —
  through `POST /notifications/devices/release`, which needs no session
  (holding the token proves possession) and is rate-limited. On a shared guard
  phone, the next guard's pushes are theirs alone.
- **Removing a device also clears the legacy `User.fcmToken`**, which push still
  reads.
- A dead token (§5, or Firebase's `Unregistered`) is removed when a send
  reports it.

## 7. Asking for permission

Both apps follow one set of rules, in `@societyos/mobile-core`
(`onboardNotifications` / `useNotificationOnboarding`):

1. Create channels and action categories first.
2. Granted → register, every time (tokens rotate).
3. Ask only while the OS says "undetermined" and can still ask; after a "no",
   Android 13+ shows nothing, so asking again would look broken.
4. A return to the foreground only registers; it never prompts.
5. Never throw — notification setup must not break app start.

The ask comes from the OS's own dialog, right after sign-in. staff-app then
offers, once, to exempt the app from battery optimisation, because an
optimised app's pushes arrive late on budget Android phones. There is no
`Constants.isDevice` check anywhere: expo-constants 18 removed it, and the
check silently failed on every real phone (a lint error now).

## 8. Tapping a notification

- Every push carries a `type` and the id of the thing it is about;
  mobile-core's `readNotificationData` reads them the same way on both
  platforms.
- **Each type routes to its screen** — the visitor, the request, the notice;
  `SOS_ACKNOWLEDGED` to the live SOS screen, `SOS_RESOLVED` to SOS history.
- **A tap from a closed app** is held until the router is ready
  (`createDeferredNavigator`), then followed; a sign-out drops it.
- Action buttons (Approve / Deny) work on iPhone notifications. Android shows
  them only for data-only pushes, which is the next step (behind a backend
  flag, after a device test).

## 9. The push doctor

| Route                                | Who                                          | Shows                                                                                                                                       |
| ------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/notifications/diagnostics`  | the signed-in user                           | their own phones (by token suffix only), the last outcomes, provider status                                                                 |
| `POST /v1/notifications/test`        | the signed-in user, 3/min                    | sends a test to each of their phones and returns the result per phone                                                                       |
| `GET /v1/admin/notifications/health` | admins with reports access, own society only | device coverage by role, status counts, the commonest errors                                                                                |
| `GET /readyz`                        | deploys and monitors                         | `push.fcm` and `push.apns` separately; a deploy fails when the database or Redis is down, and warns when push is degraded (no APNs key yet) |

**Test my notifications** is built in both apps: Settings → Test my
notifications (resident; off on iOS until iPhones receive pushes, see
`src/lib/features.ts`) and Settings → Notifications → Test notifications
(staff). It is one flow, shared:

- `runPushSelfTest` (`@societyos/mobile-core`): permission first — the test
  is not sent while notifications are off, and the OS dialog is shown only
  while the OS still can; then a **forced** re-registration (the in-process
  "already registered" cache is skipped, because the server may have dropped
  the row); then `POST /v1/notifications/test`. A 429 is "wait a minute", not
  "try again". It never throws.
- `classifyPushFailure` turns each phone's `provider:code` into advice:
  expired, service busy, our side, unknown. `describeSelfTest` writes the
  words; the code stays on its own small line for support.
- `NotificationSelfTest` (`@marzi/ui-native`) lays it out — this phone first,
  each phone's result in words, the advice never clamped.

It is never a local notification: that proves only that the phone can draw
one. The admin health card is still to come; its route is live.

## 10. Sending one: the rules for callers

- **Call `PushService.send` or `sendToSociety`**, with a registered category.
  They never reject; read the returned summary when the outcome matters (SOS
  logs at error level when no device was reached).
- **Never `.catch(() => {})` a send.** If a send is fire-and-forget, its
  failure is still logged. (17 silent `.catch(() => undefined)` callbacks
  remain in `backend/src`; see ENGINEERING-PRINCIPLES.md §3.)
- **Mark what cannot wait**: `critical` for emergencies; action buttons for a
  decision. Both skip quiet hours and mutes.
- **Send to people, not rows.** A resident is reached through their user id —
  the admin bulk message once sent to 0 because it passed `Resident.id`.
- **A broadcast says what it did**: recipients, phones reached, in-app only,
  failed — admin-web shows "Delivered to 212 phones; 18 will see it in the app."

## 11. Words

- **The title says what happened; the body says what to do**: "Ravi is at the
  gate" / "Approve or deny within 30 minutes".
- **Names, not roles or ids**; no codes; plain language (UX-50PLUS.md §3).
- **Short.** The tray shows two lines: titles are clipped at 120 characters and
  bodies at 900 (`clampForPush`); the full text stays in the inbox.
- Something with a deadline says the deadline.

## 12. The tests that pin each rule

| Rule                                                             | Test                                                                                                                                                        |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An inbox row with no devices                                     | push.service.spec — "still writes the in-app inbox row when the user has no devices"                                                                        |
| Failed and queued rows are in the inbox and the badge            | inbox.service.spec — "lists failed and queued notifications alongside sent ones"                                                                            |
| Retries: emergencies in seconds; never a dead token; same row    | push.service.spec — "retries an emergency within seconds", "does not retry a dead token", "a successful retry updates the same row"                         |
| The sweep resends lost and overdue rows, one process at a time   | push.service.spec — "gives a QUEUED row whose retry job was lost…", "delivers a quiet-hours row…", "does nothing when another process holds the sweep lock" |
| Quiet hours defer, never drop, never hang                        | push.service.spec — "writes a DEFERRED log row…", "sends immediately… when the queue is down", "does not hang…"                                             |
| A decision is never muted                                        | push.service.spec — "never lets a category mute suppress a push that asks for a decision"                                                                   |
| A broadcast never rejects                                        | push.service.spec — "sendToSociety resolves with zero counts… when the database fails"                                                                      |
| Hex tokens go to Apple, never Firebase                           | apns.sender.spec — "sends 64+ hex characters to APNs…"; push.service.spec — "routes a legacy User.fcmToken that is really an APNs token to Apple"           |
| Environments, topics, dead tokens, transient errors              | apns.sender.spec (all), apns.client.spec (JWT, reconnect, network failure)                                                                                  |
| `data` under `body`; expiry; priority; size limits               | push-message.spec                                                                                                                                           |
| The registry and its channels                                    | notification-categories.spec                                                                                                                                |
| Device upsert, release, legacy column                            | devices.service.spec                                                                                                                                        |
| The doctor shows only your phones; health is society-scoped      | diagnostics.service.spec                                                                                                                                    |
| Registration without `isDevice`; release on sign-out             | staff-app `push-registration.test.ts`, `permissions.test.ts`                                                                                                |
| Retries, foreground registration, channels at launch, tap routes | resident-app `push-registration.test.ts`, `push-routing.test.ts`                                                                                            |
| The onboarding rules                                             | mobile-core `notification-onboarding.test.ts`                                                                                                               |
| No `Constants.isDevice`                                          | eslint-config `marzi-plugin.test.js`                                                                                                                        |

## 13. Operating it

**When someone says notifications do not work:**

1. Their row in `GET /v1/notifications/diagnostics`: is a phone registered?
   What did the last sends return?
2. `POST /v1/notifications/test` from their account: which phone fails, and
   with what code?
3. `/readyz`: is the provider (`push.fcm`, `push.apns`) up?
4. For a whole society: `GET /v1/admin/notifications/health`.

**Rollback**: `PUSH_APNS_ENABLED=false` stops direct APNs sends without a
deploy of new code.

**Still open** (recorded here so they are not forgotten):

- The APNs `.p8` key is not installed yet — iPhone pushes need it.
- Marking historical `FAILED` rows as read (so badges do not jump when the
  inbox starts showing them) is a one-off SQL waiting for approval
  (`backend/scripts/ops/mark-historical-failed-read.sql`).
- Recreating production Redis with persistence needs a quiet hour and
  approval.
- Android action buttons and the admin health card are the next steps.
- Resident's "Test my notifications" is off on iOS until an iPhone passes it
  against production with the APNs key installed.
