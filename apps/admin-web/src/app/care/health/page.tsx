'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, Check, FolderOpen, Pill, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button, Card, EmptyState, ErrorState, Heading, Text, cn } from '@marzi/ui-web';

import { BottomNav, CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { VITAL_TYPES, vitalValue, type VitalsSummary } from '@/lib/care-health';

import { IconTile, LoadingRows, RowLink, VITAL_META } from './_components';

interface MedReminder {
  id: string;
  name: string;
  dosage: string;
  time: string;
  taken: boolean;
}

interface TodaySummary {
  vitals: VitalsSummary;
  medications: MedReminder[];
}

const QUICK_LINKS = [
  {
    href: '/care/health/vitals',
    title: 'Readings',
    subtitle: 'Blood pressure, sugar, weight, oxygen',
    icon: Activity,
    tint: 'bg-tone-danger text-tone-danger-ink',
  },
  {
    href: '/care/health/medications',
    title: 'Medicines',
    subtitle: 'Today’s doses and reminders',
    icon: Pill,
    tint: 'bg-tone-warning text-tone-warning-ink',
  },
  {
    href: '/care/health/records',
    title: 'Records',
    subtitle: 'Reports and documents',
    icon: FolderOpen,
    tint: 'bg-tone-neutral text-tone-neutral-ink',
  },
];

function SectionHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-2">
      <Heading level={2} className="text-headline">
        {title}
      </Heading>
      {action}
    </div>
  );
}

function Today({ data }: { data: TodaySummary }) {
  const router = useRouter();
  return (
    <>
      <section className="flex flex-col gap-2">
        <SectionHead
          title="Today’s readings"
          action={
            <Button
              tone="ghost"
              size="sm"
              icon={<Plus />}
              onPress={() => router.push('/care/health/vitals/log')}
              className="-mr-3"
            >
              Add reading
            </Button>
          }
        />
        <ul className="grid grid-cols-2 gap-3">
          {VITAL_TYPES.map((type) => {
            const meta = VITAL_META[type];
            const value = vitalValue(type, data.vitals);
            return (
              <li key={type}>
                <Link
                  href={`/care/health/vitals?tab=${type}`}
                  aria-label={`${meta.label}: ${value === '—' ? 'not taken today' : `${value} ${meta.unit}`}`}
                  className={cn(
                    'flex h-full flex-col gap-2 rounded-card border border-card-border bg-card p-4 shadow-card',
                    'transition duration-fast ease-out-marzi hover:shadow-card-raised',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  )}
                >
                  <IconTile icon={meta.Icon} tint={meta.tint} size="sm" />
                  <span className="flex items-baseline gap-1">
                    <Text as="span" variant="title2" className="tabular-nums">
                      {value}
                    </Text>
                    <Text as="span" variant="caption" tone="muted">
                      {meta.unit}
                    </Text>
                  </span>
                  <Text as="span" variant="caption" tone="muted">
                    {meta.label}
                  </Text>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <SectionHead
          title="Medicines today"
          action={
            <Button
              tone="ghost"
              size="sm"
              onPress={() => router.push('/care/health/medications')}
              className="-mr-3"
            >
              See all
            </Button>
          }
        />
        {data.medications.length === 0 ? (
          <Card>
            <EmptyState title="Nothing to take today" body="Medicines you add will show up here." />
          </Card>
        ) : (
          <Card padding="none" className="divide-y divide-border">
            {data.medications.map((med) => (
              <div key={med.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full border-2 [&_svg]:size-4',
                    med.taken
                      ? 'border-success bg-tone-success text-tone-success-ink'
                      : 'border-border-strong',
                  )}
                >
                  {med.taken && <Check />}
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Text as="span" variant="bodyStrong">
                    {med.name}
                  </Text>
                  <Text as="span" variant="caption" tone="muted">
                    {med.dosage} · {med.time}
                  </Text>
                </div>
                <Text
                  as="span"
                  variant="label"
                  className={med.taken ? 'text-tone-success-ink' : 'text-muted-foreground'}
                >
                  {med.taken ? 'Taken' : 'Not yet'}
                </Text>
              </div>
            ))}
          </Card>
        )}
      </section>
    </>
  );
}

export default function HealthHubPage() {
  const { data, isLoading, isError, refetch } = useQuery<TodaySummary>({
    queryKey: ['health-today'],
    queryFn: () => careApi.get<TodaySummary>('/health/today'),
  });

  let today: React.ReactNode = null;
  if (isLoading) today = <LoadingRows count={2} height={120} />;
  else if (isError)
    today = (
      <ErrorState
        title="We couldn’t load today’s summary"
        body="Your readings are safe. Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) today = <Today data={data} />;

  return (
    <>
      <CareHeader title="Health" subtitle="Your readings, medicines and records" />
      <CareBody className="flex flex-col gap-6">
        <ul className="flex flex-col gap-3">
          {QUICK_LINKS.map((q) => (
            <li key={q.href}>
              <RowLink {...q} />
            </li>
          ))}
        </ul>
        {today}
      </CareBody>
      <BottomNav />
    </>
  );
}
