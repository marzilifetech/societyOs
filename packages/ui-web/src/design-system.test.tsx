/**
 * Every component, in every tone, size and state, is built only from the
 * design system and passes WCAG 2.2 A/AA.
 *
 * The gallery below is rendered once and checked three ways:
 *  - every class it carries produces CSS under a theme holding ONLY the
 *    tokens (see test-support/design-system.ts) — so a Tailwind palette
 *    colour, a default size where a role exists, or a typo fails here;
 *  - no class types in a size or colour (`text-[13px]`, `bg-[#…]`);
 *  - axe finds no violations.
 *
 * A component added to the library is added to the gallery.
 */

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type {
  AsyncState as AsyncStateName,
  Size,
  StatusTone,
  TextTone,
  TextVariant,
  Tone,
} from '@marzi/ui-core';

import { AppShell } from './AppShell';
import { AsyncState } from './AsyncState';
import { Badge, StatusChip } from './Badge';
import { Banner } from './Banner';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Card } from './Card';
import { Checkbox } from './Checkbox';
import { ChipGroup } from './ChipGroup';
import { ConfirmDialog } from './ConfirmDialog';
import { DateField } from './DateField';
import { DataTable } from './DataTable';
import { Dialog } from './Dialog';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Heading } from './Heading';
import { IconButton } from './IconButton';
import { PageHeader } from './PageHeader';
import { Pagination } from './Pagination';
import { Popover } from './Popover';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { SidebarNav } from './SidebarNav';
import { Skeleton } from './Skeleton';
import { Spinner } from './Spinner';
import { Stat } from './Stat';
import { SwitchRow } from './SwitchRow';
import { Tabs } from './Tabs';
import { a11yViolations } from './test-support/a11y';
import {
  arbitraryValues,
  classesOutsideDesignSystem,
  renderedClasses,
} from './test-support/design-system';
import { Text } from './Text';
import { TextField } from './TextField';
import { TextLink } from './TextLink';
import { showToast, ToastHost } from './Toast';
import { Tooltip } from './Tooltip';
import { TopBar } from './TopBar';

const TONES: Tone[] = [
  'primary',
  'secondary',
  'outline',
  'inverse',
  'platform',
  'destructive',
  'ghost',
];
const SIZES: Size[] = ['sm', 'md', 'lg'];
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
  'inverse',
  'link',
  'destructive',
  'success',
];

const ASYNC: AsyncStateName[] = [
  'loading',
  'refreshing',
  'error',
  'offline',
  'empty',
  'stale',
  'ready',
];

const noop = () => undefined;
/** Overlays render into a portal on <body>, so they are checked there. */
const onBody = () => ({ container: document.body });
function Glyph() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 12h16" />
    </svg>
  );
}

function Gallery() {
  return (
    <div>
      {[1, 2, 3].map((level) => (
        <Heading key={level} level={level as 1 | 2 | 3} underline={level === 1}>
          Heading {level}
        </Heading>
      ))}

      {TONES.flatMap((tone) =>
        SIZES.map((size) => (
          <Button key={`${tone}-${size}`} tone={tone} size={size} onPress={noop}>
            {`Save ${tone} ${size}`}
          </Button>
        )),
      )}
      <Button loading onPress={noop}>
        Saving
      </Button>
      <Button disabled onPress={noop}>
        Unavailable
      </Button>
      <Button fullWidth icon={<Glyph />} iconPosition="trailing" onPress={noop}>
        Continue
      </Button>
      <Button asChild tone="inverse">
        <a href="/join">Join the community</a>
      </Button>

      {TONES.flatMap((tone) =>
        SIZES.map((size) => (
          <IconButton
            key={`${tone}-${size}`}
            icon={<Glyph />}
            accessibilityLabel={`Close ${tone} ${size}`}
            tone={tone}
            size={size}
            onPress={noop}
          />
        )),
      )}

      <TextLink href="/notices">Notices</TextLink>
      <TextLink href="/events" chevron>
        Explore events
      </TextLink>
      <TextLink onPress={noop}>Show more</TextLink>
      <TextLink href="https://example.com/help" external>
        Help centre
      </TextLink>

      {VARIANTS.map((variant) => (
        <Text key={variant} variant={variant}>
          {variant}
        </Text>
      ))}
      {TEXT_TONES.map((tone) => (
        <Text key={tone} tone={tone}>
          {tone}
        </Text>
      ))}
      <Text numberOfLines={2}>Two lines at most</Text>
      <Text numberOfLines={9}>Nine lines at most</Text>

      {(['none', 'sm', 'md', 'lg'] as const).map((padding) => (
        <Card key={padding} padding={padding}>
          {padding}
        </Card>
      ))}
      <Card variant="flat">Flat</Card>
      {STATUS.map((tint) => (
        <Card key={tint} variant="tinted" tint={tint}>
          {tint}
        </Card>
      ))}
      <Card onPress={noop} accessibilityLabel="Open the notice">
        Pressable
      </Card>

      {STATUS.map((tone) => (
        <StatusChip key={tone} tone={tone}>
          {tone}
        </StatusChip>
      ))}
      {[...STATUS, 'primary' as const].map((tone) => (
        <Badge key={tone} tone={tone}>
          {tone}
        </Badge>
      ))}
      <Badge onMedia>Free entry</Badge>

      <Spinner />
      <Spinner label="Loading residents" />

      <Skeleton />
      <Skeleton width={120} height={24} radius={12} />
      <EmptyState
        title="No notices"
        body="New notices appear here."
        action={{ label: 'Write a notice', onPress: noop }}
      />
      <EmptyState title="No events" icon={<Glyph />} />
      <ErrorState onRetry={noop} />
      <ErrorState offline />
      {STATUS.map((tone) => (
        <Banner
          key={tone}
          tone={tone}
          title={`Banner ${tone}`}
          body="Details"
          action={{ label: `Act on ${tone}`, onPress: noop }}
          onDismiss={noop}
        />
      ))}
    </div>
  );
}

const CHOICES = [
  { value: 'a', label: 'Tower A' },
  { value: 'b', label: 'Tower B' },
];

/** Every form control, plain and in its error, hint, disabled and checked states. */
function Forms() {
  return (
    <form aria-label="Forms">
      <TextField label="Full name" value="" onChangeText={noop} placeholder="As on your Aadhaar" />
      <TextField
        label="Mobile number"
        prefix="+91"
        keyboardType="phone-pad"
        value="98"
        onChangeText={noop}
        error="Enter all 10 digits."
      />
      <TextField
        label="Email"
        keyboardType="email-address"
        value=""
        onChangeText={noop}
        hint="For receipts."
      />
      <TextField label="PIN" secureTextEntry value="" onChangeText={noop} disabled />
      <TextField label="Notice" multiline value="" onChangeText={noop} />
      <Select
        label="Tower"
        value={null}
        onChange={noop}
        options={CHOICES}
        placeholder="Choose a tower"
      />
      <Select label="Wing" value="a" onChange={noop} options={CHOICES} error="Choose your wing." />
      <DateField label="Visit date" mode="date" value="" onChangeText={noop} hint="Any day." />
      <DateField
        label="Arrives at"
        mode="datetime"
        value="2026-12-07T10:30"
        onChangeText={noop}
        error="Choose a time after now."
      />
      <SegmentedControl accessibilityLabel="Period" value="a" onChange={noop} options={CHOICES} />
      <ChipGroup accessibilityLabel="Status" value={['a']} onChange={noop} options={CHOICES} />
      <ChipGroup
        multiple
        accessibilityLabel="Tags"
        value={['a', 'b']}
        onChange={noop}
        options={CHOICES}
      />
      <SwitchRow label="Visitor alerts" description="At the gate." value onValueChange={noop} />
      <SwitchRow label="Night mode" value={false} onValueChange={noop} disabled />
      <Checkbox
        label="I agree to the society rules"
        description="Read them first."
        value
        onValueChange={noop}
      />
      <Checkbox label="Remember me" value={false} onValueChange={noop} />
    </form>
  );
}

type Row = { id: string; name: string; dues: number };
const ROWS: Row[] = [
  { id: '1', name: 'Asha Rao', dues: 0 },
  { id: '2', name: 'Vikram Shah', dues: 12500 },
];
const COLUMNS = [
  { key: 'name', header: 'Name', cell: (r: Row) => r.name, sortable: true },
  { key: 'dues', header: 'Dues', cell: (r: Row) => `₹${r.dues}`, numeric: true, sortable: true },
  {
    key: 'actions',
    header: 'Actions',
    hideHeader: true,
    cell: (r: Row) => (
      <Button size="sm" tone="ghost" onPress={noop}>
        {`Open ${r.name}`}
      </Button>
    ),
  },
];

/** The admin console's blocks: header, stats, tables, pagination, tabs. */
function Admin() {
  return (
    <main>
      <PageHeader
        title="Residents"
        description="Everyone living in the society."
        back={
          <TextLink href="/dashboard" chevron>
            Dashboard
          </TextLink>
        }
        actions={<Button onPress={noop}>Add resident</Button>}
      />
      <Stat label="Collected" value="92%" trend={{ value: '4% vs last month', direction: 'up' }} />
      <Stat
        label="Overdue flats"
        value="18"
        hint="Since 1 November"
        trend={{ value: '6 vs last month', direction: 'up', goodDirection: 'down' }}
      />
      <Stat label="Open requests" value="7" trend={{ value: 'same as last week' }} />
      <DataTable
        caption="Residents"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(r) => r.id}
        sort={{ key: 'name', direction: 'ascending' }}
        onSortChange={noop}
      />
      <DataTable
        caption="Archived residents"
        columns={COLUMNS}
        rows={[]}
        rowKey={(r) => r.id}
        density="compact"
        empty={<p>No archived residents.</p>}
      />
      <Pagination page={2} pageCount={9} onPageChange={noop} />
      <Tabs
        accessibilityLabel="Flat"
        items={[
          { value: 'details', label: 'Details', content: <p>Details</p> },
          { value: 'members', label: 'Members', content: <p>Members</p> },
        ]}
      />
    </main>
  );
}

function ConsoleFrame() {
  return (
    <AppShell
      sidebar={
        <SidebarNav
          header={<p className="px-6 py-5 text-headline">Marzi</p>}
          sections={[
            {
              items: [
                { href: '/dashboard', label: 'Dashboard', icon: <Glyph />, active: true },
                {
                  href: '/residents',
                  label: 'Residents',
                  icon: <Glyph />,
                  badge: { count: 3, label: 'waiting for approval' },
                },
              ],
            },
            { title: 'Money', items: [{ href: '/maintenance', label: 'Maintenance' }] },
          ]}
          footer={
            <div className="border-t border-border p-3">
              <Button tone="ghost" fullWidth onPress={noop}>
                Sign out
              </Button>
            </div>
          }
        />
      }
      topBar={
        <TopBar
          end={
            <Button size="sm" tone="outline" onPress={noop}>
              Help
            </Button>
          }
        >
          Green Meadows
        </TopBar>
      }
    >
      <PageHeader title="Dashboard" />
    </AppShell>
  );
}

async function renderDrawer() {
  render(<ConsoleFrame />);
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  await screen.findByRole('dialog', { name: 'Menu' });
  return onBody();
}

/** One AsyncState per state, each in its own section: each has a status region. */
function States() {
  return (
    <div>
      {ASYNC.map((state) => (
        <section key={state} aria-label={`State ${state}`}>
          <AsyncState state={state} empty={{ title: `Empty ${state}` }} onRetry={noop}>
            <p>Content {state}</p>
          </AsyncState>
        </section>
      ))}
    </div>
  );
}

/** A toast in every tone, with an action, in the host. */
async function renderToasts() {
  const view = render(<ToastHost />);
  act(() => {
    for (const tone of [undefined, ...STATUS]) {
      showToast({
        message: `Toast ${tone ?? 'default'}`,
        tone,
        action: { label: 'Undo', onPress: noop },
      });
    }
  });
  await screen.findByText('Toast neutral');
  return view;
}

async function renderDialog() {
  render(
    <Dialog
      open
      onClose={noop}
      title="Edit notice"
      description="Residents see the change at once."
      size="lg"
      footer={
        <>
          <Button onPress={noop}>Save</Button>
          <Button tone="outline" onPress={noop}>
            Cancel
          </Button>
        </>
      }
    >
      <TextField label="Title" value="" onChangeText={noop} />
    </Dialog>,
  );
  return onBody();
}

async function renderConfirmation() {
  render(
    <ConfirmDialog
      visible
      title="Remove this resident?"
      body="They will be signed out on every phone."
      confirmLabel="Remove"
      destructive
      onConfirm={noop}
      onCancel={noop}
    />,
  );
  return onBody();
}

async function renderSheet() {
  render(
    <BottomSheet visible title="Choose a flat" onClose={noop}>
      <p>Flats</p>
    </BottomSheet>,
  );
  return onBody();
}

async function renderPopoverAndTooltip() {
  render(
    <main>
      <Popover title="Filters" trigger={<Button tone="outline">Filters</Button>}>
        <p>Choose filters</p>
      </Popover>
      <Tooltip content="Sends a test notification">
        <Button tone="ghost">Test</Button>
      </Tooltip>
    </main>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
  await userEvent.keyboard('{Escape}');
  await userEvent.tab();
  await screen.findByRole('tooltip');
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
  await screen.findByRole('dialog', { name: 'Filters' });
  return onBody();
}

describe.each([
  ['components', async () => render(<Gallery />)],
  ['form controls', async () => render(<Forms />)],
  ['admin blocks', async () => render(<Admin />)],
  ['console frame', async () => render(<ConsoleFrame />)],
  ['navigation drawer', renderDrawer],
  ['screen states', async () => render(<States />)],
  ['toasts', renderToasts],
  ['dialog', renderDialog],
  ['confirmation', renderConfirmation],
  ['sheet', renderSheet],
  ['popover and tooltip', renderPopoverAndTooltip],
])('the design system — %s', (_name, mount) => {
  it('uses only classes the tokens define', async () => {
    const { container } = await mount();
    await expect(classesOutsideDesignSystem(renderedClasses(container))).resolves.toEqual([]);
  });

  it('never types in a size or a colour', async () => {
    const { container } = await mount();
    expect(arbitraryValues(renderedClasses(container))).toEqual([]);
  });

  it('passes WCAG 2.2 A/AA', async () => {
    const { container } = await mount();
    await expect(a11yViolations(container)).resolves.toEqual([]);
  });

  it('never uses the maroon FILL as text — maroon text is primary-ink', async () => {
    // In dark mode the fill sits near 3:1 on the canvas: fine behind a white
    // label, unreadable as the label. The contrast matrix checks primary-ink.
    const { container } = await mount();
    expect(renderedClasses(container).filter((c) => /(^|:)text-primary$/.test(c))).toEqual([]);
  });
});
