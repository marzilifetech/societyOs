'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  DateField,
  IconButton,
  SegmentedControl,
  Skeleton,
  StatusChip,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { DishFormDialog } from '@/components/canteen/DishFormDialog';
import { api } from '@/lib/api';
import {
  copyWeekRange,
  MEAL_TYPES,
  pickMenu,
  shiftDay,
  type Dish,
  type MealType,
  type Menu,
} from '@/lib/canteen';
import { formatCurrency, societyDay } from '@/lib/datetime';
import { humanizeEnum, plural } from '@/lib/display';

/**
 * One day's meal: its dishes, adding, editing and removing them, and copying
 * last week's menus forward. The Canteen page and the menu editor page each
 * had their own copy of this, one without editing.
 */
export function MenuEditor() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [date, setDate] = useState(() => societyDay());
  const [meal, setMeal] = useState<MealType>('BREAKFAST');
  /** The dish being edited; null to add one; undefined when the form is shut. */
  const [formFor, setFormFor] = useState<Dish | null | undefined>(undefined);

  const query = useQuery({
    queryKey: ['canteen-menu', date, meal],
    queryFn: () =>
      api
        .get<Menu[] | Menu>(`/canteen/menu?date=${date}&mealType=${meal}`)
        .then((res) => pickMenu(res, meal)),
  });
  const menu = query.data ?? null;
  const dishes = menu?.dishes ?? [];

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/canteen/admin/canteen/dishes/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['canteen-menu'] });
      toast.success('Dish removed');
    },
    onError: (err: Error) => toast.error(err.message || 'Not removed. Please try again.'),
  });

  const copyWeek = useMutation({
    mutationFn: () =>
      api.post<{ copied: number }>('/canteen/admin/canteen/menus/copy-week', copyWeekRange(date)),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['canteen-menu'] });
      toast.success(
        data.copied
          ? `Copied ${plural(data.copied, 'menu')} from last week`
          : 'Nothing to copy — last week had no menus',
      );
    },
    onError: (err: Error) => toast.error(err.message || 'Not copied. Please try again.'),
  });

  async function confirmRemove(dish: Dish) {
    const ok = await confirm({
      title: `Remove ${dish.name}?`,
      body: `It comes off the ${humanizeEnum(meal).toLowerCase()} menu. This cannot be undone.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (ok) remove.mutate(dish.id);
  }

  async function confirmCopyWeek() {
    const ok = await confirm({
      title: 'Copy last week’s menus to this week?',
      body: 'Menus already set for this week are kept.',
      confirmLabel: 'Copy menus',
    });
    if (ok) copyWeek.mutate();
  }

  const columns: DataColumn<Dish>[] = [
    { key: 'name', header: 'Dish', cell: (d) => d.name },
    {
      key: 'veg',
      header: 'Type',
      cell: (d) =>
        d.isVeg ? (
          <StatusChip tone="success">Veg</StatusChip>
        ) : (
          <StatusChip tone="danger">Non-veg</StatusChip>
        ),
    },
    { key: 'price', header: 'Price', numeric: true, cell: (d) => formatCurrency(Number(d.price)) },
    {
      key: 'calories',
      header: 'Calories',
      numeric: true,
      cell: (d) => (d.calories == null ? '—' : `${d.calories} kcal`),
    },
    { key: 'allergens', header: 'Allergens', cell: (d) => d.allergens.join(', ') || '—' },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (d) => (
        <div className="flex justify-end gap-1">
          <IconButton
            icon={<Pencil />}
            accessibilityLabel={`Edit ${d.name}`}
            onPress={() => setFormFor(d)}
          />
          <IconButton
            icon={<Trash2 />}
            tone="destructive"
            disabled={remove.isPending}
            accessibilityLabel={`Remove ${d.name}`}
            onPress={() => void confirmRemove(d)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {confirmDialog}
      <div className="flex flex-wrap items-end gap-3">
        <IconButton
          icon={<ChevronLeft />}
          tone="outline"
          accessibilityLabel="The day before"
          onPress={() => setDate((d) => shiftDay(d, -1))}
        />
        <DateField label="Day" value={date} onChangeText={(v) => v && setDate(v)} />
        <IconButton
          icon={<ChevronRight />}
          tone="outline"
          accessibilityLabel="The day after"
          onPress={() => setDate((d) => shiftDay(d, 1))}
        />
        <div className="ml-auto">
          <Button
            tone="outline"
            icon={<Copy />}
            loading={copyWeek.isPending}
            onPress={() => void confirmCopyWeek()}
          >
            Copy last week
          </Button>
        </div>
      </div>

      <SegmentedControl<MealType>
        accessibilityLabel="Meal"
        value={meal}
        onChange={setMeal}
        options={MEAL_TYPES.map((m) => ({ value: m, label: humanizeEnum(m) }))}
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => dishes.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <UtensilsCrossed aria-hidden="true" />,
          title: `No dishes for ${humanizeEnum(meal).toLowerCase()}`,
          body: 'Add a dish to start this menu, or copy last week’s.',
          action: { label: 'Add a dish', onPress: () => setFormFor(null) },
        }}
      >
        <div className="flex flex-col gap-3">
          <DataTable
            caption={`${humanizeEnum(meal)} dishes`}
            density="compact"
            columns={columns}
            rows={dishes}
            rowKey={(d) => d.id}
          />
          <div>
            <Button tone="outline" icon={<Plus />} onPress={() => setFormFor(null)}>
              Add a dish
            </Button>
          </div>
        </div>
      </AsyncState>

      {formFor !== undefined ? (
        <DishFormDialog
          dish={formFor}
          menuId={menu?.id ?? null}
          date={date}
          mealType={meal}
          onClose={() => setFormFor(undefined)}
        />
      ) : null}
    </div>
  );
}
