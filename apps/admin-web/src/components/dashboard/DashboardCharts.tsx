'use client';

import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { colorVar } from '@marzi/tokens';
import { Card, Heading, Skeleton, Text } from '@marzi/ui-web';

import { useComplaintsByCategory, useServiceRequestTrend } from '@/components/dashboard/queries';
import { humanizeEnum } from '@/lib/display';
import { useReducedMotion } from '@/lib/useReducedMotion';

const HEIGHT = 220;

/** Chart colours from the palette roles, so dark mode and a re-brand reach the charts too. */
const INK = {
  primary: colorVar('primary'),
  primarySoft: colorVar('primary', 0.12),
  grid: colorVar('border'),
  tick: colorVar('muted-foreground'),
};
const TICK = { fontSize: 12, fill: INK.tick };
const TOOLTIP = {
  contentStyle: {
    background: colorVar('card'),
    border: `1px solid ${colorVar('border')}`,
    borderRadius: 12,
    color: colorVar('foreground'),
  },
};

function ChartCard({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card padding="lg">
      <figure aria-labelledby={id} className="m-0 flex flex-col gap-4">
        <figcaption className="flex flex-col gap-1">
          <Heading level={2} id={id}>
            {title}
          </Heading>
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        </figcaption>
        {children}
      </figure>
    </Card>
  );
}

function ChartEmpty({ children }: { children: string }) {
  return (
    <div className="flex items-center justify-center" style={{ height: HEIGHT }}>
      <Text tone="muted">{children}</Text>
    </div>
  );
}

/** Complaints by category and service requests over 30 days. */
export function DashboardCharts() {
  const reduced = useReducedMotion();
  const { data: complaints } = useComplaintsByCategory();
  const { data: trend } = useServiceRequestTrend();

  let complaintsBody: ReactNode;
  if (complaints === undefined) complaintsBody = <Skeleton height={HEIGHT} />;
  else if (complaints.length === 0)
    complaintsBody = <ChartEmpty>No complaints recorded</ChartEmpty>;
  else
    complaintsBody = (
      <ResponsiveContainer width="100%" height={HEIGHT}>
        <BarChart data={complaints.map((c) => ({ ...c, category: humanizeEnum(c.category) }))}>
          <CartesianGrid strokeDasharray="3 3" stroke={INK.grid} vertical={false} />
          <XAxis dataKey="category" tick={TICK} axisLine={false} tickLine={false} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
          <Tooltip {...TOOLTIP} cursor={{ fill: INK.primarySoft }} />
          <Bar
            dataKey="count"
            name="Complaints"
            fill={INK.primary}
            radius={[6, 6, 0, 0]}
            isAnimationActive={!reduced}
          />
        </BarChart>
      </ResponsiveContainer>
    );

  let trendBody: ReactNode;
  if (trend === undefined) trendBody = <Skeleton height={HEIGHT} />;
  else if (trend.every((d) => d.count === 0))
    trendBody = <ChartEmpty>No service requests in the last 30 days</ChartEmpty>;
  else
    trendBody = (
      <ResponsiveContainer width="100%" height={HEIGHT}>
        <AreaChart data={trend}>
          <CartesianGrid strokeDasharray="3 3" stroke={INK.grid} vertical={false} />
          <XAxis dataKey="day" tick={TICK} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
          <Tooltip {...TOOLTIP} />
          <Area
            type="monotone"
            dataKey="count"
            name="Requests"
            stroke={INK.primary}
            strokeWidth={2}
            fill={INK.primarySoft}
            isAnimationActive={!reduced}
          />
        </AreaChart>
      </ResponsiveContainer>
    );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        id="chart-complaints"
        title="Complaints by category"
        description="The five most common, across every complaint on record."
      >
        {complaintsBody}
      </ChartCard>
      <ChartCard
        id="chart-sr-trend"
        title="Service requests, last 30 days"
        description="New requests each day."
      >
        {trendBody}
      </ChartCard>
    </div>
  );
}
