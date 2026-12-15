# Experience upgrade, December 2026 — what changed, journey by journey

The record of the experience-v2 release: what a resident, a guard and a
society office now see differently, where each change is live, and what is
still open. The rules behind the changes are in
[docs/guidelines/](guidelines/README.md) (UX-50PLUS.md for the senior-first
patterns, COMPONENTS.md for the parts).

## Where it is live

| Surface                        | How it ships                 | State on 14 Dec 2026                                                                                |
| ------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------- |
| Backend                        | every push to `main` deploys | live to `main` a0a3037b; 17 commits on `release/experience-v2` wait for the deploy (see Still open) |
| admin-web, including `/care`   | Amplify builds `main`        | live, with the `/staff-app` download page                                                           |
| Resident app (Android and iOS) | a store build                | 1.0.22 (28) built locally; not yet uploaded                                                         |
| Staff app, direct APK          | `/staff-app` download page   | 1.0.11 (14) published; the staff features of 13–14 Dec below are in the next build                  |
| Staff app, Google Play and iOS | a store build                | 1.0.11 (14) built; Play resubmission and the App Store record pending                               |

So every app-side change below reaches phones only with the next build.
Backend fixes that need no app change (inbox, retries, reminders, tenancy)
reach every installed version as soon as they are deployed.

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
receipt — for the latest payment that went through, not whichever the
server listed first. Deliveries (newspaper, milk) can be added, paused, resumed and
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
  actions, Bricolage type, warm surfaces. The staff detail page was last;
  it moved look-only, with its salary slips now a table.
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
  re-sends ones that were stranded. Production Redis keeps its queue, and the
  record of signed-out sessions, across a restart (append-only file on a
  volume, live since 6 Dec).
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

## Second round, 8–14 December

### Resident app

**Events are Marzi's events.** The Events tab, the Home tile and the Profile
row open Marzi's own events; the society events tab is gone from the
resident app. Old links and old notifications about society events open
Marzi's events. Societies still run their events in admin-web, but residents
are no longer sent pushes about them.

**Booking a paid Marzi event without typing the phone again.** Book asks the
server for a signed link (`POST /marzi-events/:id/booking-link`, the same
self-sign link the WhatsApp journey uses) and opens marzi.life on the event's
register page, already signed in; the caption says so. If the link cannot be
made, Book opens the plain booking page instead. The signed link needs the
channel key on the server (installed with
`infra/instance/set-marzi-channel-key.sh`); the review test numbers always
get the plain page. Free events still book inside the app.

**Sign-in is the phone number and the code.** No fingerprint or phone-PIN
offer after the code, and no prompt when the app opens. The library and the
fingerprint permissions are gone from the build.

**Told when something happens at the gate** (with the next deploy):

- _A missed delivery._ A delivery nobody answered within 30 minutes gets one
  more notification, "You missed a delivery from Amazon"; tapping it opens
  the request, which can still be answered if the courier is waiting.
- _Daily help arrived._ When the guard lets an approved helper in, the flat
  is told ("Sunita Devi (cook) came in") and the day is marked present in
  Daily help.

**The gate card** no longer floats over every tab for a visitor from hours
ago.

### Staff app: outside Google Play

The staff app can be installed from a download page,
[`/staff-app`](../apps/admin-web/src/app/staff-app) on the admin-web site:
a large Download for Android button, a link for older phones, the version,
size and checksum, a QR code and three install steps. Google Play stays as
the second route. A phone that has the Play version uninstalls it once
first (the two are signed by different keys). An APK install's Update
button opens the download page, never Play. The doctor portal ships in the
APK only. Release, rollback and hosting are in
[apk-distribution.md](../apps/staff-app/store/android/apk-distribution.md).

### Staff app: the BRD, feature by feature

Each feature below is written against the BRD clause it serves. The map is
[brd-coverage.json](../apps/staff-app/brd-coverage.json); a test fails if a
clause is missing or a "done" clause names a test that does not exist.
58 of the 66 clauses are done, 3 partial, 3 belong to admin-web or the
resident app, and 2 are blocked (see Still open).

**At the gate (security staff).** Home has a tile for each of these (Add
entry is the floating button):

- _Gate log_: who is inside now (with how long), who came today, who is
  expected; Check out asks first.
- _Enter code_: type the visitor's six-digit pass code when the QR will not
  scan.
- _Add entry_ also logs a cab (company and vehicle), a service visit (trade)
  or daily help (role); the resident's notification names the kind.
- _Parcels_: what is waiting and what was handed over; logging one takes the
  flat, the courier and a photo.
- _Parking_: guest cars inside, logging one in (the plate is stored without
  spaces), letting one out.
- _Rounds_: start a patrol round, a running clock, complete it with notes.
- _Report incident_: what kind, how serious, what happened. A high or
  critical incident reaches the society's admins.
- _Daily help_ (with the next deploy): the helpers residents said may come
  in without a call, searchable by name or flat. Let in names the flat
  first, then tells it.

**Tasks.** A task says who asked, from which flat and what is wrong, with a
call button. "Can't do this" sends an assigned task back with a reason. Notes
on a task say who wrote them and when. Photos can be added while the work is
in progress, not only before and after. A resident's rating reaches the
staff who did the work, with a notification, and shows in Reviews.

**Attendance.** Hours worked today, this week and this month. A month's
attendance exports as a CSV file. Checking out before the shift ends asks
why.

**Community.** Profile links to Messages, Training, Recognition and Notices,
each on the design system:

- _Messages_: each group shows its last message and who sent it; every
  message names its sender and time; a message that fails to send keeps its
  words; older messages load 50 at a time.
- _Training_: the office's guides by topic, searchable; documents open on the
  phone, videos play in the app.
- _Recognition_: kudos from the office and colleagues, "For you", and
  sending kudos to a colleague of the same society.

**Doctor portal** (APK only). Reads and saves the doctor's own record and
schedule; today's appointments start from today in India.

**Everything else.** Laundry pickups for housekeeping staff. Data saver sends
smaller photos. The permission help names the app as the phone lists it. Ten
strings that showed in English in every other language are translated
(machine translations, to be reviewed). The offline queue keeps, retries and
reports work reliably. The PIN keyboard comes back after it was closed.

## Still open

| Item                                                     | Waiting on                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Deploy of `release/experience-v2` (17 commits)           | approval to fast-forward `main`; it carries the kudos tenancy fix, Messages, Daily help, missed deliveries |
| Staff app 1.0.12 (APK and Play)                          | the deploy first: its new screens call routes production does not have yet                                 |
| Resident 1.0.22 (28) upload                              | Play and App Store uploads                                                                                 |
| Booking a paid event signed in, on a real phone          | the channel key confirmed on the server; a walk-through with a verified resident                           |
| iPhone push                                              | the APNs `.p8` key and key ID                                                                              |
| Store uploads (both apps, both stores)                   | Play key, Xcode sign-in, the Marzi Staff record in App Store Connect                                       |
| Check-in by face or fingerprint (BRD 4.1.2)              | a decision on hardware; the phone's own lock already unlocks the app                                       |
| Overtime (4.1.5), residents' photos on a request (4.2.2) | schema changes, deferred because every deploy runs `prisma db push`                                        |
| Location on proof photos (4.5.2)                         | the Play declaration says location is used only at check-in; changing that needs a new declaration         |
| Voice notes (4.5.5)                                      | a storage path for audio: the media proxy refuses it                                                       |
| Supervisor view                                          | a decision on who may approve leave from the staff app                                                     |
| Translations of the new staff strings                    | a reviewer for Hindi, Kannada, Tamil, Telugu and Marathi                                                   |
| Staff offline queue for check-in and task status         | a decision on whether an offline check-in counts at capture time or at sync                                |
| admin-web reading the lists page by page                 | server-side search first: the pages search and filter in the browser                                       |
