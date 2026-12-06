'use client';

import Link from 'next/link';

import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  StatusChip,
  Text,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

import { formatDate } from '@/lib/datetime';
import {
  documentsView,
  initials,
  kycPips,
  residentFlat,
  residentStatusView,
  residentTower,
  type AdminResident,
} from '@/lib/residents';

/** The person, linked to their record: a link, so it works from the keyboard and opens in a new tab. */
function PersonCell({ r }: { r: AdminResident }) {
  return (
    <div className="flex min-w-48 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-band text-caption font-bold text-primary-ink"
      >
        {initials(r.name)}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <TextLink asChild className="w-fit">
          <Link href={`/residents/${r.id}`}>{r.name || 'Unnamed resident'}</Link>
        </TextLink>
        <div className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="caption" tone="muted">
            {r.phone || '—'}
          </Text>
          {/* Committee members are residents too: both are held at once. */}
          {r.isSocietyAdmin ? <Badge tone="info">{r.adminRoleName ?? 'Admin'}</Badge> : null}
        </div>
      </div>
    </div>
  );
}

const flatColumn: DataColumn<AdminResident> = {
  key: 'flat',
  header: 'Flat',
  cell: (r) => (
    <div className="flex flex-col whitespace-nowrap">
      <Text as="span" variant="bodyStrong">
        {residentFlat(r)}
      </Text>
      <Text as="span" variant="caption" tone="muted">
        {residentTower(r) === '—' ? '' : `Tower ${residentTower(r)}`}
      </Text>
    </div>
  ),
};

type AllProps = {
  rows: AdminResident[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onMakeAdmin: (r: AdminResident) => void;
  onRemoveAdmin: (r: AdminResident) => void;
  removingAdminFor: string | null;
};

/** Everyone, with a select box for messaging and the admin-access action. */
export function ResidentsTable({
  rows,
  selected,
  onToggle,
  onMakeAdmin,
  onRemoveAdmin,
  removingAdminFor,
}: AllProps) {
  const columns: DataColumn<AdminResident>[] = [
    {
      key: 'select',
      header: 'Select',
      hideHeader: true,
      cell: (r) => (
        <Checkbox
          label={`Select ${r.name ?? 'resident'}`}
          value={selected.has(r.id)}
          onValueChange={() => onToggle(r.id)}
          className="py-0 [&>span]:sr-only"
        />
      ),
    },
    { key: 'person', header: 'Resident', cell: (r) => <PersonCell r={r} /> },
    flatColumn,
    {
      key: 'status',
      header: 'Status',
      cell: (r) => {
        const s = residentStatusView(r.status);
        return <StatusChip tone={s.tone}>{s.label}</StatusChip>;
      },
    },
    {
      key: 'app',
      header: 'App',
      cell: (r) =>
        r.appActivatedAt ? (
          <StatusChip tone="success">Using the app</StatusChip>
        ) : (
          <StatusChip tone="neutral">Not signed in yet</StatusChip>
        ),
    },
    {
      key: 'joined',
      header: 'Joined',
      cell: (r) => (
        <Text as="span" variant="caption" tone="muted" className="whitespace-nowrap">
          {formatDate(r.createdAt) || '—'}
        </Text>
      ),
    },
    {
      key: 'admin',
      header: 'Admin access',
      hideHeader: true,
      cell: (r) =>
        r.isSocietyAdmin ? (
          <Button
            size="sm"
            tone="ghost"
            loading={removingAdminFor === r.userId}
            className="whitespace-nowrap"
            onPress={() => onRemoveAdmin(r)}
            accessibilityLabel={`Remove admin access from ${r.name}`}
          >
            Remove admin
          </Button>
        ) : (
          <Button
            size="sm"
            tone="outline"
            className="whitespace-nowrap"
            onPress={() => onMakeAdmin(r)}
            accessibilityLabel={`Make ${r.name} a society admin`}
          >
            Make admin
          </Button>
        ),
    },
  ];
  return (
    <DataTable
      caption="Residents"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      density="compact"
    />
  );
}

type PendingProps = {
  rows: AdminResident[];
  onApprove: (r: AdminResident) => void;
  onReject: (r: AdminResident) => void;
  approving: string | null;
};

const RESIDENT_TYPE: Record<string, string> = { OWNER: 'Owner', TENANT: 'Tenant' };

/** People waiting to be let in, with their documents at a glance. */
export function PendingResidentsTable({ rows, onApprove, onReject, approving }: PendingProps) {
  const columns: DataColumn<AdminResident>[] = [
    { key: 'person', header: 'Resident', cell: (r) => <PersonCell r={r} /> },
    flatColumn,
    {
      key: 'type',
      header: 'Type',
      cell: (r) => (
        <Text as="span" variant="body">
          {RESIDENT_TYPE[r.type ?? ''] ?? '—'}
        </Text>
      ),
    },
    {
      key: 'documents',
      header: 'Documents',
      cell: (r) => {
        const docs = documentsView(r.documentsStatus);
        return (
          <div className="flex min-w-44 flex-col gap-2">
            <StatusChip tone={docs.tone}>{docs.label}</StatusChip>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Uploaded">
              {kycPips(r).map((pip) => (
                <li key={pip.label}>
                  <Badge tone={pip.present ? 'success' : 'neutral'}>
                    {pip.present ? '✓ ' : ''}
                    {pip.label}
                    <span className="sr-only">{pip.present ? ' uploaded' : ' missing'}</span>
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (r) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            loading={approving === r.id}
            disabled={approving !== null && approving !== r.id}
            onPress={() => onApprove(r)}
            accessibilityLabel={`Approve ${r.name}`}
          >
            Approve
          </Button>
          <Button
            size="sm"
            tone="outline"
            onPress={() => onReject(r)}
            accessibilityLabel={`Reject ${r.name}`}
          >
            Reject
          </Button>
        </div>
      ),
    },
  ];
  return (
    <DataTable
      caption="Residents waiting for approval"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      density="compact"
    />
  );
}
