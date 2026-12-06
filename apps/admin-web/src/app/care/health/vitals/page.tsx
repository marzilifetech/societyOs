'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { formatWhen } from '@marzi/ui-core';
import { Button, Card, EmptyState, ErrorState, SegmentedControl, Text } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { VITAL_TYPES, isVitalType, type VitalType } from '@/lib/care-health';

import { LoadingRows, MiniChart, RowLink, VITAL_META } from '../_components';

interface VitalReading {
  id: string;
  value: string;
  unit: string;
  recordedAt: string;
  notes?: string;
}

interface VitalsData {
  readings: VitalReading[];
  sparkline: number[];
}

const TABS = VITAL_TYPES.map((t) => ({ value: t, label: VITAL_META[t].short }));

function Readings({ type, data }: { type: VitalType; data: VitalsData }) {
  const meta = VITAL_META[type];
  const min = data.sparkline.length ? Math.min(...data.sparkline) : undefined;
  const max = data.sparkline.length ? Math.max(...data.sparkline) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <Text variant="label" tone="muted">
          {meta.label} · last 7 days
        </Text>
        <MiniChart values={data.sparkline} label={`${meta.label}, last 7 days`} />
        {min !== undefined && max !== undefined && (
          <div className="flex justify-between">
            <Text as="span" variant="caption" tone="muted">
              Lowest {min}
            </Text>
            <Text as="span" variant="caption" tone="muted">
              Highest {max}
            </Text>
          </div>
        )}
      </Card>

      <RowLink
        href={`/care/health/vitals/${type}`}
        title="30-day history"
        subtitle="Every reading, with lowest, average and highest"
      />

      {data.readings.length === 0 ? (
        <EmptyState
          icon={<meta.Icon />}
          title="No readings yet"
          body={`Add your first ${meta.label.toLowerCase()} reading and it will show up here.`}
        />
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
                      {r.unit || meta.unit}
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
    </div>
  );
}

function VitalsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get('tab');
  const [tab, setTab] = useState<VitalType>(isVitalType(initial) ? initial : 'bp');

  const { data, isLoading, isError, refetch } = useQuery<VitalsData>({
    queryKey: ['vitals', tab],
    queryFn: () => careApi.get<VitalsData>(`/health/vitals?type=${tab}&days=7`),
  });

  let body: React.ReactNode = null;
  if (isLoading) body = <LoadingRows />;
  else if (isError)
    body = (
      <ErrorState
        title="We couldn’t load your readings"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) body = <Readings type={tab} data={data} />;

  return (
    <>
      <CareHeader
        title="Readings"
        back
        right={
          <Button
            size="sm"
            icon={<Plus />}
            onPress={() => router.push(`/care/health/vitals/log?type=${tab}`)}
          >
            Add
          </Button>
        }
      />
      <CareBody className="flex flex-col gap-4">
        <SegmentedControl
          accessibilityLabel="Reading"
          options={TABS}
          value={tab}
          onChange={setTab}
        />
        {body}
      </CareBody>
    </>
  );
}

export default function VitalsPage() {
  return (
    <Suspense fallback={<CareHeader title="Readings" back />}>
      <VitalsInner />
    </Suspense>
  );
}
