'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DataTable,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Tabs,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { MenuEditor } from '@/components/canteen/MenuEditor';
import { api } from '@/lib/api';
import { nextPreOrderStep, orderItemsSummary, preOrderStatusView } from '@/lib/canteen';
import { formatCurrency, formatDate, formatTime, societyDay } from '@/lib/datetime';
import { flatLabel, plural, topDishSummary } from '@/lib/display';

interface AnalyticsResponse {
  /** Ratings per dish (getMenuAnalytics) — not orders. */
  topDishes: {
    dishId: string;
    name: string;
    averageRating?: number | null;
    totalRatings?: number | null;
  }[];
}

interface PreOrder {
  id: string;
  status: string;
  // A Decimal, so it arrives as a string. It was read as `total`, which the
  // API never sends — the column showed "₹NaN".
  totalAmount: string | number;
  pickupAt: string;
  items: { name: string; quantity: number; price: number }[];
  resident: {
    user: { name: string };
    flat?: { block?: string; number?: string };
  };
}

type Tab = 'menu' | 'preorders';

function TopDishes() {
  const { data } = useQuery({
    queryKey: ['canteen-analytics'],
    queryFn: () => api.get<AnalyticsResponse>('/canteen/admin/canteen/analytics'),
  });
  const top = data?.topDishes?.slice(0, 3) ?? [];

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <Heading level={2}>Best-rated dishes</Heading>
      {top.length ? (
        <ol className="flex flex-col gap-3">
          {top.map((d, i) => (
            <li key={d.dishId} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-label text-foreground"
              >
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-col">
                <Text variant="bodyStrong" numberOfLines={1}>
                  {d.name}
                </Text>
                <Text variant="caption" tone="muted">
                  {topDishSummary(d)}
                </Text>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Text tone="muted">No ratings yet.</Text>
      )}
    </Card>
  );
}

function PreOrders() {
  const qc = useQueryClient();
  // Taken once: the list is today's on the society's calendar, not the UTC
  // day it used to use (yesterday's orders until 05:30).
  const [today] = useState(() => societyDay());
  const query = useQuery({
    queryKey: ['canteen-preorders', today],
    queryFn: () => api.get<PreOrder[]>(`/canteen/pre-orders?date=${today}&scope=all`),
  });
  const orders = query.data ?? [];

  const advance = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/canteen/pre-orders/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['canteen-preorders'] }),
    onError: (err: Error) => toast.error(err.message || 'Not updated. Please try again.'),
  });

  const columns: DataColumn<PreOrder>[] = [
    { key: 'resident', header: 'Resident', cell: (o) => o.resident.user.name || '—' },
    { key: 'flat', header: 'Flat', cell: (o) => flatLabel(o.resident.flat) },
    {
      key: 'items',
      header: 'Items',
      cell: (o) => (
        <Text variant="caption" numberOfLines={2} className="max-w-xs">
          {orderItemsSummary(o.items)}
        </Text>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      numeric: true,
      cell: (o) => formatCurrency(Number(o.totalAmount)),
    },
    { key: 'pickup', header: 'Pickup', cell: (o) => formatTime(o.pickupAt) || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (o) => {
        const view = preOrderStatusView(o.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'action',
      header: 'Next step',
      hideHeader: true,
      cell: (o) => {
        const step = nextPreOrderStep(o.status);
        return step ? (
          <Button
            size="sm"
            loading={advance.isPending && advance.variables?.id === o.id}
            disabled={advance.isPending}
            accessibilityLabel={`${step.label}: ${o.resident.user.name}’s order`}
            onPress={() => advance.mutate({ id: o.id, status: step.status })}
          >
            {step.label}
          </Button>
        ) : null;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Text tone="muted">
        {formatDate(new Date())}
        {query.data ? ` · ${plural(orders.length, 'order')}` : ''}
      </Text>
      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ClipboardList aria-hidden="true" />,
          title: 'No pre-orders today',
          body: 'Orders residents place will appear here as they come in.',
        }}
      >
        <DataTable
          caption="Today’s pre-orders"
          density="compact"
          columns={columns}
          rows={orders}
          rowKey={(o) => o.id}
        />
      </AsyncState>
    </div>
  );
}

export default function CanteenPage() {
  const [tab, setTab] = useState<Tab>('menu');

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader title="Canteen" description="Each day’s menus, and today’s pre-orders." />
      <Tabs<Tab>
        accessibilityLabel="Canteen"
        value={tab}
        onChange={setTab}
        items={[
          {
            value: 'menu',
            label: 'Menu',
            content: (
              <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
                <MenuEditor />
                <div>
                  <TopDishes />
                </div>
              </div>
            ),
          },
          { value: 'preorders', label: 'Today’s pre-orders', content: <PreOrders /> },
        ]}
      />
    </div>
  );
}
