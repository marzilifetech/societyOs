import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatINR, formatWhen } from '@marzi/ui-core';
import {
  Banner,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { DietMark } from '../../src/components/canteen/DietMark';
import {
  MENU_KEY,
  byDayAndMeal,
  dishSummary,
  menuHeading,
  type Dish,
  type Menu,
} from '../../src/components/canteen/menu';
import { ORDERS_KEY, type PreOrder } from '../../src/components/canteen/orders';
import { DateField } from '../../src/components/common/DateField';
import { api } from '../../src/lib/api';

/** More of one dish than this is a mistake, not an order. */
const MAX_EACH = 20;
const MAX_NOTE = 500;

type Cart = Record<string, number>;

const back = () => (router.canGoBack() ? router.back() : router.replace('/canteen'));
const toOrders = () => router.push('/canteen/orders');

/** Add, or one more / one fewer once it is in the order. */
function QuantityControl({
  dish,
  qty,
  onChange,
}: {
  dish: Dish;
  qty: number;
  onChange: (next: number) => void;
}) {
  if (qty === 0) {
    return (
      <Button
        tone="outline"
        size="sm"
        icon="add"
        accessibilityLabel={`Add ${dish.name}`}
        onPress={() => onChange(1)}
      >
        Add
      </Button>
    );
  }
  return (
    <View style={styles.stepper}>
      <IconButton
        icon="remove"
        tone="outline"
        accessibilityLabel={`One fewer ${dish.name}`}
        onPress={() => onChange(qty - 1)}
      />
      <Text
        variant="headline"
        accessibilityLabel={`${qty} ${dish.name} in your order`}
        style={styles.qty}
      >
        {qty}
      </Text>
      <IconButton
        icon="add"
        tone="outline"
        accessibilityLabel={`One more ${dish.name}`}
        disabled={qty >= MAX_EACH}
        onPress={() => onChange(qty + 1)}
      />
    </View>
  );
}

function DishPickRow({
  dish,
  qty,
  onChange,
}: {
  dish: Dish;
  qty: number;
  onChange: (next: number) => void;
}) {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.dishRow,
        { minHeight: ds.sizes.listRowMinHeight, paddingHorizontal: ds.sizes.cardPadding },
      ]}
    >
      <DietMark isVeg={dish.isVeg} />
      <View style={styles.flex1}>
        <Text variant="bodyStrong">{dish.name}</Text>
        <Text variant="caption" tone="muted">
          {dishSummary(dish)}
        </Text>
      </View>
      <QuantityControl dish={dish} qty={qty} onChange={onChange} />
    </View>
  );
}

/**
 * Pre-ordering from the canteen, on one page: dishes under their day and
 * meal, a pickup time, a note, the total, then Place order. The app takes no
 * payment; the page says where to pay.
 *
 * It listed the whole week's dishes as one unlabelled list, so a Saturday
 * dish could be ordered for today without knowing; held the order behind a
 * second step; kept Place order disabled without saying why; and answered
 * with alerts. A dish opened from its page starts in the order.
 */
export default function PreOrderScreen() {
  const { dishId } = useLocalSearchParams<{ dishId?: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [cart, setCart] = useState<Cart>(() => (dishId ? { [dishId]: 1 } : {}));
  const [pickupAt, setPickupAt] = useState('');
  const [note, setNote] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const query = useQuery({
    queryKey: MENU_KEY,
    queryFn: () => api.get<Menu[]>('/canteen/menu'),
  });

  const menus = [...(query.data ?? [])].filter((m) => m.dishes.length > 0).sort(byDayAndMeal);
  // Only dishes still on a menu: one opened from an old page may have gone.
  const lines = menus
    .flatMap((m) => m.dishes)
    .filter((d) => (cart[d.id] ?? 0) > 0)
    .map((dish) => ({ dish, qty: cart[dish.id] }));
  const total = lines.reduce((sum, l) => sum + Number(l.dish.price) * l.qty, 0);

  const setQty = (id: string, qty: number) =>
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(qty, MAX_EACH);
      return next;
    });

  const place = useMutation<PreOrder, Error>({
    mutationFn: () =>
      api.post<PreOrder>('/canteen/pre-orders', {
        items: lines.map((l) => ({ dishId: l.dish.id, quantity: l.qty })),
        pickupAt,
        ...(note.trim() ? { notes: note.trim() } : {}),
      }),
    onSuccess: (order) => {
      void qc.invalidateQueries({ queryKey: ORDERS_KEY });
      toast.show({
        tone: 'success',
        message: `Order placed for ${formatWhen(new Date(order.pickupAt))}. Pay at the counter when you collect.`,
      });
      router.replace('/canteen/orders');
    },
  });

  const itemsError = lines.length === 0 ? 'Add at least one dish.' : undefined;
  const pickupError = pickupAt ? undefined : 'Choose a pickup time.';

  const submit = () => {
    setShowErrors(true);
    if (itemsError || pickupError) return;
    place.mutate();
  };

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={160} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="The canteen menu could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (menus.length === 0) {
    body = (
      <EmptyState
        icon="restaurant-outline"
        title="Nothing to pre-order yet"
        body="The canteen has not published a menu for the coming days. Pull down to check again."
      />
    );
  } else {
    body = (
      <>
        {menus.map((menu) => (
          <Stack key={menu.id} gap="sm">
            <Text variant="headline">{menuHeading(menu)}</Text>
            <Card padding="none">
              {menu.dishes.map((dish, i) => (
                <View key={dish.id}>
                  {i > 0 ? <Divider /> : null}
                  <DishPickRow
                    dish={dish}
                    qty={cart[dish.id] ?? 0}
                    onChange={(qty) => setQty(dish.id, qty)}
                  />
                </View>
              ))}
            </Card>
          </Stack>
        ))}

        <DateField
          appearance="system"
          label="Pickup time"
          value={pickupAt}
          onChange={setPickupAt}
          mode="datetime"
          minimumDate={new Date()}
          placeholder="Choose when you will collect it"
          error={showErrors ? pickupError : undefined}
        />

        <TextField
          label="Note for the canteen (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Less spicy, no onion, an allergy…"
          multiline
          lines={3}
          maxLength={MAX_NOTE}
        />

        <Card>
          <Stack gap="sm">
            <Text variant="headline">Your order</Text>
            {lines.length === 0 ? (
              <Text variant="body" tone={showErrors ? 'destructive' : 'muted'}>
                {showErrors ? itemsError : 'No dishes yet. Add them from the menu above.'}
              </Text>
            ) : (
              lines.map(({ dish, qty }) => (
                <View key={dish.id} style={styles.line}>
                  <Text variant="body" style={styles.flex1}>
                    {qty} × {dish.name}
                  </Text>
                  <Text variant="body">{formatINR(Number(dish.price) * qty)}</Text>
                </View>
              ))
            )}
            <Divider />
            <View accessible accessibilityLabel={`Total, ${formatINR(total)}`} style={styles.line}>
              <Text variant="bodyStrong" style={styles.flex1}>
                Total
              </Text>
              <Text variant="headline">{formatINR(total)}</Text>
            </View>
            <Text variant="caption" tone="muted">
              Pay at the canteen counter when you collect your order.
            </Text>
          </Stack>
        </Card>

        {place.isError ? (
          <Banner
            tone="danger"
            title="Not placed"
            body={`${place.error.message || 'Something went wrong.'} Please try again.`}
          />
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Pre-order"
          subtitle="Choose dishes and when you will collect them."
          onBack={back}
        />
      }
      footer={
        query.data ? (
          <Button
            icon="bag-check-outline"
            fullWidth
            loading={place.isPending}
            disabled={place.isPending}
            onPress={submit}
          >
            Place order
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Card padding="none">
        <ListRow
          title="Your pre-orders"
          subtitle="See their status, or cancel one the canteen has not confirmed."
          trailing="chevron"
          onPress={toOrders}
        />
      </Card>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  flex1: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qty: { minWidth: 24, textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
