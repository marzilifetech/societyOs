import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen, plural } from '@marzi/ui-core';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Inline,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
} from '@marzi/ui-native';

import { DietMark } from '../../src/components/canteen/DietMark';
import { dietLabel, dishPrice, type Dish } from '../../src/components/canteen/menu';
import { Stars, ratingWords } from '../../src/components/canteen/Stars';
import { api } from '../../src/lib/api';
import { UGC_ENABLED } from '../../src/lib/features';

type Review = {
  id: string;
  rating: number;
  comment?: string;
  residentName: string;
  createdAt: string;
};

type DishDetail = Dish & { avgRating?: number; ratingCount?: number; reviews?: Review[] };

const toMenu = () => router.replace('/canteen');
const back = () => (router.canGoBack() ? router.back() : toMenu());

/**
 * One dish: price, veg or not, calories and allergens, its rating and recent
 * reviews, then pre-order or rate it.
 *
 * The rating is said in words: the stars were bare icons, so a screen reader
 * heard nothing. A dish that has left the menu says so instead of offering a
 * retry that cannot work.
 */
export default function DishScreen() {
  const { dishId } = useLocalSearchParams<{ dishId: string }>();

  const query = useQuery({
    queryKey: ['dish', dishId],
    queryFn: () => api.get<DishDetail>(`/canteen/dishes/${dishId}`),
    enabled: !!dishId,
  });
  const dish = query.data;
  const gone = (query.error as { status?: number } | null)?.status === 404;

  let body;
  if (query.isPending) {
    body = [180, 120].map((h) => <Skeleton key={h} height={h} radius={radiusRoles.card} />);
  } else if (gone) {
    body = (
      <EmptyState
        icon="restaurant-outline"
        title="This dish is no longer on the menu"
        body="The canteen may have taken it off. Today’s menu has what is being served."
        action={{ label: 'See today’s menu', onPress: toMenu }}
      />
    );
  } else if (!dish) {
    body = (
      <ErrorState
        body="This dish could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else {
    const count = dish.ratingCount ?? 0;
    const avg = dish.avgRating ?? 0;
    body = (
      <>
        {dish.imageUrl ? (
          <Image
            source={{ uri: dish.imageUrl }}
            style={[styles.photo, { borderRadius: radiusRoles.card }]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : null}

        <Card>
          <Stack gap="sm">
            <Text variant="title2">{dishPrice(dish)}</Text>
            <Inline gap="sm">
              <DietMark isVeg={dish.isVeg} />
              <Text variant="bodyStrong">{dietLabel(dish.isVeg)}</Text>
            </Inline>
            {dish.calories ? (
              <Text variant="body" tone="muted">
                {dish.calories} kcal
              </Text>
            ) : null}
            {dish.allergens?.length ? (
              <Text variant="body">Contains {dish.allergens.join(', ')}</Text>
            ) : null}
          </Stack>
        </Card>

        <Card>
          <Stack gap="sm">
            <Text variant="headline">Ratings</Text>
            {count > 0 ? (
              <View
                accessible
                accessibilityLabel={`Rated ${ratingWords(avg)} from ${plural(count, 'rating')}`}
                style={styles.rating}
              >
                <Text variant="title1">{avg.toFixed(1)}</Text>
                <View style={styles.ratingSide}>
                  <Stars rating={avg} />
                  <Text variant="caption" tone="muted">
                    {plural(count, 'rating')}
                  </Text>
                </View>
              </View>
            ) : (
              <Text variant="body" tone="muted">
                No ratings yet.
              </Text>
            )}
          </Stack>
        </Card>

        {dish.reviews?.length ? (
          <Stack gap="sm">
            <Text variant="headline">Recent reviews</Text>
            {dish.reviews.map((r) => (
              <Card key={r.id}>
                <Stack gap="xs">
                  <View
                    accessible
                    accessibilityLabel={`${r.residentName} rated it ${ratingWords(r.rating)}`}
                    style={styles.reviewHead}
                  >
                    <Text variant="bodyStrong" style={styles.flex1}>
                      {r.residentName}
                    </Text>
                    <Stars rating={r.rating} size={14} />
                  </View>
                  {/* Other residents' words are UGC: hidden where UGC_ENABLED is off. */}
                  {UGC_ENABLED && r.comment ? <Text variant="body">{r.comment}</Text> : null}
                  <Text variant="caption" tone="muted">
                    {formatWhen(new Date(r.createdAt))}
                  </Text>
                </Stack>
              </Card>
            ))}
          </Stack>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title={dish?.name ?? 'Dish'} onBack={back} />}
      footer={
        dish ? (
          <Stack gap="sm">
            <Button
              icon="bag-handle-outline"
              fullWidth
              onPress={() =>
                router.push({ pathname: '/canteen/pre-order', params: { dishId: dish.id } })
              }
            >
              Pre-order this dish
            </Button>
            <Button
              tone="outline"
              icon="star-outline"
              fullWidth
              onPress={() =>
                router.push({ pathname: '/canteen/rate', params: { dishId: dish.id } })
              }
            >
              Rate this dish
            </Button>
          </Stack>
        ) : undefined
      }
      onRefresh={dish ? () => void query.refetch() : undefined}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 3 / 2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ratingSide: { gap: 4 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
});
