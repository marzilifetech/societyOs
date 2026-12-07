'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

type MealType = 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';

interface Dish {
  id: string;
  name: string;
  price: number;
  calories: number;
  isVeg: boolean;
  allergens: string[];
}

interface Menu {
  id: string;
  date: string;
  mealType: string;
  dishes: Dish[];
}

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'];

const defaultForm = { name: '', isVeg: true, price: 0, calories: 0, allergens: '' };

function toISODate(d: Date) {
  return d.toISOString().split('T')[0];
}

/**
 * `GET /canteen/menu?date=…` responds with every meal's menu for that date, as
 * an array — the `mealType` query parameter is accepted but the payload still
 * carries the whole day. Select the one this screen is showing.
 */
function pickMenu(res: Menu[] | Menu | null | undefined, mealType: string): Menu | null {
  if (!res) return null;
  const list = Array.isArray(res) ? res : [res];
  return list.find((m) => m?.mealType === mealType) ?? null;
}

export default function MenuEditorPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [date, setDate] = useState(toISODate(new Date()));
  const [meal, setMeal] = useState<MealType>('BREAKFAST');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const {
    data: menu,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['canteen-menu', date, meal],
    // Returns an ARRAY of menus for the date (one per meal type); pick ours.
    queryFn: () =>
      api
        .get<Menu[] | Menu>(`/canteen/menu?date=${date}&mealType=${meal}`)
        .then((res) => pickMenu(res, meal)),
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      let menuId = menu?.id;
      if (!menuId) {
        const m = await api.post<Menu>('/canteen/admin/canteen/menus', { date, mealType: meal });
        menuId = m.id;
      }
      return api.post(`/canteen/admin/canteen/menus/${menuId}/dishes`, {
        ...form,
        name: form.name.trim(),
        price: Number(form.price),
        calories: Number(form.calories),
        allergens: form.allergens
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['canteen-menu'] });
      setShowAdd(false);
      setForm(defaultForm);
      toast.success('Dish added');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to add dish'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/canteen/admin/canteen/dishes/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['canteen-menu'] });
      toast.success('Dish deleted');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Delete failed'),
  });

  const dishes = menu?.dishes ?? [];

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Menu Editor</h1>
        <p className="mt-1 text-sm text-gray-500">Configure meals by date</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-4">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
        />
        <div className="flex gap-2">
          {MEAL_TYPES.map((mt) => (
            <button
              key={mt}
              onClick={() => setMeal(mt)}
              className={cn(
                'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
                meal === mt
                  ? 'bg-primary-500 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
              )}
            >
              {mt.charAt(0) + mt.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Menu information couldn't be loaded. Your data is safe — please try again."
          />
        ) : dishes.length === 0 ? (
          <div className="py-16 text-center">
            <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No dishes for this meal</p>
            <p className="mb-4 mt-1 text-sm text-gray-400">
              Add a dish to start building this menu.
            </p>
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            >
              <Plus className="h-5 w-5" />
              Add Dish
            </button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                {['Name', 'Type', 'Price', 'Calories', 'Allergens', ''].map((h) => (
                  <th
                    key={h}
                    className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {dishes.map((dish) => (
                <tr key={dish.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900">{dish.name}</td>
                  <td className="px-5 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        dish.isVeg ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700',
                      )}
                    >
                      {dish.isVeg ? 'Veg' : 'Non-Veg'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-gray-700">₹{dish.price}</td>
                  <td className="px-5 py-3 text-gray-700">{dish.calories} kcal</td>
                  <td className="px-5 py-3 text-xs text-gray-500">
                    {dish.allergens.join(', ') || '—'}
                  </td>
                  <td className="px-5 py-3">
                    <button
                      onClick={async () => {
                        if (
                          await confirm({
                            title: 'Delete this dish?',
                            body: 'This cannot be undone.',
                            confirmLabel: 'Delete',
                            destructive: true,
                          })
                        )
                          deleteMutation.mutate(dish.id);
                      }}
                      disabled={deleteMutation.isPending}
                      className="rounded-lg border border-red-200 px-3 py-1 text-xs text-red-500 hover:bg-red-50 disabled:opacity-40"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <button
        onClick={() => setShowAdd((v) => !v)}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-primary-500 hover:underline"
      >
        {showAdd ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {showAdd ? 'Cancel' : 'Add Dish'}
      </button>

      {showAdd && (
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-900">Add Dish</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Dish name *"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <input
              type="number"
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              placeholder="Price (₹)"
              value={form.price || ''}
              onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
            />
            <input
              type="number"
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              placeholder="Calories (kcal)"
              value={form.calories || ''}
              onChange={(e) => setForm((f) => ({ ...f, calories: Number(e.target.value) }))}
            />
            <div className="col-span-2">
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Allergens (comma-separated)"
                value={form.allergens}
                onChange={(e) => setForm((f) => ({ ...f, allergens: e.target.value }))}
              />
            </div>
            <label className="col-span-2 flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.isVeg}
                onChange={(e) => setForm((f) => ({ ...f, isVeg: e.target.checked }))}
              />
              Vegetarian
            </label>
          </div>
          <button
            onClick={() => addMutation.mutate()}
            disabled={!form.name || addMutation.isPending}
            className="mt-4 rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {addMutation.isPending ? 'Adding…' : 'Add Dish'}
          </button>
        </div>
      )}
    </div>
  );
}
