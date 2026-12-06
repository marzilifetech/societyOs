import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ChipGroup,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
} from '@marzi/ui-native';

import { DietMark } from '../../src/components/canteen/DietMark';
import {
  MEALS,
  MENU_KEY,
  currentMeal,
  dishSummary,
  mealLabel,
  todaysMenus,
  type MealType,
  type Menu,
} from '../../src/components/canteen/menu';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const preOrder = () => router.push('/canteen/pre-order');

/**
 * The meal to open on: the one being served now, or else the next one today
 * that has dishes — at 4 pm with no snacks published, dinner.
 */
function openingMeal(menus: Menu[], now: Date): MealType {
  const current = currentMeal(now);
  const has = (meal: MealType) => menus.some((m) => m.mealType === meal && m.dishes.length > 0);
  if (has(current)) return current;
  const later = MEALS.slice(MEALS.findIndex((m) => m.value === current) + 1);
  return later.find((m) => has(m.value))?.value ?? current;
}

/**
 * Today's canteen menu, one meal at a time. Each dish is a single row that
 * opens it; the row used to hold a second "Add dish" button that opened the
 * same page, and said vegetarian only by the colour of a dot. The serving
 * times it showed were made up — the canteen publishes none — so they are
 * gone.
 */
export default function CanteenScreen() {
  const [chosen, setChosen] = useState<MealType | null>(null);

  const query = useQuery({
    queryKey: MENU_KEY,
    queryFn: () => api.get<Menu[]>('/canteen/menu'),
  });

  const today = todaysMenus(query.data);
  const meal = chosen ?? openingMeal(today, new Date());
  const dishes = today.filter((m) => m.mealType === meal).flatMap((m) => m.dishes);

  let body;
  if (query.isPending) {
    body = [1, 2, 3].map((i) => <Skeleton key={i} height={72} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Today’s menu could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (today.length === 0) {
    body = (
      <EmptyState
        icon="restaurant-outline"
        title="No menu today"
        body="The canteen has not published today’s menu yet. Pull down to check again."
      />
    );
  } else {
    body = (
      <>
        <ChipGroup
          accessibilityLabel="Meal"
          options={[...MEALS]}
          value={[meal]}
          onChange={(next) => next[0] && setChosen(next[0])}
        />
        {dishes.length === 0 ? (
          <EmptyState
            icon="restaurant-outline"
            title={`No ${mealLabel(meal).toLowerCase()} on today’s menu`}
            body="Choose another meal above."
          />
        ) : (
          <Card padding="none">
            {dishes.map((dish) => (
              <ListRow
                key={dish.id}
                title={dish.name}
                subtitle={dishSummary(dish)}
                leading={<DietMark isVeg={dish.isVeg} />}
                trailing="chevron"
                onPress={() => router.push(`/canteen/${dish.id}`)}
              />
            ))}
          </Card>
        )}
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Canteen"
          subtitle="Today’s menu. Open a dish for its details and ratings."
          onBack={back}
        />
      }
      footer={
        query.data ? (
          <Button icon="bag-handle-outline" fullWidth onPress={preOrder}>
            Pre-order a meal
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}
