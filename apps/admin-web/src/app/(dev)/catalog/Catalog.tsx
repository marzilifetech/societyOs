'use client';

import {
  Bell,
  CalendarDays,
  Home,
  Megaphone,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  Users,
} from 'lucide-react';
import { Bricolage_Grotesque } from 'next/font/google';
import { useState, type ReactNode } from 'react';

import type {
  AsyncState as AsyncStateName,
  StatusTone,
  TextTone,
  TextVariant,
  Tone,
} from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Banner,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  ChipGroup,
  cn,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Heading,
  IconButton,
  PageHeader,
  Pagination,
  Popover,
  SegmentedControl,
  Select,
  showToast,
  SidebarNav,
  Skeleton,
  Spinner,
  Stat,
  StatusChip,
  SwitchRow,
  Tabs,
  Text,
  TextField,
  TextLink,
  ToastHost,
  Tooltip,
  type SortState,
} from '@marzi/ui-web';

// The catalog previews design system v2's face; the console switches later.
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-sans' });

const TONES: Tone[] = [
  'primary',
  'secondary',
  'outline',
  'inverse',
  'platform',
  'destructive',
  'ghost',
];
const STATUS: StatusTone[] = ['info', 'progress', 'success', 'warning', 'danger', 'neutral'];
const VARIANTS: TextVariant[] = [
  'display',
  'title1',
  'title2',
  'title3',
  'headline',
  'body',
  'bodyStrong',
  'label',
  'caption',
  'overline',
  'numeric',
];
const TEXT_TONES: TextTone[] = [
  'default',
  'muted',
  'primary',
  'emphasis',
  'link',
  'destructive',
  'success',
];
const STATES: AsyncStateName[] = [
  'loading',
  'refreshing',
  'error',
  'offline',
  'empty',
  'stale',
  'ready',
];

type Resident = { id: string; name: string; flat: string; dues: number };
const RESIDENTS: Resident[] = [
  { id: '1', name: 'Asha Rao', flat: 'A-101', dues: 0 },
  { id: '2', name: 'Vikram Shah', flat: 'B-204', dues: 12500 },
  { id: '3', name: 'Meera Iyer', flat: 'C-302', dues: 3200 },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 border-t border-border pt-8">
      <Heading level={2} underline>
        {title}
      </Heading>
      {children}
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

export function Catalog() {
  const [dark, setDark] = useState(false);
  const [senior, setSenior] = useState(false);
  const [state, setState] = useState<AsyncStateName>('ready');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('98');
  const [tower, setTower] = useState<'a' | 'b' | null>(null);
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('week');
  const [filters, setFilters] = useState<string[]>(['open']);
  const [alerts, setAlerts] = useState(true);
  const [agree, setAgree] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [sort, setSort] = useState<SortState | undefined>({ key: 'name', direction: 'ascending' });
  const [page, setPage] = useState(1);

  const sorted = [...RESIDENTS].sort((a, b) => {
    if (!sort) return 0;
    const key = sort.key as keyof Resident;
    const order = a[key] < b[key] ? -1 : 1;
    return sort.direction === 'ascending' ? order : -order;
  });

  return (
    <ToastHost>
      <div
        data-scale={senior ? 'senior' : undefined}
        className={cn(
          bricolage.variable,
          'min-h-screen bg-background font-sans text-foreground',
          dark && 'dark',
        )}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10 sm:px-8">
          <PageHeader
            title="Design system"
            description="Every @marzi/ui-web component, in every tone and state."
            actions={
              <>
                <SegmentedControl
                  accessibilityLabel="Theme"
                  value={dark ? 'dark' : 'light'}
                  onChange={(v) => setDark(v === 'dark')}
                  options={[
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]}
                  className="w-56"
                />
                <SwitchRow label="Senior contrast" value={senior} onValueChange={setSenior} />
              </>
            }
          />

          <Section title="Type">
            <div className="flex flex-col gap-2">
              {VARIANTS.map((v) => (
                <Text key={v} variant={v}>
                  {`${v} — Your maintenance for December is due on the 10th.`}
                </Text>
              ))}
            </div>
            <Row>
              {TEXT_TONES.map((t) => (
                <Text key={t} as="span" variant="bodyStrong" tone={t}>
                  {t}
                </Text>
              ))}
            </Row>
          </Section>

          <Section title="Buttons">
            {(['sm', 'md', 'lg'] as const).map((size) => (
              <Row key={size}>
                {TONES.map((tone) => (
                  <Button key={tone} tone={tone} size={size} onPress={() => undefined}>
                    {`${tone} ${size}`}
                  </Button>
                ))}
              </Row>
            ))}
            <Row>
              <Button icon={<Plus />} onPress={() => undefined}>
                Add resident
              </Button>
              <Button loading onPress={() => undefined}>
                Saving
              </Button>
              <Button disabled onPress={() => undefined}>
                Unavailable
              </Button>
              <Button asChild tone="outline">
                <a href="#forms">A link that looks like a button</a>
              </Button>
            </Row>
            <Row>
              <IconButton icon={<Pencil />} accessibilityLabel="Edit" onPress={() => undefined} />
              <IconButton
                icon={<Trash2 />}
                tone="destructive"
                accessibilityLabel="Delete"
                onPress={() => undefined}
              />
              <IconButton
                icon={<Bell />}
                tone="primary"
                size="lg"
                accessibilityLabel="Notifications"
                onPress={() => undefined}
              />
              <TextLink href="#states" chevron>
                Explore
              </TextLink>
              <TextLink onPress={() => undefined}>Show more</TextLink>
              <TextLink href="https://example.com" external>
                Help centre
              </TextLink>
            </Row>
            <div className="rounded-panel bg-primary p-6">
              <Text variant="title3" className="text-primary-band-foreground">
                On a maroon band
              </Text>
              <Row>
                <Button tone="inverse" onPress={() => undefined}>
                  Join the community
                </Button>
              </Row>
            </div>
          </Section>

          <Section title="Cards and status">
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <Text variant="headline">Elevated</Text>
                <Text tone="muted">White, with the website’s soft shadow.</Text>
              </Card>
              <Card variant="flat">
                <Text variant="headline">Flat</Text>
                <Text tone="muted">A border, no shadow.</Text>
              </Card>
              <Card onPress={() => undefined} accessibilityLabel="Open the water notice">
                <Text variant="headline">Pressable</Text>
                <Text tone="muted">The whole card is one button.</Text>
              </Card>
            </div>
            <Row>
              {STATUS.map((tone) => (
                <StatusChip key={tone} tone={tone}>
                  {tone}
                </StatusChip>
              ))}
            </Row>
            <Row>
              {[...STATUS, 'primary' as const].map((tone) => (
                <Badge key={tone} tone={tone}>
                  {tone}
                </Badge>
              ))}
              <Badge onMedia>Free entry</Badge>
            </Row>
            <div className="grid gap-3">
              {STATUS.map((tone) => (
                <Banner
                  key={tone}
                  tone={tone}
                  title={`A ${tone} message`}
                  body="Said in words and with an icon, never in colour alone."
                  action={{ label: 'Take action', onPress: () => undefined }}
                  onDismiss={() => undefined}
                />
              ))}
            </div>
          </Section>

          <Section title="States">
            <ChipGroup
              accessibilityLabel="State"
              value={[state]}
              onChange={(v) => setState(v[0] as AsyncStateName)}
              options={STATES.map((s) => ({ value: s, label: s }))}
            />
            <Card>
              <AsyncState
                state={state}
                onRetry={() => setState('loading')}
                loading={
                  <div className="flex flex-col gap-3">
                    <Skeleton height={20} width="40%" />
                    <Skeleton height={16} />
                    <Skeleton height={16} width="80%" />
                  </div>
                }
                empty={{
                  title: 'No visitors yet',
                  body: 'Visitors you approve will show here.',
                  action: { label: 'Invite a guest', onPress: () => undefined },
                }}
              >
                <Text>Three visitors today: Ravi (delivery), Sunita (guest), the plumber.</Text>
              </AsyncState>
            </Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card variant="flat">
                <EmptyState
                  title="No notices"
                  body="New notices appear here."
                  icon={<Megaphone />}
                />
              </Card>
              <Card variant="flat">
                <ErrorState offline onRetry={() => undefined} />
              </Card>
            </div>
            <Row>
              <Spinner label="Loading residents" />
            </Row>
          </Section>

          <Section title="Forms">
            <div id="forms" className="grid gap-6 sm:grid-cols-2">
              <TextField
                label="Full name"
                value={name}
                onChangeText={setName}
                placeholder="As on your Aadhaar"
                hint="We use it on receipts."
              />
              <TextField
                label="Mobile number"
                prefix="+91"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                error={phone.length === 10 ? undefined : 'Enter all 10 digits.'}
              />
              <Select
                label="Tower"
                value={tower}
                onChange={setTower}
                placeholder="Choose a tower"
                options={[
                  { value: 'a', label: 'Tower A' },
                  { value: 'b', label: 'Tower B' },
                ]}
              />
              <TextField label="Message" multiline value="" onChangeText={() => undefined} />
            </div>
            <SegmentedControl
              accessibilityLabel="Period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'today', label: 'Today' },
                { value: 'week', label: 'This week' },
                { value: 'month', label: 'This month' },
              ]}
            />
            <ChipGroup
              multiple
              accessibilityLabel="Request status"
              value={filters}
              onChange={setFilters}
              options={[
                { value: 'open', label: 'Open' },
                { value: 'progress', label: 'In progress' },
                { value: 'closed', label: 'Closed' },
              ]}
            />
            <div className="max-w-md">
              <SwitchRow
                label="Visitor alerts"
                description="A notification when someone is at the gate."
                value={alerts}
                onValueChange={setAlerts}
              />
              <Checkbox
                label="I agree to the society rules"
                description="You can read them in Documents."
                value={agree}
                onValueChange={setAgree}
              />
            </div>
          </Section>

          <Section title="Overlays">
            <Row>
              <Button tone="outline" onPress={() => setDialog(true)}>
                Open a dialog
              </Button>
              <Button tone="destructive" onPress={() => setConfirm(true)}>
                Remove a resident
              </Button>
              <Button tone="outline" onPress={() => setSheet(true)}>
                Open a sheet
              </Button>
              <Popover title="Filters" trigger={<Button tone="outline">Filters</Button>}>
                <Text tone="muted">A small panel attached to its trigger.</Text>
              </Popover>
              <Tooltip content="Sends a test notification to your phones">
                <Button tone="ghost">Test notifications</Button>
              </Tooltip>
              <Button
                tone="secondary"
                onPress={() => showToast({ message: 'Notice published', tone: 'success' })}
              >
                Show a toast
              </Button>
            </Row>
            <Dialog
              open={dialog}
              onClose={() => setDialog(false)}
              title="Edit notice"
              description="Residents see the change at once."
              footer={
                <>
                  <Button onPress={() => setDialog(false)}>Save</Button>
                  <Button tone="outline" onPress={() => setDialog(false)}>
                    Cancel
                  </Button>
                </>
              }
            >
              <TextField label="Title" value="Water supply" onChangeText={() => undefined} />
            </Dialog>
            <ConfirmDialog
              visible={confirm}
              title="Remove this resident?"
              body="They will be signed out on every phone."
              confirmLabel="Remove"
              destructive
              onConfirm={() => setConfirm(false)}
              onCancel={() => setConfirm(false)}
            />
            <BottomSheet visible={sheet} title="Choose a flat" onClose={() => setSheet(false)}>
              <Text>A-101, A-102, B-204…</Text>
            </BottomSheet>
          </Section>

          <Section title="Console">
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat
                label="Collected"
                value="92%"
                trend={{ value: '4% vs last month', direction: 'up' }}
              />
              <Stat
                label="Overdue flats"
                value="18"
                trend={{ value: '6 vs last month', direction: 'up', goodDirection: 'down' }}
              />
              <Stat label="Open requests" value="7" hint="2 waiting on a vendor" />
            </div>
            <DataTable
              caption="Residents"
              columns={[
                { key: 'name', header: 'Name', cell: (r: Resident) => r.name, sortable: true },
                { key: 'flat', header: 'Flat', cell: (r: Resident) => r.flat, sortable: true },
                {
                  key: 'dues',
                  header: 'Dues',
                  cell: (r: Resident) => `₹${r.dues.toLocaleString('en-IN')}`,
                  numeric: true,
                  sortable: true,
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  hideHeader: true,
                  cell: (r: Resident) => (
                    <Button size="sm" tone="ghost" onPress={() => undefined}>
                      {`Message ${r.name.split(' ')[0]}`}
                    </Button>
                  ),
                },
              ]}
              rows={sorted}
              rowKey={(r) => r.id}
              sort={sort}
              onSortChange={setSort}
            />
            <Pagination page={page} pageCount={9} onPageChange={setPage} />
            <Tabs
              accessibilityLabel="Flat A-101"
              items={[
                {
                  value: 'details',
                  label: 'Details',
                  content: <Text>Two bedrooms, Tower A.</Text>,
                },
                { value: 'members', label: 'Members', content: <Text>Asha, Ravi.</Text> },
                { value: 'bills', label: 'Bills', content: <Text>No dues.</Text> },
              ]}
            />
            <div className="h-96 overflow-hidden rounded-card border border-border">
              <SidebarNav
                sections={[
                  {
                    items: [
                      { href: '#dashboard', label: 'Dashboard', icon: <Home />, active: true },
                      {
                        href: '#residents',
                        label: 'Residents',
                        icon: <Users />,
                        badge: { count: 3, label: 'waiting for approval' },
                      },
                    ],
                  },
                  {
                    title: 'Money',
                    items: [
                      { href: '#maintenance', label: 'Maintenance', icon: <Receipt /> },
                      { href: '#events', label: 'Events', icon: <CalendarDays /> },
                    ],
                  },
                ]}
              />
            </div>
          </Section>
        </div>
      </div>
    </ToastHost>
  );
}
