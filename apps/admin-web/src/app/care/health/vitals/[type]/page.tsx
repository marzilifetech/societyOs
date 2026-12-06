'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { useParams } from 'next/navigation';

import { formatWhen } from '@marzi/ui-core';
import { Card, EmptyState, ErrorState, Heading, Text } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { isVitalType } from '@/lib/care-health';

import { LoadingRows, MiniChart, VITAL_META, type VitalMeta } from '../../_components';

interface VitalReading {
  id: string;
  value: string;
  unit: string;
  recordedAt: string;
  notes?: string;
}

interface VitalHistory {
  readings: VitalReading[];
  chart: number[];
  stats: { min: number; max: number; avg: number };
  unit: string;
}

const FALLBACK_META: VitalMeta = {
  label: 'Reading',
  short: 'Reading',
  unit: '',
  placeholder: '',
  Icon: Activity,
  tint: 'bg-band text-primary-ink',
};

function History({ data, meta }: { data: VitalHistory; meta: VitalMeta }) {
  const unit = data.unit || meta.unit;
  const stats = [
    { label: 'Lowest', value: data.stats.min },
    { label: 'Average', value: data.stats.avg },
    { label: 'Highest', value: data.stats.max },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <Text variant="label" tone="muted">
          Last 30 days
        </Text>
        <MiniChart values={data.chart} recent={7} label={`${meta.label}, last 30 days`} />
        <div className="flex justify-between">
          <Text as="span" variant="caption" tone="muted">
            30 days ago
          </Text>
          <Text as="span" variant="caption" tone="muted">
            Today
          </Text>
        </div>
      </Card>

      <dl className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Card
            key={s.label}
            padding="sm"
            className="flex flex-col items-center gap-0.5 text-center"
          >
            <Text as="dt" variant="caption" tone="muted" className="order-2">
              {s.label}
            </Text>
            <Text as="dd" variant="title3" className="order-1 tabular-nums">
              {s.value}
              <span className="ml-1 text-caption text-muted-foreground">{unit}</span>
            </Text>
          </Card>
        ))}
      </dl>

      <section className="flex flex-col gap-3" aria-labelledby="care-all-readings">
        <Heading level={2} id="care-all-readings" className="text-headline">
          All readings
        </Heading>
        {data.readings.length === 0 ? (
          <EmptyState icon={<meta.Icon />} title="No readings in the last 30 days" />
        ) : (
          <ul className="flex flex-col gap-3">
            {data.readings.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="flex items-baseline gap-1">
                      <Text as="span" variant="title3" className="tabular-nums">
                        {r.value}
                      </Text>
                      <Text as="span" variant="caption" tone="muted">
                        {r.unit || unit}
                      </Text>
                    </span>
                    <Text as="span" variant="caption" tone="muted">
                      {formatWhen(new Date(r.recordedAt))}
                    </Text>
                  </div>
                  {r.notes && (
                    <Text variant="body" tone="muted">
                      {r.notes}
                    </Text>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function VitalTypePage() {
  const { type } = useParams<{ type: string }>();
  const meta: VitalMeta = isVitalType(type) ? VITAL_META[type] : FALLBACK_META;

  const { data, isLoading, isError, refetch } = useQuery<VitalHistory>({
    queryKey: ['vitals-history', type],
    queryFn: () => careApi.get<VitalHistory>(`/health/vitals/${type}?days=30`),
    enabled: !!type,
  });

  let body: React.ReactNode = null;
  if (isLoading) body = <LoadingRows count={2} height={120} />;
  else if (isError)
    body = (
      <ErrorState
        title="We couldn’t load this history"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) body = <History data={data} meta={meta} />;

  return (
    <>
      <CareHeader title={meta.label} subtitle="30-day history" back />
      <CareBody>{body}</CareBody>
    </>
  );
}
