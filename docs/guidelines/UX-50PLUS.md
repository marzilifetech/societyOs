# UX for a 50+ audience — how every screen behaves

[DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) says what things look like and
[COMPONENTS.md](COMPONENTS.md) which part to use. This file says how a screen
**behaves**: what it asks of the person using it, in what order, in what words.
Each rule carries its reason; when a screen needs to break one, say why in the
PR.

- [1. Who we design for](#1-who-we-design-for)
- [2. One screen, one job](#2-one-screen-one-job)
- [3. Say it in words](#3-say-it-in-words)
- [4. Where am I, and how do I get back?](#4-where-am-i-and-how-do-i-get-back)
- [5. Mistakes: confirm or undo](#5-mistakes-confirm-or-undo)
- [6. Forms](#6-forms)
- [7. Feedback and time](#7-feedback-and-time)
- [8. Text and touch](#8-text-and-touch)
- [9. Patterns: SOS, the gate, money, notifications](#9-patterns-sos-the-gate-money-notifications)
- [10. Indian formats](#10-indian-formats)
- [11. Senior mode](#11-senior-mode)
- [12. Staff at the gate](#12-staff-at-the-gate)
- [13. The admin console and `/care`](#13-the-admin-console-and-care)
- [14. Review questions](#14-review-questions)

## 1. Who we design for

- **Residents**, mostly 50+, many 70+. Reading glasses, slower reading,
  reduced dexterity and contrast sensitivity, and often a phone set to a large
  text size. Many are new to apps; a son or daughter set the phone up. They
  use the app, and the `/care` portal inside it.
- **Guards and housekeeping staff**, at a gate in sunlight or at night, often
  in a hurry, sometimes in gloves, on budget Android phones shared between
  shifts, in English, Hindi, Kannada, Tamil, Telugu or Marathi.
- **Society admins**, at a desk, on a large screen — and on their phones when
  something urgent happens.

The test for any screen: **could a 72-year-old resident, holding the phone at
arm's length without their glasses, do the main thing on it at the first
attempt?**

## 2. One screen, one job

- **One primary action per screen.** One maroon `Button`; everything else is
  `outline`, `ghost` or a `TextLink`. Two maroon buttons make the reader
  choose; one tells them what the screen is for.
- **The primary action sits where the thumb is** — the `Screen` footer on a
  phone, stuck above the keyboard — and it says what it does: "Approve
  visitor", "Send SOS", "Save changes". Never "OK", "Submit" or "Done".
- **Put what needs the reader first.** Home starts with what is waiting on
  them (a visitor at the gate, dues, an open request), then the things they do
  most, then things to browse.
- **Do not hide the main thing behind a menu**, a swipe or a long press.
  Gestures are shortcuts for people who already know the visible way.

## 3. Say it in words

- **Every icon that does something has a word beside it**, except the few
  everyone knows (back, close, search) — and those still have an accessible
  name (`IconButton` requires one).
- **Never colour alone.** A status is a word in a tone (`StatusChip`); a
  selected chip carries a tick; a trend says "Up" or "Down"; a required field
  says "required" in its label or hint, not only with a red border.
- **Plain language.** Short sentences, everyday words, the reader's words:
  "Your visitor is at the gate", not "Gate entry request pending". No codes,
  no "error", no "failed to fetch" — ui-core's `STATE_COPY` is tested for it.
- **Errors say what to do**, not what went wrong: "Enter all 10 digits", "Check
  your internet connection", "Ask your society office to add you".
- **Sentence case everywhere** ("Add a visitor", not "Add A Visitor"); capitals
  are harder to read.
- **Numbers, dates and money in the reader's format** (§10).

## 4. Where am I, and how do I get back?

- **Every screen has a title** that matches what the reader tapped to get there.
- **Back is always visible** beyond the top level — a back button in the
  header, not only the system gesture. A reader who is lost needs a way out
  they can see.
- **No deeper than three levels** from a tab. If a journey needs more, it is
  a stepped flow (`Hero` with `step`), which says "Step 2 of 3".
- **A notification opens the thing it is about** — the visitor, the request,
  the notice — not the home screen.
- **The tab bar is the map**: four or five labelled tabs, always the same, in
  the same order.

## 5. Mistakes: confirm or undo

| The action can be…                                                         | Then                                                       |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| undone (archive, mark read, approve a visitor who is still at the gate)    | do it at once, and offer **Undo** in a toast               |
| not undone (delete, remove a resident, cancel a booking, send to everyone) | **ask first** with `ConfirmDialog`, saying the consequence |

- **Never both.** A confirmation before something undoable teaches people to
  tap "Yes" without reading — and then they do it on the one that mattered.
- A confirmation says **what will happen, to whom**: "Remove Asha Rao? She
  will be signed out on every phone." Its confirm button repeats the verb
  ("Remove"), never "Yes".
- **The safe answer is the default.** `ConfirmDialog` opens on Cancel (web); a
  stray tap outside does not answer it.
- **Destructive is red; everyday "no" is not.** Denying a visitor is an
  ordinary answer — it is `outline`, not `destructive`.

## 6. Forms

- **One column**, one field per row, in the order a person would say them.
- **Labels above the field, always visible.** A placeholder is an example
  ("As on your Aadhaar"), never the label.
- **Ask only what is needed now.** Every extra field is a reason to give up.
- **The right keyboard**: `keyboardType="phone-pad"` for phones (with the
  `+91` prefix shown, so nobody types it), `number-pad` for flat numbers and
  amounts, `email-address` for email.
- **Check on blur, not on every keystroke** — an error that appears while
  someone is still typing reads as being told off. Check again on submit.
- **On an error, keep everything typed**, move focus to the first wrong
  field, and say how to fix it. Never clear a form because one field was wrong.
- **One-time codes autofill** (`OtpField`) and survive paste and backspace; a
  wrong code is said kindly and the field stays editable.
- **Long forms save drafts**: leaving and coming back must not lose ten minutes
  of typing.
- **Submitting shows progress on the button itself** (`loading`) and cannot
  be sent twice.

## 7. Feedback and time

| When                           | The reader sees                                                                |
| ------------------------------ | ------------------------------------------------------------------------------ |
| They press                     | A response at once: the press state (0.98 scale, 120ms)                        |
| Something takes over a moment  | A skeleton shaped like what is coming                                          |
| Launch takes over 1.2 s        | A spinner — and over 6 s, words: "Please wait, still loading…"                 |
| It worked                      | A toast — at least 4 s, longer for longer text                                 |
| It failed                      | The reason in plain words, and a way to try again; never a toast that vanishes |
| Something needs them by a time | The time, in words ("Expires at 4:30 pm") — a visitor prompt lasts 30 minutes  |

- **Nothing important disappears on its own.** Toasts are for "it worked";
  errors and decisions stay until dealt with.
- **No hidden time limits.** If a session or a code expires, say when, and let
  the reader ask for more time or a new code.
- **Waiting is never silent.** A spinner with no words for more than a few
  seconds looks like a frozen phone.
- **Success is confirmed, not assumed.** After approving a visitor, say "Ravi
  can come in" — the reader should not have to wonder whether it worked.

## 8. Text and touch

- **Targets are 48px, 56px in senior mode**, with at least 8px between them.
  Nothing tappable is smaller, at any button size (DESIGN-SYSTEM.md §8).
- **Body text is 16px** and roles only (DESIGN-SYSTEM.md §4); nothing below
  12px. A screen that needs a new size has found a missing role.
- **Everything must work at the phone's largest text size**: text wraps rather
  than truncates; buttons grow; side-by-side pairs stack when they no longer
  fit. Test at OS font scale 2.0 (UNBREAKABLE-UI.md §2).
- **No text inside images.** It cannot be enlarged, read aloud or translated.
- **Motion is small and calm** (DESIGN-SYSTEM.md §7), and stops for anyone who
  asked for less motion.

## 9. Patterns: SOS, the gate, money, notifications

### SOS

The most important screen in the app. It already works this way
(`app/medical/sos.tsx`); keep it so.

- **One large target** to raise the alert; nothing else competes with it.
- **A five-second cancel window, counted down in words**, instead of a "Are you
  sure?" dialog — an alarm raised by accident can be stopped, and a real one is
  not delayed by a question.
- **Location is attached if it arrives within 2 seconds**; the alert never
  waits longer for GPS.
- **Once sent, the screen says who is coming**: "Help is on the way" when a
  responder acknowledges, then a resolved or cancelled summary.
- The sender is told by push too, in case they have left the screen.

### The gate (visitor approval)

- **One card per visitor**: photo, name, purpose ("Delivery — Amazon"), who
  they are visiting, and **when the prompt expires** (30 minutes).
- **Approve and Deny are the same size**, side by side when they fit, Approve
  first. Deny is `outline`, not red — it is an everyday answer.
- **The answer is confirmed** ("Ravi can come in") and lands in the visitor's
  timeline. On iPhone the answer buttons are on the notification itself; on
  Android, tapping the notification opens the card (buttons on Android
  notifications are a later release).
- **The guard sees the answer at once**, and the reason when there is one.

### Money (the UI only)

Payment logic is not touched without sign-off (AGENTS.md: payments). On
screen:

- **The amount is the largest thing**, with what it is for and the due date in
  words ("Due by 10 December").
- **A breakdown** of what makes up the amount, one line each.
- **How to pay, said plainly** — today that is at the society office.
- **A receipt** for every payment, findable later.

### Notifications

- **Every notification opens the thing it is about.**
- **The inbox shows every notification**, grouped by day, unread marked by
  weight and a dot — including ones whose push failed.
- **Settings should offer "Test my notifications"**: one tap sends a test to
  every phone the reader is signed in on and says which arrived. The backend
  half exists (`POST /v1/notifications/test` returns a result per device); the
  screens come with the UX upgrade.

## 10. Indian formats

Use ui-core's formatters; never format by hand.

| What    | Looks like                                                         | Use                                     |
| ------- | ------------------------------------------------------------------ | --------------------------------------- |
| Money   | `₹1,25,000` · `₹1,250.50` · `−₹500`                                | `formatINR` (lakh grouping, real minus) |
| When    | `Today, 4:30 pm` · `Sat, 28 Nov, 9:00 am` · `28 Nov 2025, 9:00 am` | `formatWhen`                            |
| A date  | `YYYY-MM-DD` to the server, the **local** calendar day             | `localDateString`, `parseLocalDate`     |
| A phone | `+91 98765 43210`; masked `+91 ••••• 43210`                        | `formatIndianMobile`, `maskPhone`       |
| A flat  | `B-101`, or `101` without a block                                  | `flatLabel`                             |

- **Times are always IST** (`Asia/Kolkata`), whatever zone the phone or the
  server is in. A visit must not move an hour because a resident's phone is
  set to Dubai.
- **Names are one string.** Do not split into first and last, do not
  abbreviate, do not assume a surname exists.
- **Digits typed in another script** (Devanagari, Tamil) are accepted and
  converted (`toAsciiDigits`).

## 11. Senior mode

resident-app's senior mode (a switch in Profile) makes text one step larger,
targets 56px instead of 48, and secondary text and control edges darker
(DESIGN-SYSTEM.md §3.4, §6). Every screen must work in it; a screen that looks
right only at the default scale is not done. Offer it on first launch, in one
sentence and one switch.

## 12. Staff at the gate

- **Fast and certain beats pretty.** The gate screen shows the decision and the
  next action in the largest type the screen allows.
- **Dark mode for night duty** — Settings → Theme (system, light or dark;
  light by default).
- **Their language**: six languages; Indic scripts keep the system face with
  taller lines (DESIGN-SYSTEM.md §4.2). Strings are often longer than English;
  nothing may assume English widths.
- **A shared phone changes hands**: sign-out is one tap and complete, and the
  next guard's notifications are theirs alone.
- **The network drops at gates.** Say so, keep what was typed, and retry —
  never lose an entry.

## 13. The admin console and `/care`

- **admin-web may be denser** — `DataTable density="compact"` for long lists —
  but text roles, contrast and 48px targets do not shrink. Admins are often
  50+ too.
- **Bulk actions say what they did**: "Sent to 230 residents — 212 phones, 18
  will see it in the app."
- **Filters live in the URL**, so a filtered list can be shared and survives a
  refresh.
- **`/care` is the resident's app**, in a WebView: it follows the app's rules
  and senior mode, not the console's density.

## 14. Review questions

Before a screen ships, the reviewer asks:

1. What is the one thing this screen is for — and is it the only maroon button?
2. Can I get back from here without the system gesture?
3. Does every icon that does something have a word or a name?
4. What does it show while loading, when empty, when it fails, when offline?
   (UNBREAKABLE-UI.md §1)
5. What happens at the largest text size, and in Hindi?
6. If I tap the main action twice, what happens?
7. Is anything irreversible confirmed — and is anything reversible _not_?
8. Would a 72-year-old understand every word on it?

The full checklist is the definition of done in UNBREAKABLE-UI.md §13.
