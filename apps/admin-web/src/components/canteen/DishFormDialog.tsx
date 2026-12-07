'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button, Checkbox, Dialog, TextField } from '@marzi/ui-web';

import { api } from '@/lib/api';
import {
  dishErrors,
  dishFormFrom,
  dishPayload,
  EMPTY_DISH,
  type Dish,
  type DishForm,
  type Menu,
} from '@/lib/canteen';
import { dayLabel, humanizeEnum } from '@/lib/display';

/**
 * Add a dish to a day's meal, or edit one. Adding to a meal with no menu yet
 * creates the menu first.
 */
export function DishFormDialog({
  dish,
  menuId,
  date,
  mealType,
  onClose,
}: {
  /** null to add one. */
  dish: Dish | null;
  /** The meal's menu, when it has one. */
  menuId: string | null;
  date: string;
  mealType: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [tried, setTried] = useState(false);
  const [form, setForm] = useState<DishForm>(dish ? dishFormFrom(dish) : EMPTY_DISH);
  const set = <K extends keyof DishForm>(key: K, value: DishForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const errors = dishErrors(form);
  const shown = tried ? errors : {};

  const save = useMutation({
    mutationFn: async () => {
      const body = dishPayload(form);
      if (dish) return api.patch(`/canteen/admin/canteen/dishes/${dish.id}`, body);
      const id =
        menuId ?? (await api.post<Menu>('/canteen/admin/canteen/menus', { date, mealType })).id;
      return api.post(`/canteen/admin/canteen/menus/${id}/dishes`, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['canteen-menu'] });
      toast.success(dish ? 'Dish updated' : 'Dish added');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={dish ? `Edit ${dish.name}` : 'Add a dish'}
      description={`${humanizeEnum(mealType)}, ${dayLabel(date)}`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (!Object.keys(errors).length) save.mutate();
            }}
          >
            {dish ? 'Save changes' : 'Add dish'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name"
          value={form.name}
          onChangeText={(t) => set('name', t)}
          placeholder="Masala dosa"
          error={shown.name}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Price"
            prefix="₹"
            keyboardType="number-pad"
            value={form.price}
            onChangeText={(t) => set('price', t)}
            error={shown.price}
          />
          <TextField
            label="Calories (optional)"
            keyboardType="number-pad"
            hint="kcal"
            value={form.calories}
            onChangeText={(t) => set('calories', t)}
            error={shown.calories}
          />
        </div>
        <TextField
          label="Allergens (optional)"
          hint="Separate them with commas, like nuts, dairy."
          value={form.allergens}
          onChangeText={(t) => set('allergens', t)}
        />
        <Checkbox label="Vegetarian" value={form.isVeg} onValueChange={(v) => set('isVeg', v)} />
      </div>
    </Dialog>
  );
}
