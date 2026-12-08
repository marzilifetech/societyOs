'use client';

import { ArrowLeft } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import {
  Badge,
  Button,
  Card,
  cn,
  DataTable,
  ErrorState,
  Heading,
  Skeleton,
  StatusChip,
  Text,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

/** The fields of GET /admin/staff/:id that the summary draws. */
type StaffSummaryRecord = {
  name?: string | null;
  phone?: string | null;
  department?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  categories?: string[] | null;
  joiningDate?: string | null;
  leavingDate?: string | null;
  salary?: number | null;
  pendingLoansCount?: number | null;
};

/** One row of GET /admin/staff/:id/documents. */
type StaffDocument = {
  id?: string;
  documentType?: string | null;
  type?: string | null;
  verifiedAt?: string | null;
  uploadedAt?: string | null;
  fileUrl?: string | null;
  url?: string | null;
};

/** One row of GET /admin/staff/:id/salary-slips. */
type SalarySlip = {
  id: string;
  period?: string | null;
  netPay?: number | string | null;
  grossPay?: number | string | null;
  fileUrl?: string | null;
};

/** Back to wherever the office came from — the browser's back, as before. */
export function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <TextLink onPress={onPress} className="min-h-12 w-fit">
      <ArrowLeft aria-hidden="true" className="size-5" />
      Back to Staff
    </TextLink>
  );
}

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

export function LoadingStaffDetail() {
  return (
    <div className="flex max-w-4xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <p role="status" className="sr-only">
        Loading…
      </p>
      <Skeleton height={56} />
      <Card padding="lg">
        <div className="flex flex-col gap-3">
          <Skeleton height={24} />
          <Skeleton height={96} />
        </div>
      </Card>
      <Skeleton height={48} />
    </div>
  );
}

/** Ex-staff, their department, and loans waiting on the office. */
export function StaffChips({
  staff,
  isExStaff,
  departmentLabel,
}: {
  staff: StaffSummaryRecord;
  isExStaff: boolean;
  departmentLabel: string | null | undefined;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {isExStaff && <StatusChip tone="neutral">Ex-Staff</StatusChip>}
      {staff?.department && <Badge tone="neutral">{departmentLabel}</Badge>}
      {(staff?.pendingLoansCount ?? 0) > 0 && (
        <StatusChip tone="warning">
          {staff.pendingLoansCount} pending loan{staff.pendingLoansCount === 1 ? '' : 's'}
        </StatusChip>
      )}
    </div>
  );
}

function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Text as="dt" variant="caption" tone="muted">
        {label}
      </Text>
      <Text as="dd" variant="body" className={cn('m-0 break-words', className)}>
        {children}
      </Text>
    </div>
  );
}

/** Label over value, two to a row on a wide screen — the same rows as before. */
export function StaffFacts({ staff, age }: { staff: StaffSummaryRecord; age: number | null }) {
  return (
    <dl className="m-0 grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Fact label="Phone">{staff?.phone}</Fact>
      {staff?.gender && (
        <Fact label="Gender" className="capitalize">
          {staff.gender.toLowerCase()}
        </Fact>
      )}
      {age !== null && (
        <Fact label="Age">
          {age} yrs{' '}
          {staff.dateOfBirth ? `(${new Date(staff.dateOfBirth).toLocaleDateString('en-IN')})` : ''}
        </Fact>
      )}
      <Fact label="Categories">{staff?.categories?.join(', ') || '-'}</Fact>
      <Fact label="Joining Date">
        {staff?.joiningDate ? new Date(staff.joiningDate).toLocaleDateString('en-IN') : '-'}
      </Fact>
      {staff?.leavingDate && (
        <Fact label="Leaving Date" className="text-tone-danger-ink">
          {new Date(staff.leavingDate).toLocaleDateString('en-IN')}
        </Fact>
      )}
      {/* `!= null`, not `&&`: a salary of 0 printed a bare "0" and no row. */}
      {staff?.salary != null ? (
        <Fact label="Monthly Salary">₹{staff.salary.toLocaleString('en-IN')}</Fact>
      ) : null}
    </dl>
  );
}

/**
 * A salary amount, as the browser's own number input (min 0, steps of 100),
 * labelled and drawn as a ui-web field. Kept a number input on purpose: the
 * Salary tab's migration is look only.
 */
export function AmountField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="mb-1.5 text-label text-foreground">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={0}
        step="100"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        className="min-h-12 rounded-control border border-input bg-card px-4 text-body text-foreground outline-none transition duration-fast ease-out-marzi placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}

/** The browser's file picker, labelled, with its button drawn as a pill. */
export function FileField({
  label,
  accept,
  onChange,
}: {
  label: string;
  accept: string;
  onChange: (file: File | null) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label text-foreground">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        className="text-body text-foreground file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-muted file:px-5 file:font-bold file:text-foreground hover:file:bg-band"
      />
    </div>
  );
}

function documentLabel(doc: StaffDocument): string {
  return (doc.documentType ?? doc.type ?? '').replace('_', ' ');
}

function DocumentRow({
  doc,
  canWrite,
  verifying,
  onVerify,
  onDelete,
}: {
  doc: StaffDocument;
  canWrite: boolean;
  /** This row's Verify is saving. */
  verifying: boolean;
  onVerify: (docId: string) => void;
  onDelete: (docId: string) => void;
}) {
  const label = documentLabel(doc);
  const docId = doc.id;
  const url = doc.fileUrl ?? doc.url ?? '';
  let file: ReactNode = null;
  if (/^https:\/\//i.test(url)) {
    file = (
      <TextLink href={url} external className="min-h-12">
        View
      </TextLink>
    );
  } else if (url) {
    // Private uploads (IDs) have no public address to open.
    file = (
      <Text as="span" variant="caption" tone="muted">
        Stored securely
      </Text>
    );
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="neutral">{label}</Badge>
        {doc.verifiedAt && <StatusChip tone="success">Verified</StatusChip>}
        {doc.uploadedAt && (
          <Text as="span" variant="caption" tone="muted">
            {new Date(doc.uploadedAt).toLocaleDateString('en-IN')}
          </Text>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {file}
        {canWrite && docId && !doc.verifiedAt && (
          <Button
            size="sm"
            tone="outline"
            accessibilityLabel={`Verify ${label}`}
            loading={verifying}
            onPress={() => onVerify(docId)}
          >
            Verify
          </Button>
        )}
        {canWrite && docId && (
          <Button
            size="sm"
            tone="destructive"
            accessibilityLabel={`Delete ${label}`}
            onPress={() => onDelete(docId)}
          >
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}

/** The documents list: failed, loading, none, or the rows — in that order, as before. */
export function StaffDocumentList({
  documents,
  failed,
  onRetry,
  canWrite,
  verifyingId,
  onVerify,
  onDelete,
}: {
  documents: StaffDocument[] | undefined;
  failed: boolean;
  onRetry: () => void;
  canWrite: boolean;
  /** The document whose Verify is saving, if any. */
  verifyingId?: string;
  onVerify: (docId: string) => void;
  onDelete: (docId: string) => void;
}) {
  if (failed) return <ErrorState onRetry={onRetry} body="Documents couldn't be loaded." />;
  if (!documents) return <Skeleton height={48} />;
  if (documents.length === 0) {
    return (
      <Text variant="body" tone="muted">
        No documents uploaded yet.
      </Text>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {documents.map((doc, i) => (
        <DocumentRow
          key={doc.id ?? i}
          doc={doc}
          canWrite={canWrite}
          verifying={!!doc.id && doc.id === verifyingId}
          onVerify={onVerify}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

const rupees = (n: number | string | null | undefined) => `₹${Number(n).toLocaleString('en-IN')}`;

const SLIP_COLUMNS: DataColumn<SalarySlip>[] = [
  { key: 'period', header: 'Period', cell: (s) => s.period },
  { key: 'net', header: 'Net', numeric: true, cell: (s) => rupees(s.netPay) },
  { key: 'gross', header: 'Gross', numeric: true, cell: (s) => rupees(s.grossPay) },
  {
    key: 'file',
    header: 'Download',
    hideHeader: true,
    cell: (s) =>
      s.fileUrl ? (
        <TextLink href={s.fileUrl} external className="min-h-12">
          Download
        </TextLink>
      ) : null,
  },
];

/** Salary slips: not for this role, failed, loading, none, or the table — as before. */
export function SalarySlipList({
  canSeePay,
  slips,
  failed,
  onRetry,
}: {
  canSeePay: boolean;
  slips: SalarySlip[] | undefined;
  failed: boolean;
  onRetry: () => void;
}) {
  if (!canSeePay) {
    return (
      <Text variant="body" tone="muted">
        Your role can&apos;t view salary slips.
      </Text>
    );
  }
  if (failed) return <ErrorState onRetry={onRetry} body="Salary slips couldn't be loaded." />;
  if (!slips) return <Skeleton height={48} />;
  if (slips.length === 0) {
    return (
      <Text variant="body" tone="muted">
        No salary slips generated yet.
      </Text>
    );
  }
  return (
    <DataTable
      caption="Salary slips"
      density="compact"
      columns={SLIP_COLUMNS}
      rows={slips}
      rowKey={(s) => s.id}
    />
  );
}
