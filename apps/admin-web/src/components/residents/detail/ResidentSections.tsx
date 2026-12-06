'use client';

import { FileX } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button, Card, Heading, StatusChip, Text, TextLink } from '@marzi/ui-web';

import { formatDate } from '@/lib/datetime';
import {
  aadhaarCaption,
  ageLabel,
  documentsView,
  flatOptionLabel,
  residentFlat,
} from '@/lib/residents';

import type { ResidentDetail, ResidentDocuments } from './useResidentDetail';

/** A titled card; the heading names the region for screen readers. */
export function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card padding="lg">
      <section aria-labelledby={id} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading level={2} id={id} className="text-title-3">
            {title}
          </Heading>
          {action}
        </div>
        {children}
      </section>
    </Card>
  );
}

/** Label over value, two to a row on a wide screen. Empty values are left out. */
function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== '');
  return (
    <dl className="m-0 grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {shown.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1">
          <Text as="dt" variant="caption" tone="muted">
            {label}
          </Text>
          <Text as="dd" variant="body" className="m-0 break-words">
            {value}
          </Text>
        </div>
      ))}
    </dl>
  );
}

const TYPE: Record<string, string> = { OWNER: 'Owner', TENANT: 'Tenant' };

export function ProfileFacts({ r }: { r: ResidentDetail }) {
  const age = ageLabel(r.dateOfBirth);
  const born = formatDate(r.dateOfBirth, 'UTC');
  return (
    <Facts
      rows={[
        ['Phone', r.phone],
        ['Email', r.email],
        ['Flat', r.flat?.number ? flatOptionLabel({ id: '', ...r.flat }) : residentFlat(r)],
        ['Lives there as', TYPE[r.type ?? ''] ?? null],
        ['Date of birth', born ? `${born}${age ? ` (${age})` : ''}` : null],
        ['Role in the society', r.roleNote],
        ['Joined', formatDate(r.createdAt)],
        ['Moved in', formatDate(r.moveInDate)],
        ['Moved out', formatDate(r.moveOutDate)],
        ['Using the app since', formatDate(r.appActivatedAt)],
      ]}
    />
  );
}

export function EmergencyFacts({ r }: { r: ResidentDetail }) {
  const ec = r.emergencyContact;
  if (!ec?.name && !ec?.phone) {
    return (
      <Text variant="body" tone="muted">
        None given yet. Add one with Edit.
      </Text>
    );
  }
  return (
    <Facts
      rows={[
        ['Name', ec.name],
        ['Phone', ec.phone ? <TextLink href={`tel:${ec.phone}`}>{ec.phone}</TextLink> : null],
      ]}
    />
  );
}

/**
 * One document: a thumbnail that opens the signed image in a new tab, or a
 * plain "Not uploaded". `<img>`, not next/image: signed media URLs are not on
 * an allow-listed host, and the thumbnail is small.
 */
function DocumentTile({
  label,
  href,
  caption,
}: {
  label: string;
  href: string | null | undefined;
  caption?: string;
}) {
  if (!href) {
    return (
      <li className="flex min-h-20 items-center gap-3 rounded-control border border-border bg-band-subtle p-3">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-control bg-muted text-muted-foreground">
          <FileX aria-hidden="true" className="size-6" />
        </span>
        <span className="flex flex-col">
          <Text as="span" variant="bodyStrong">
            {label}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            Not uploaded
          </Text>
        </span>
      </li>
    );
  }
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-20 items-center gap-3 rounded-control border border-card-border bg-card p-3 transition duration-fast ease-out-marzi hover:bg-band-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt=""
          className="size-14 shrink-0 rounded-control border border-border bg-card object-cover"
        />
        <span className="flex min-w-0 flex-col">
          <Text as="span" variant="bodyStrong" tone="link">
            {label}
          </Text>
          <Text as="span" variant="caption" tone="muted" className="truncate">
            {caption ?? 'Open full size'}
          </Text>
          <span className="sr-only"> (opens in a new tab)</span>
        </span>
      </a>
    </li>
  );
}

type DocsProps = {
  r: ResidentDetail;
  docs: ResidentDocuments | null | undefined;
  busy: 'VERIFIED' | 'REJECTED' | null;
  onVerify: () => void;
  onReject: () => void;
};

export function DocumentsSection({ r, docs, busy, onVerify, onReject }: DocsProps) {
  const view = documentsView(r.documentsStatus);
  const uploaded = !!(docs?.aadhaarUrl || docs?.panUrl || docs?.addressProof || docs?.idProof);
  return (
    <Section
      id="resident-documents"
      title="ID documents"
      action={<StatusChip tone={view.tone}>{view.label}</StatusChip>}
    >
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        <DocumentTile
          label="Aadhaar"
          href={docs?.aadhaarUrl}
          caption={aadhaarCaption(docs?.aadhaarLast4)}
        />
        <DocumentTile
          label="PAN"
          href={docs?.panUrl}
          caption={docs?.panNumber ?? 'Number not given'}
        />
        <DocumentTile label="Address proof" href={docs?.addressProof} />
        {docs?.idProof ? <DocumentTile label="Other ID" href={docs.idProof} /> : null}
      </ul>
      {/* Something to act on, and not already in that state. */}
      {uploaded ? (
        <div className="flex flex-wrap gap-3">
          {r.documentsStatus !== 'VERIFIED' ? (
            <Button
              size="sm"
              loading={busy === 'VERIFIED'}
              disabled={busy !== null}
              onPress={onVerify}
            >
              Mark as verified
            </Button>
          ) : null}
          {r.documentsStatus !== 'REJECTED' ? (
            <Button
              size="sm"
              tone="outline"
              loading={busy === 'REJECTED'}
              disabled={busy !== null}
              onPress={onReject}
            >
              Reject documents
            </Button>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
