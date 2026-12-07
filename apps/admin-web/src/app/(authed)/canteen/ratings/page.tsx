'use client';

import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Star } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DataTable,
  DateField,
  Dialog,
  PageHeader,
  SegmentedControl,
  Skeleton,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { MEAL_TYPES } from '@/lib/canteen';
import { formatDate } from '@/lib/datetime';
import { humanizeEnum, plural } from '@/lib/display';

interface DishRating {
  dishId: string;
  dishName: string;
  mealType: string;
  avgRating: number;
  reviewCount: number;
}

/** GET /canteen/admin/canteen/dishes/:id/reviews — a page of one dish's reviews. */
interface DishReviews {
  items: {
    id: string;
    residentName: string;
    rating: number;
    comment: string | null;
    createdAt: string;
  }[];
  total: number;
  avg: number;
}

type MealFilter = 'ALL' | (typeof MEAL_TYPES)[number];

/** "4.3 of 5" — a number, not a row of coloured stars. */
function Rating({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Star aria-hidden="true" className="size-4" />
      {value.toFixed(1)} of 5
    </span>
  );
}

function ReviewsDialog({ dish, onClose }: { dish: DishRating; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['canteen-dish-reviews', dish.dishId],
    queryFn: () => api.get<DishReviews>(`/canteen/admin/canteen/dishes/${dish.dishId}/reviews`),
  });
  const reviews = query.data?.items ?? [];

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={dish.dishName}
      description={`${humanizeEnum(dish.mealType)} · ${dish.avgRating.toFixed(1)} of 5 from ${plural(dish.reviewCount, 'rating')}`}
    >
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => reviews.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} height={72} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <MessageSquare aria-hidden="true" />,
          title: 'No written reviews',
          body: 'Residents rated this dish without leaving a comment.',
        }}
      >
        <ul className="flex flex-col gap-3">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card variant="flat" padding="sm" className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-3">
                  <Text variant="bodyStrong">{r.residentName}</Text>
                  <Rating value={r.rating} />
                </div>
                {r.comment ? <Text>{r.comment}</Text> : null}
                <Text variant="caption" tone="muted">
                  {formatDate(r.createdAt)}
                </Text>
              </Card>
            </li>
          ))}
        </ul>
      </AsyncState>
    </Dialog>
  );
}

export default function RatingsPage() {
  const [meal, setMeal] = useState<MealFilter>('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<DishRating | null>(null);

  // One row per rated dish, every meal, best first. The meal filter applies
  // here; the API takes only the dates.
  const query = useQuery({
    queryKey: ['canteen-ratings', from, to],
    queryFn: () => {
      const p = new URLSearchParams();
      if (from) p.set('from', from);
      if (to) p.set('to', to);
      return api.get<DishRating[]>(`/canteen/admin/canteen/ratings?${p.toString()}`);
    },
  });
  const rows = (query.data ?? []).filter((r) => meal === 'ALL' || r.mealType === meal);
  const filtered = meal !== 'ALL' || Boolean(from) || Boolean(to);

  const columns: DataColumn<DishRating>[] = [
    { key: 'rank', header: 'Rank', numeric: true, cell: (r) => rows.indexOf(r) + 1 },
    { key: 'dish', header: 'Dish', cell: (r) => r.dishName },
    { key: 'meal', header: 'Meal', cell: (r) => humanizeEnum(r.mealType) || '—' },
    { key: 'rating', header: 'Average', cell: (r) => <Rating value={r.avgRating} /> },
    { key: 'count', header: 'Ratings', numeric: true, cell: (r) => r.reviewCount },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (r) => (
        <Button
          size="sm"
          tone="ghost"
          accessibilityLabel={`Reviews of ${r.dishName}`}
          onPress={() => setOpen(r)}
        >
          Reviews
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader title="Dish ratings" description="Best-rated first, from residents’ ratings." />

      <SegmentedControl<MealFilter>
        accessibilityLabel="Meal"
        value={meal}
        onChange={setMeal}
        options={[
          { value: 'ALL', label: 'All meals' },
          ...MEAL_TYPES.map((m) => ({ value: m, label: humanizeEnum(m) })),
        ]}
      />
      <div className="flex flex-wrap items-end gap-4">
        <DateField label="From" value={from} onChangeText={setFrom} max={to || undefined} />
        <DateField label="To" value={to} onChangeText={setTo} min={from || undefined} />
        {filtered ? (
          <Button
            tone="ghost"
            onPress={() => {
              setMeal('ALL');
              setFrom('');
              setTo('');
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <MessageSquare aria-hidden="true" />,
          title: filtered ? 'No ratings match' : 'No ratings yet',
          body: filtered
            ? 'Clear the filters or choose other dates.'
            : 'Dish ratings residents leave will appear here.',
        }}
      >
        <DataTable
          caption="Dish ratings"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.dishId}
        />
      </AsyncState>

      {open ? <ReviewsDialog dish={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
