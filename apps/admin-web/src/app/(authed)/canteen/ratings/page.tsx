'use client';

import { useQuery } from '@tanstack/react-query';
import { Star, X, MessageSquare } from 'lucide-react';
import { useState } from 'react';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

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

const MEAL_TYPES = ['ALL', 'BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'];

function StarDisplay({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={cn(
            'h-4 w-4',
            s <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-gray-300',
          )}
        />
      ))}
      <span className="ml-1 text-xs text-gray-500">{rating.toFixed(1)}</span>
    </span>
  );
}

export default function RatingsPage() {
  const [mealFilter, setMealFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedDish, setSelectedDish] = useState<DishRating | null>(null);

  // One row per rated dish (GET /canteen/admin/canteen/ratings). Every meal
  // comes back; the meal filter applies here.
  // The page renders an empty state until that endpoint ships.
  const {
    data: ratings,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['canteen-ratings', mealFilter, fromDate, toDate],
    queryFn: () => {
      const p = new URLSearchParams();
      if (mealFilter !== 'ALL') p.set('mealType', mealFilter);
      if (fromDate) p.set('from', fromDate);
      if (toDate) p.set('to', toDate);
      return api.get<DishRating[]>(`/canteen/admin/canteen/ratings?${p.toString()}`);
    },
    retry: false,
  });

  const visibleRatings = (ratings ?? []).filter(
    (r) => mealFilter === 'ALL' || r.mealType === mealFilter,
  );

  const { data: dishReviews } = useQuery({
    queryKey: ['canteen-dish-reviews', selectedDish?.dishId],
    queryFn: () =>
      api.get<DishReviews>(`/canteen/admin/canteen/dishes/${selectedDish!.dishId}/reviews`),
    enabled: !!selectedDish,
    retry: false,
  });

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dish Ratings</h1>
        <p className="mt-1 text-sm text-gray-500">Ranked by average resident rating</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        {MEAL_TYPES.map((mt) => (
          <button
            key={mt}
            onClick={() => setMealFilter(mt)}
            className={cn(
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              mealFilter === mt
                ? 'bg-primary-500 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
            )}
          >
            {mt === 'ALL' ? 'All Meals' : mt.charAt(0) + mt.slice(1).toLowerCase()}
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Ratings information couldn't be loaded. Your data is safe — please try again."
          />
        ) : !visibleRatings.length ? (
          <div className="py-16 text-center">
            <MessageSquare className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No ratings yet</p>
            <p className="mt-1 text-sm text-gray-400">Resident dish ratings will appear here.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                {['Rank', 'Dish', 'Meal', 'Avg Rating', 'Reviews', ''].map((h) => (
                  <th
                    key={h}
                    className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {visibleRatings.map((r, i) => (
                <tr key={r.dishId} className="hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                        i === 0
                          ? 'bg-amber-100 text-amber-600'
                          : i === 1
                            ? 'bg-gray-100 text-gray-600'
                            : i === 2
                              ? 'bg-orange-100 text-orange-600'
                              : 'text-gray-500',
                      )}
                    >
                      {i + 1}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-medium text-gray-900">{r.dishName}</td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                      {r.mealType}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <StarDisplay rating={r.avgRating} />
                  </td>
                  <td className="px-5 py-3 text-gray-600">{r.reviewCount}</td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => setSelectedDish(r)}
                      className="text-xs text-primary-500 hover:underline"
                    >
                      View reviews
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selectedDish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={() => setSelectedDish(null)}
        >
          <div
            className="mx-4 max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{selectedDish.dishName}</h3>
                <StarDisplay rating={selectedDish.avgRating} />
              </div>
              <button
                onClick={() => setSelectedDish(null)}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {!dishReviews?.items?.length ? (
              <p className="py-8 text-center text-sm text-gray-400">No individual reviews</p>
            ) : (
              <div className="space-y-3">
                {dishReviews.items.map((rev) => (
                  <div key={rev.id} className="rounded-xl border border-gray-100 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-900">{rev.residentName}</span>
                      <StarDisplay rating={rev.rating} />
                    </div>
                    {rev.comment && <p className="text-sm text-gray-600">{rev.comment}</p>}
                    <p className="mt-2 text-xs text-gray-400">
                      {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
