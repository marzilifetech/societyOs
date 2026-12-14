/**
 * BRD traceability for the staff app.
 *
 * Every staff-facing clause of docs/BRD.pdf (sections 3.1.1, 3.1.2, the doctor
 * side of 3.2.5, 4.1 to 4.8, and the 6.2 stories) must have an entry in
 * brd-coverage.json saying whether it is done, and which tests prove it. A
 * "done" entry that names a test which does not exist, or one that is skipped,
 * fails here, so the map cannot quietly drift from the code it describes.
 *
 * The clause list is transcribed here, not read from the JSON, so deleting an
 * entry is caught too.
 */
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

const REPO_ROOT = resolve(__dirname, '../../..');
const COVERAGE_PATH = resolve(__dirname, '../brd-coverage.json');

const BRD_CLAUSES: Record<string, string> = {
  // 3.1.1 Visitor & Gate Management — the guard's side
  '3.1.1.a': 'Pre-approve visitors with QR code / OTP-based entry',
  '3.1.1.b': 'Real-time notification on visitor arrival at gate',
  '3.1.1.c': 'Track visitor log and history',
  '3.1.1.d': 'Delivery management: expected deliveries, missed delivery alerts',
  '3.1.1.e': 'Cab & vehicle pre-approval for gate pass',
  '3.1.1.f': 'Domestic help / frequent visitor management with recurring approvals',
  // 3.1.2 Security & Alerts — the guard's side
  '3.1.2.a': 'Real-time security guard communication',
  '3.1.2.b': 'Emergency broadcasts from admin to all residents',
  '3.1.2.c': 'Suspicious activity reporting',
  '3.1.2.d': 'CCTV access for registered residents (if enabled by admin)',
  // 3.2.5 Medical Help Desk Appointments — the doctor's side
  '3.2.5.doctor': 'On-site doctor: availability, visiting schedule and appointments',
  // 4.1 Attendance & Shift Management
  '4.1.1': 'Daily login/logout with location verification (within community geofence)',
  '4.1.2': 'Biometric or face-ID based check-in (if hardware is available)',
  '4.1.3': 'Shift schedule view: today, this week, upcoming',
  '4.1.4': 'View total hours worked per day, week, and month',
  '4.1.5': 'Overtime tracking with admin approval',
  '4.1.6': 'Late arrival and early departure flagging with reason submission',
  '4.1.7': 'Attendance summary available for download',
  // 4.2 Task & Service Request Management
  '4.2.1': 'View list of service requests assigned by admin',
  '4.2.2': 'See request details: resident name, flat, description, photos attached by resident',
  '4.2.3': 'Mark task as Accepted > In Progress > Completed',
  '4.2.4': 'Upload before and after photos as proof of work',
  '4.2.5': 'Add notes/comments to a task',
  '4.2.6': 'Reject a task with reason (escalates to admin)',
  '4.2.7': 'View full history of completed tasks',
  '4.2.8': 'Real-time notification when a new task is assigned',
  // 4.3 Reviews & Ratings
  '4.3.1': 'View ratings and reviews received from residents for completed tasks',
  '4.3.2': 'See overall performance score and trend over time',
  '4.3.3': 'Flag inappropriate reviews to admin',
  '4.3.4': 'Receive notification when a new review is posted',
  '4.3.5': 'Admin-visible performance leaderboard (configurable)',
  // 4.4 Leave & Holiday Management
  '4.4.1': 'Apply for leave: casual, medical, privilege leave',
  '4.4.2': 'Select leave dates and submit reason',
  '4.4.3': 'Track leave status: Pending > Approved / Rejected',
  '4.4.4': 'View remaining leave balance by type',
  '4.4.5': 'View official society holidays calendar',
  '4.4.6': 'Admin approval workflow for all leave requests',
  '4.4.7': 'Notification on leave approval or rejection',
  // 4.5 Proof of Work — Photo Upload
  '4.5.1': 'Upload multiple photos per task (before/after/during)',
  '4.5.2': 'Photos are geotagged and timestamped automatically',
  '4.5.3': 'Photos are attached to the task record visible to admin',
  '4.5.4': 'Compressed upload to save mobile data',
  '4.5.5': 'Option to add a voice note or text note alongside photo',
  // 4.6 Staff Community Platform
  '4.6.1': 'Team announcements from admin/supervisor',
  '4.6.2': 'Staff notice board: policy updates, safety alerts, schedule changes',
  '4.6.3': 'Staff-to-staff messaging (within approved groups)',
  '4.6.4': 'Training materials and how-to guides uploaded by admin',
  '4.6.5': 'Recognition / shoutout board: admin can highlight good performers',
  '4.6.6': 'Staff welfare notices (health camps, benefits, etc.)',
  // 4.7 Staff Profile & Documents
  '4.7.1': 'View personal profile: name, ID, designation, team',
  '4.7.2': 'Upload and view employment documents',
  '4.7.3': 'View salary slips and payment history',
  '4.7.4': 'Emergency contact information management',
  // 4.8 Non-functional requirements
  '4.8.platform': 'Android 8.0+; lightweight APK < 30MB for low-end devices',
  '4.8.language': 'Simple interface with regional language support (Hindi + local languages)',
  '4.8.connectivity': 'Offline mode for task viewing; syncs on reconnection',
  '4.8.data': 'Low data mode for photo compression; works on 2G/3G',
  '4.8.auth': 'PIN-based login; biometric if device supports it',
  '4.8.security': 'Staff data isolated per community; RBAC enforced',
  '4.8.accessibility': 'Large tap targets; high contrast; voice-over support',
  // 6.2 Staff user stories
  'SS-01': 'Security guard logs attendance via the app on arrival',
  'SS-02': 'Plumber sees assigned service requests for today',
  'SS-03': 'Plumber uploads before/after photos of a completed repair',
  'SS-04': 'Housekeeper applies for 2 days of casual leave',
  'SS-05': 'Any staff views performance ratings from residents',
  'SS-06': "Any staff reads the notice board for today's updates",
};

/**
 * done: built and tested. partial: part built and tested; the reason says what
 * is missing. todo: not built, nothing stops it. blocked: not built, waiting on
 * a decision (schema, guards, infrastructure). elsewhere: not the staff app's
 * job; the reason says where it lives.
 */
type Status = 'done' | 'partial' | 'todo' | 'blocked' | 'elsewhere';
type TestRef = { file: string; name: string };
type Entry = { status: Status; tests?: TestRef[]; reason?: string };
type Coverage = { clauses: Record<string, Entry> };

const STATUSES: Status[] = ['done', 'partial', 'todo', 'blocked', 'elsewhere'];

function loadCoverage(): Coverage {
  return JSON.parse(readFileSync(COVERAGE_PATH, 'utf8')) as Coverage;
}

/** The ways a test title can be written as a string literal in a test file. */
function quoted(name: string): string[] {
  return [`'${name}'`, `"${name}"`, `\`${name}\``];
}

/** A title that exists only behind skip/todo/xit/failing proves nothing. */
function isDisabled(source: string, name: string): boolean {
  return quoted(name).some((q) =>
    ['.skip(', '.todo(', '.failing(', 'xit(', 'xtest(', 'xdescribe('].some((p) =>
      source.includes(`${p}${q}`),
    ),
  );
}

describe('BRD coverage map (brd-coverage.json)', () => {
  it('exists and parses', () => {
    expect(existsSync(COVERAGE_PATH)).toBe(true);
    expect(loadCoverage().clauses).toEqual(expect.any(Object));
  });

  it('has an entry for every staff clause of the BRD', () => {
    const { clauses } = loadCoverage();
    const missing = Object.keys(BRD_CLAUSES).filter((id) => !(id in clauses));
    expect(missing).toEqual([]);
  });

  it('has no entry for a clause the BRD does not have', () => {
    const { clauses } = loadCoverage();
    const unknown = Object.keys(clauses).filter((id) => !(id in BRD_CLAUSES));
    expect(unknown).toEqual([]);
  });

  it('gives every clause a known status', () => {
    const { clauses } = loadCoverage();
    const bad = Object.entries(clauses)
      .filter(([, e]) => !STATUSES.includes(e.status))
      .map(([id, e]) => `${id}: ${String(e.status)}`);
    expect(bad).toEqual([]);
  });

  it('backs every done or partial clause with at least one test', () => {
    const { clauses } = loadCoverage();
    const untested = Object.entries(clauses)
      .filter(([, e]) => (e.status === 'done' || e.status === 'partial') && !e.tests?.length)
      .map(([id]) => id);
    expect(untested).toEqual([]);
  });

  it('says why for every clause that is not done', () => {
    const { clauses } = loadCoverage();
    const unexplained = Object.entries(clauses)
      .filter(([, e]) => e.status !== 'done' && (e.reason ?? '').trim().length < 20)
      .map(([id]) => id);
    expect(unexplained).toEqual([]);
  });

  it('names only test files that exist', () => {
    const { clauses } = loadCoverage();
    const missing = Object.entries(clauses).flatMap(([id, e]) =>
      (e.tests ?? [])
        .filter((t) => !existsSync(join(REPO_ROOT, t.file)))
        .map((t) => `${id}: ${t.file}`),
    );
    expect(missing).toEqual([]);
  });

  it('names only tests that exist in those files, and are not skipped', () => {
    const { clauses } = loadCoverage();
    const sources = new Map<string, string>();
    const read = (file: string) => {
      if (!sources.has(file)) {
        const path = join(REPO_ROOT, file);
        sources.set(file, existsSync(path) ? readFileSync(path, 'utf8') : '');
      }
      return sources.get(file) as string;
    };
    const bad = Object.entries(clauses).flatMap(([id, e]) =>
      (e.tests ?? [])
        .filter((t) => {
          const src = read(t.file);
          return !quoted(t.name).some((q) => src.includes(q)) || isDisabled(src, t.name);
        })
        .map((t) => `${id}: ${t.file} › ${t.name}`),
    );
    expect(bad).toEqual([]);
  });

  it('names test files only, never the code under test', () => {
    const { clauses } = loadCoverage();
    const notTests = Object.entries(clauses).flatMap(([id, e]) =>
      (e.tests ?? [])
        .filter((t) => !/\.(test|spec)\.(ts|tsx|mjs)$/.test(t.file))
        .map((t) => `${id}: ${t.file}`),
    );
    expect(notTests).toEqual([]);
  });
});
