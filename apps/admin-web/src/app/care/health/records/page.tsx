'use client';

import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  FlaskConical,
  Image as ImageIcon,
  ScanLine,
  ShieldCheck,
  Syringe,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button, ErrorState, Heading, Text } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { fmtDateTime } from '@/lib/care-medical';

import { IconTile, LoadingRows, RowLink } from '../_components';

interface HealthRecord {
  id: string;
  name: string;
  type: string;
  date: string;
  fileType: string;
}

interface RecordsData {
  prescriptions: HealthRecord[];
  labReports: HealthRecord[];
  scans: HealthRecord[];
  vaccination: HealthRecord[];
  insurance: HealthRecord[];
}

const CATEGORIES: { key: keyof RecordsData; label: string; Icon: LucideIcon; tint: string }[] = [
  {
    key: 'prescriptions',
    label: 'Prescriptions',
    Icon: FileText,
    tint: 'bg-band text-primary-ink',
  },
  {
    key: 'labReports',
    label: 'Lab reports',
    Icon: FlaskConical,
    tint: 'bg-tone-info text-tone-info-ink',
  },
  {
    key: 'scans',
    label: 'Scans and X-rays',
    Icon: ScanLine,
    tint: 'bg-tone-progress text-tone-progress-ink',
  },
  {
    key: 'vaccination',
    label: 'Vaccinations',
    Icon: Syringe,
    tint: 'bg-tone-success text-tone-success-ink',
  },
  {
    key: 'insurance',
    label: 'Insurance',
    Icon: ShieldCheck,
    tint: 'bg-tone-neutral text-tone-neutral-ink',
  },
];

function Categories({ data }: { data: RecordsData }) {
  return (
    <div className="flex flex-col gap-6">
      {CATEGORIES.map((cat) => {
        const records = data[cat.key] ?? [];
        const headingId = `care-records-${cat.key}`;
        return (
          <section key={cat.key} className="flex flex-col gap-3" aria-labelledby={headingId}>
            <div className="flex items-center gap-2">
              <IconTile icon={cat.Icon} tint={cat.tint} size="sm" />
              <Heading level={2} id={headingId} className="text-headline">
                {cat.label}
              </Heading>
              {records.length > 0 && (
                <Text as="span" variant="caption" tone="muted">
                  ({records.length})
                </Text>
              )}
            </div>
            {records.length === 0 ? (
              <Text variant="body" tone="muted" className="rounded-card bg-muted px-4 py-3">
                None added yet.
              </Text>
            ) : (
              <ul className="flex flex-col gap-2">
                {records.map((rec) => (
                  <li key={rec.id}>
                    <RowLink
                      href={`/care/health/records/${rec.id}`}
                      title={rec.name}
                      subtitle={fmtDateTime(rec.date)}
                      icon={rec.fileType === 'pdf' ? FileText : ImageIcon}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default function RecordsPage() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useQuery<RecordsData>({
    queryKey: ['health-records'],
    queryFn: () => careApi.get<RecordsData>('/health/records'),
  });

  let body: React.ReactNode = null;
  if (isLoading) body = <LoadingRows count={4} />;
  else if (isError)
    body = (
      <ErrorState
        title="We couldn’t load your records"
        body="Your documents are safe. Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) body = <Categories data={data} />;

  return (
    <>
      <CareHeader
        title="Health records"
        back
        right={
          <Button
            size="sm"
            icon={<Upload />}
            onPress={() => router.push('/care/health/records/upload')}
          >
            Upload
          </Button>
        }
      />
      <CareBody>{body}</CareBody>
    </>
  );
}
