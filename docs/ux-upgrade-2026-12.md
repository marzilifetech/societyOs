# Experience upgrade, December 2026 — what changed, journey by journey

The record of the experience-v2 release: what a resident, a guard and a
society office now see differently, where each change is live, and what is
still open. The rules behind the changes are in
[docs/guidelines/](guidelines/README.md) (UX-50PLUS.md for the senior-first
patterns, COMPONENTS.md for the parts).

## Where it is live

| Surface                        | How it ships                 | State on 7 Dec 2026                                |
| ------------------------------ | ---------------------------- | -------------------------------------------------- |
| Backend                        | every push to `main` deploys | live (`main` 56fb7872)                             |
| admin-web, including `/care`   | Amplify builds `main`        | live                                               |
| Resident app (Android and iOS) | a store build                | built locally (1.0.19, build 25); not yet uploaded |
| Staff app (Android and iOS)    | a store build                | not yet built for the stores                       |

So every app-side change below reaches phones only with the next store
release. Backend fixes that need no app change (inbox, retries, reminders,
tenancy) are already live for every installed version.

## Resident app

**Home.** Action first: what needs the resident now (a visitor at the gate,
dues, open requests), then large labelled tiles. Less empty space between
sections. Asks once whether to make text and buttons bigger (senior mode),
and the choice stays on the Profile tab.

**Gate approval.** One card with the visitor, the purpose and when they
arrived; Approve and Deny the same size. The floating card and the delivery
takeover say a failure in place instead of in a system alert. The waiting
pill updates the moment the server says so, instead of every 20 s.

**SOS.** On the design system, with the history of past alerts; an open
alert can be closed by the person who raised it.

**Requests and complaints.** Concierge, help requests, services and
complaints share one tracker that says when the request last changed. A
half-written complaint or request survives Back and a closed app.
Cancelling asks in the app's own dialog.

**Payments (look only, office payment unchanged).** Maintenance shows the
total outstanding, an overdue banner, and "Please pay at the society
office"; each bill has a breakdown, its payments and, once paid, the
receipt. Deliveries (newspaper, milk) can be added, paused, resumed and
stopped, with a confirmation before stopping.

**Notifications.** The inbox lists everything sent, including pushes that
failed to reach the phone. Settings has "Test my notifications", which sends
a real push through the server and reports phone by phone.

**Everything else on the design system.** Amenities and bookings (with the
times still free), canteen (menu, dish, pre-order, rating), community feed
and posts, domestic help, family, vehicles, emergency contacts (family
first), parking (guest cars), laundry, housekeeping (cancel and rate),
meetings and votes (confirmed first), document requests, feedback (with the
office's reply), notices, birthdays, profile and settings, sign-in. Each says
when it could not load, with Try again, instead of showing an empty list.

**Not yet migrated, and not reachable.** Medical, health and property stay
behind the unfinished-screens gate.

## Staff app

**Every live screen on the design system, in light and dark** (dark for night
duty): sign-in, Home, Tasks and task steps, Duty (check-in and the month
calendar), visitor approvals, Add Entry, waiting for the resident, QR scan,
SOS and the alert list, help requests, housekeeping, laundry pickup, leave,
shifts and late arrival, salary slips, reviews, documents, notices,
notifications inbox, settings and profile.

**Things a guard will notice.**

- Push notifications now arrive on real phones. Registration used to be
  skipped on every device.
- Check-in problems (outside the society, location off) show on the Duty card
  with the one action that fixes them, not in a system alert.
- The resident's answer appears at the gate the moment it lands; SOS alerts
  appear when the server announces them.
- Each day on the attendance calendar says its date and status to a screen
  reader ("2 December, Late"); the legend now includes Half day.
- Photo limits and camera failures are told in a toast.
- Sign-out releases the phone's push token, so a shared phone stops getting
  the previous guard's alerts.

## Society office (admin-web)

- **Every page on the design system**, in the Marzi look: maroon pill
  actions, Bricolage type, warm surfaces. The one exception is the staff
  detail page, which is waiting on a decision.
- **Dialogs.** Confirmations are the console's own dialogs, not browser boxes.
  Every form field is named by its label.
- **Live updates.** List filters live in the URL, so Back, reload and a shared
  link keep the view. SOS alerts and the dashboard's SOS card appear the
  moment an alert is raised.
- **Notices.** The Notices page has a notification-delivery card.
- **Offline.** One offline strip, mounted once. It used to show twice.
- **`/care`, the resident portal opened from the app.** It uses the same
  components and the senior scale as the app.

## Notifications that always work

- **iPhones.** The backend sends to iPhones through Apple (APNs) directly. It
  switches on when the APNs key is installed; until then iPhones get in-app
  notifications only, and `/readyz` says so.
- **Every notification reaches the inbox**, whatever happened to the push.
  A push that failed for a temporary reason is retried, and a sweeper
  re-sends ones that were stranded. Redis is configured to keep its queue
  across a restart; that takes effect when the production container is
  recreated (still open, below).
- **Reminders** are sent once, bounded, in India time. Building admins hear
  about new sign-ups.
- **Live connections** go only to approved accounts.

## Performance

- **Measuring.** Request logs carry the route; runtime metrics are logged
  every minute; a latency report reads them. k6 scenarios cover the four main
  journeys on a local stack.
- **Admin lists read less.** They select only the fields they send. The
  residents, complaints and service-request lists accept optional paging;
  without `limit` they return the whole list, as every installed build
  expects.
- **Fewer polls.** Polling gave way to live events where a screen waits on
  someone else: the gate, SOS, the waiting-visitor pill.
- **No Rust rewrite.** The thresholds that would justify one are written
  down, and current load is far below them.

## Still open

| Item                                          | Waiting on                                                           |
| --------------------------------------------- | -------------------------------------------------------------------- |
| iPhone push                                   | the APNs `.p8` key and key ID                                        |
| Store uploads (both apps, both stores)        | Play key, Xcode sign-in, the Marzi Staff record in App Store Connect |
| Admin staff detail page on the design system  | a decision (it includes salary slips)                                |
| A receipt for a bill paid in several payments | a payments decision (it shows the first)                             |
| admin-web reading the lists page by page      | not started; the backend already supports it                         |
| Staff app's unused old UI kit                 | approval to drop its snapshot entries                                |
| Staff offline queue (no screen uses it)       | a decision to wire it up or delete it                                |
| Redis keeping its queue on production         | recreating the container at a quiet hour (a production change)       |
